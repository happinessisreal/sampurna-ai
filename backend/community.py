"""Pilot features that need a little server-side storage.

Stores data in a single SQLite file (``data/sampurna.db`` or ``$SAMPURNA_DB``):

* shareable saved plans      – POST/GET /api/plans
* meal feedback              – POST /api/feedback, GET /api/feedback/summary
* user-reported shop prices  – POST /api/price-reports, GET /api/price-reports/summary
* nutritionist client list   – GET/POST/PUT/DELETE /api/clients
* price freshness            – GET /api/prices/meta
* SMS / WhatsApp text parser – POST /api/sms/plan (returns the reply text; sending
  messages needs a gateway account and is not implemented here)

No accounts or logins yet: this is for small pilots. Do not store personal health data
beyond what the pilot consent form covers.
"""

from __future__ import annotations

import json
import os
import re
import secrets
import sqlite3
import statistics
import time
from contextlib import contextmanager
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Iterator, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.core.data import DATA_DIR, load_ingredients
from backend.core.optimizer import OptimizeRequest, optimize_blend

router = APIRouter(prefix="/api")

PRICE_META_PATH = DATA_DIR / "prices_meta.json"
STALE_AFTER_DAYS = 60

SCHEMA = """
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY, created REAL NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT, created REAL NOT NULL, plan_id TEXT,
  dish TEXT NOT NULL, rating INTEGER NOT NULL, reason TEXT, comment TEXT, lang TEXT
);
CREATE TABLE IF NOT EXISTS price_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, created REAL NOT NULL,
  ingredient_id TEXT NOT NULL, price REAL NOT NULL, place TEXT
);
CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY, created REAL NOT NULL, updated REAL NOT NULL,
  name TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', condition TEXT NOT NULL DEFAULT 'none',
  plan TEXT NOT NULL DEFAULT '{}'
);
"""


def db_path() -> Path:
    return Path(os.environ.get("SAMPURNA_DB", DATA_DIR / "sampurna.db"))


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    con = sqlite3.connect(db_path())
    con.row_factory = sqlite3.Row
    try:
        con.executescript(SCHEMA)
        yield con
        con.commit()
    finally:
        con.close()


def new_id() -> str:
    return secrets.token_urlsafe(6)


# ---------------------------------------------------------------- saved plans


class PlanIn(BaseModel):
    kind: Literal["household", "client", "canteen"] = "household"
    data: dict[str, Any]


@router.post("/plans")
def save_plan(body: PlanIn) -> dict[str, str]:
    raw = json.dumps(body.data)
    if len(raw) > 200_000:
        raise HTTPException(413, "Plan too large")
    pid = new_id()
    with connect() as con:
        con.execute("INSERT INTO plans VALUES (?,?,?,?)", (pid, time.time(), body.kind, raw))
    return {"id": pid}


@router.get("/plans/{plan_id}")
def get_plan(plan_id: str) -> dict[str, Any]:
    with connect() as con:
        row = con.execute("SELECT * FROM plans WHERE id=?", (plan_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Plan not found")
    return {"id": row["id"], "kind": row["kind"], "created": row["created"], "data": json.loads(row["data"])}


# ------------------------------------------------------------------- feedback


class FeedbackIn(BaseModel):
    dish: str = Field(min_length=1, max_length=80)
    rating: Literal[-1, 1]
    reason: Literal["cost", "taste", "availability", "time", "other"] | None = None
    comment: str | None = Field(default=None, max_length=500)
    plan_id: str | None = None
    lang: Literal["bn", "en"] = "bn"


@router.post("/feedback")
def add_feedback(body: FeedbackIn) -> dict[str, bool]:
    with connect() as con:
        con.execute(
            "INSERT INTO feedback (created, plan_id, dish, rating, reason, comment, lang) VALUES (?,?,?,?,?,?,?)",
            (time.time(), body.plan_id, body.dish, body.rating, body.reason, body.comment, body.lang),
        )
    return {"ok": True}


@router.get("/feedback/summary")
def feedback_summary() -> dict[str, Any]:
    with connect() as con:
        rows = con.execute(
            "SELECT dish, SUM(rating=1) up, SUM(rating=-1) down FROM feedback GROUP BY dish ORDER BY dish"
        ).fetchall()
        reasons = con.execute(
            "SELECT reason, COUNT(*) n FROM feedback WHERE reason IS NOT NULL GROUP BY reason"
        ).fetchall()
    return {
        "dishes": [{"dish": r["dish"], "up": r["up"], "down": r["down"]} for r in rows],
        "reasons": {r["reason"]: r["n"] for r in reasons},
    }


# -------------------------------------------------------------- price reports


class PriceReportIn(BaseModel):
    ingredient_id: str
    price: float = Field(gt=0, le=5000, description="BDT per kg")
    place: str | None = Field(default=None, max_length=80)


@router.post("/price-reports")
def add_price_report(body: PriceReportIn) -> dict[str, bool]:
    if body.ingredient_id not in load_ingredients():
        raise HTTPException(400, "Unknown food")
    with connect() as con:
        con.execute(
            "INSERT INTO price_reports (created, ingredient_id, price, place) VALUES (?,?,?,?)",
            (time.time(), body.ingredient_id, body.price, body.place),
        )
    return {"ok": True}


@router.get("/price-reports/summary")
def price_report_summary(days: int = 60) -> dict[str, Any]:
    since = time.time() - days * 86400
    with connect() as con:
        rows = con.execute(
            "SELECT ingredient_id, price FROM price_reports WHERE created >= ?", (since,)
        ).fetchall()
    by: dict[str, list[float]] = {}
    for r in rows:
        by.setdefault(r["ingredient_id"], []).append(r["price"])
    return {
        "days": days,
        "foods": {k: {"median": round(statistics.median(v), 1), "reports": len(v)} for k, v in by.items()},
    }


# ---------------------------------------------------------- nutritionist clients


class ClientIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    notes: str = Field(default="", max_length=4000)
    condition: Literal["none", "anaemia", "diabetes", "kidney", "pregnancy_t1", "pregnancy_t2", "pregnancy_t3"] = "none"
    plan: dict[str, Any] = Field(default_factory=dict)


def _client(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "notes": row["notes"],
        "condition": row["condition"],
        "plan": json.loads(row["plan"]),
        "created": row["created"],
        "updated": row["updated"],
    }


@router.get("/clients")
def list_clients() -> list[dict[str, Any]]:
    with connect() as con:
        return [_client(r) for r in con.execute("SELECT * FROM clients ORDER BY updated DESC")]


@router.post("/clients")
def create_client(body: ClientIn) -> dict[str, Any]:
    cid, now = new_id(), time.time()
    with connect() as con:
        con.execute(
            "INSERT INTO clients VALUES (?,?,?,?,?,?,?)",
            (cid, now, now, body.name, body.notes, body.condition, json.dumps(body.plan)),
        )
        return _client(con.execute("SELECT * FROM clients WHERE id=?", (cid,)).fetchone())


@router.put("/clients/{client_id}")
def update_client(client_id: str, body: ClientIn) -> dict[str, Any]:
    with connect() as con:
        cur = con.execute(
            "UPDATE clients SET updated=?, name=?, notes=?, condition=?, plan=? WHERE id=?",
            (time.time(), body.name, body.notes, body.condition, json.dumps(body.plan), client_id),
        )
        if not cur.rowcount:
            raise HTTPException(404, "Client not found")
        return _client(con.execute("SELECT * FROM clients WHERE id=?", (client_id,)).fetchone())


@router.delete("/clients/{client_id}")
def delete_client(client_id: str) -> dict[str, bool]:
    with connect() as con:
        con.execute("DELETE FROM clients WHERE id=?", (client_id,))
    return {"ok": True}


# ------------------------------------------------------------- price freshness


def read_price_meta() -> dict[str, Any]:
    try:
        return json.loads(PRICE_META_PATH.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {"updated": None, "source": "Manual entry in data/ingredients.csv"}


@router.get("/prices/meta")
def prices_meta() -> dict[str, Any]:
    meta = read_price_meta()
    updated = meta.get("updated")
    age = None
    if updated:
        age = (datetime.now(timezone.utc).date() - date.fromisoformat(updated)).days
    return {**meta, "age_days": age, "stale": age is None or age > STALE_AFTER_DAYS, "stale_after_days": STALE_AFTER_DAYS}


# --------------------------------------------------- SMS / WhatsApp text replies

_FOOD_BN = {
    "soy_tvp": "সয়াবিন বড়ি", "soybean_dry": "সয়াবিন", "red_lentil": "মসুর ডাল", "chickpea": "ছোলা",
    "mung_bean": "মুগ ডাল", "black_gram": "মাষকলাই", "white_rice": "চাল", "wheat_atta": "আটা",
    "peanut": "চিনাবাদাম", "sesame_seed": "তিল",
}
_BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


class SmsIn(BaseModel):
    text: str = Field(max_length=160)


@router.post("/sms/plan")
def sms_plan(body: SmsIn) -> dict[str, str]:
    """Turn a text like "4 1000" (people, taka for 7 days) into a short shopping-list reply.

    Hook this to an SMS / WhatsApp gateway webhook to serve people without smartphones.
    """
    nums = [int(n) for n in re.findall(r"\d+", body.text.translate(_BN_DIGITS))]
    if len(nums) < 2 or not (1 <= nums[0] <= 50) or nums[1] <= 0:
        return {"reply": "লিখুন: <লোকসংখ্যা> <টাকা>, যেমন: 4 1000 (৭ দিন, দিনে ২ বেলা)"}
    people, money = nums[0], nums[1]
    meals = people * 2 * 7
    res = optimize_blend(OptimizeRequest(mode="cheapest", protein_target_g=15)).model_dump()
    if not res.get("feasible"):
        return {"reply": "দুঃখিত, এখন পরিকল্পনা করা যাচ্ছে না।"}
    sc = res["score"]
    cost = sc["cost_bdt"] * meals
    lines = [f"{_FOOD_BN.get(i['id'], i['name'])}: {round(i['grams'] * meals / 1000, 1)} কেজি" for i in sc["items"]]
    ok = "টাকা যথেষ্ট" if cost <= money else f"আরও {round(cost - money)} টাকা লাগবে"
    return {"reply": f"৭ দিনের বাজার ({people} জন): " + ", ".join(lines) + f"। খরচ প্রায় {round(cost)} টাকা — {ok}।"}
