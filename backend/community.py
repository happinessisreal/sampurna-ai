"""Pilot features that need a little server-side storage.

Stores data in a single SQLite file (``data/sampurna.db`` or ``$SAMPURNA_DB``):

* shareable saved plans      – POST/GET /api/plans
* meal feedback              – POST /api/feedback, GET /api/feedback/summary
* user-reported shop prices  – POST /api/price-reports, GET /api/price-reports/summary
* nutritionist client list   – POST /api/clients/workspace gives a private key;
  GET/POST/PUT/DELETE /api/clients need it in the X-Workspace-Key header
* nutritionist check          – a family sends its plan with a nutritionist's short code
  (POST /api/reviews); it lands in that client list as "pending". The answer is read with the
  private link (GET /api/reviews/{token}). Only an approved chart is shown to the client.
* price freshness            – GET /api/prices/meta
* SMS / WhatsApp text parser – POST /api/sms/plan (returns the reply text; sending
  messages needs a gateway account and is not implemented here)
* pilot programme           – POST /api/pilot/signup, POST /api/pilot/checkin,
  GET /api/pilot/summary (counts only), GET /api/pilot/signups (team only: needs the
  X-Admin-Token header to match $PILOT_ADMIN_TOKEN; switched off when that is unset)

No accounts yet: a nutritionist's client list is opened by its workspace key. Do not store
personal health data beyond what the pilot consent form covers.
"""

from __future__ import annotations

import hashlib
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
from typing import Annotated, Any, Iterator, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel, Field, field_validator

from backend import remote_db
from backend.core.data import DATA_DIR, load_ingredients
from backend.dishes import week_plan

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
CREATE TABLE IF NOT EXISTS pilot_signups (
  id INTEGER PRIMARY KEY AUTOINCREMENT, created REAL NOT NULL, role TEXT NOT NULL,
  name TEXT, contact TEXT NOT NULL, area TEXT, household_size INTEGER, note TEXT, lang TEXT
);
CREATE TABLE IF NOT EXISTS pilot_checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT, created REAL NOT NULL, role TEXT, ease INTEGER NOT NULL,
  followed TEXT, affordable TEXT, comment TEXT, lang TEXT
);
CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY, created REAL NOT NULL, updated REAL NOT NULL,
  name TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', condition TEXT NOT NULL DEFAULT 'none',
  plan TEXT NOT NULL DEFAULT '{}', owner TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, created REAL NOT NULL);
"""

# Columns added after the first release: {table: {column: definition}}. Old client rows get no owner,
# so no key opens them.
ADDED_COLUMNS = {
    "clients": {
        "owner": "TEXT NOT NULL DEFAULT ''",
        "status": "TEXT NOT NULL DEFAULT 'draft'",
        "message": "TEXT NOT NULL DEFAULT ''",
        "token": "TEXT NOT NULL DEFAULT ''",
        "chart": "TEXT NOT NULL DEFAULT ''",
        "reviewer": "TEXT NOT NULL DEFAULT ''",
        "decided": "REAL",
    },
    "workspaces": {"code": "TEXT NOT NULL DEFAULT ''"},
}


def db_path() -> Path:
    return Path(os.environ.get("SAMPURNA_DB", "").strip() or DATA_DIR / "sampurna.db")


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    with remote_db.session(db_path()):
        with _open() as con:
            before = con.total_changes
            yield con
            con.commit()
            changed = con.total_changes != before
        if changed and remote_db.url():
            remote_db.push(db_path())


@contextmanager
def _open() -> Iterator[sqlite3.Connection]:
    con = sqlite3.connect(db_path())
    con.row_factory = sqlite3.Row
    try:
        con.executescript(SCHEMA)
        for table, columns in ADDED_COLUMNS.items():
            have = {r["name"] for r in con.execute(f"PRAGMA table_info({table})")}
            for name, definition in columns.items():
                if name not in have:
                    con.execute(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")
        yield con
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
    # Left out (None) = keep what is stored.
    status: Literal["draft", "pending", "changes", "approved"] | None = None
    message: str | None = Field(default=None, max_length=2000, description="Shown to the client with the decision")
    chart: dict[str, Any] | None = Field(default=None, description="The chart exactly as approved: menu, foods, recipes")
    reviewer: str | None = Field(default=None, max_length=160)

    @field_validator("plan", "chart")
    @classmethod
    def _not_huge(cls, v: dict[str, Any] | None) -> dict[str, Any] | None:
        if v is not None and len(json.dumps(v)) > 200_000:
            raise ValueError("Too large")
        return v


def _client(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "notes": row["notes"],
        "condition": row["condition"],
        "plan": json.loads(row["plan"]),
        "status": row["status"],
        "message": row["message"],
        "token": row["token"],
        "created": row["created"],
        "updated": row["updated"],
    }


def _hash_key(key: str) -> str:
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def _new_code(con: sqlite3.Connection) -> str:
    """Short code a nutritionist gives to clients. It can only send a plan in, never open the list."""
    while True:
        code = "".join(secrets.choice("ABCDEFGHJKMNPQRSTUVWXYZ23456789") for _ in range(6))
        if not con.execute("SELECT 1 FROM workspaces WHERE code=?", (code,)).fetchone():
            return code


@router.post("/clients/workspace")
def create_workspace() -> dict[str, str]:
    """Open a private client list. The key is shown once; the server keeps only its hash, so it cannot be recovered."""
    key = secrets.token_urlsafe(24)
    with connect() as con:
        con.execute("INSERT INTO workspaces (id, created, code) VALUES (?,?,?)", (_hash_key(key), time.time(), _new_code(con)))
    return {"key": key}


def workspace(x_workspace_key: str | None = Header(default=None)) -> str:
    """Which client list a request may use: the one its X-Workspace-Key opens."""
    if x_workspace_key:
        owner = _hash_key(x_workspace_key.strip())
        with connect() as con:
            if con.execute("SELECT 1 FROM workspaces WHERE id=?", (owner,)).fetchone():
                return owner
    raise HTTPException(401, "A valid workspace key is needed to see clients")


Owner = Annotated[str, Depends(workspace)]


@router.get("/clients/workspace")
def workspace_code(owner: Owner) -> dict[str, str]:
    """The code clients use to send their plan to this nutritionist."""
    with connect() as con:
        code = con.execute("SELECT code FROM workspaces WHERE id=?", (owner,)).fetchone()["code"]
        if not code:  # list opened before codes existed
            code = _new_code(con)
            con.execute("UPDATE workspaces SET code=? WHERE id=?", (code, owner))
    return {"code": code}


@router.get("/clients")
def list_clients(owner: Owner, response: Response) -> list[dict[str, Any]]:
    response.headers["Cache-Control"] = "no-store"
    with connect() as con:
        return [_client(r) for r in con.execute("SELECT * FROM clients WHERE owner=? ORDER BY updated DESC", (owner,))]


@router.post("/clients")
def create_client(body: ClientIn, owner: Owner) -> dict[str, Any]:
    cid, now = new_id(), time.time()
    with connect() as con:
        con.execute(
            "INSERT INTO clients (id, created, updated, name, notes, condition, plan, owner, token) VALUES (?,?,?,?,?,?,?,?,?)",
            (cid, now, now, body.name, body.notes, body.condition, json.dumps(body.plan), owner, secrets.token_urlsafe(16)),
        )
        return _client(con.execute("SELECT * FROM clients WHERE id=?", (cid,)).fetchone())


@router.put("/clients/{client_id}")
def update_client(client_id: str, body: ClientIn, owner: Owner) -> dict[str, Any]:
    now = time.time()
    with connect() as con:
        old = con.execute("SELECT * FROM clients WHERE id=? AND owner=?", (client_id, owner)).fetchone()
        if not old:
            raise HTTPException(404, "Client not found")
        status = body.status or old["status"]
        chart = json.dumps(body.chart) if body.chart is not None else old["chart"]
        edited = json.loads(old["plan"]) != body.plan or old["condition"] != body.condition
        if status == "approved" and body.chart is None and (edited or old["status"] != "approved"):
            if body.status == "approved" and old["status"] != "approved":
                raise HTTPException(422, "Approving needs the chart that was checked")
            status = "pending"  # the plan changed after approval, so the client must not see it as approved
        if status != "approved":
            chart = ""
        decided = now if body.status in ("approved", "changes") else old["decided"]
        con.execute(
            "UPDATE clients SET updated=?, name=?, notes=?, condition=?, plan=?, status=?, message=?, chart=?, reviewer=?, "
            "decided=?, token=? WHERE id=? AND owner=?",
            (now, body.name, body.notes, body.condition, json.dumps(body.plan), status,
             old["message"] if body.message is None else body.message, chart,
             old["reviewer"] if body.reviewer is None else body.reviewer, decided,
             old["token"] or secrets.token_urlsafe(16), client_id, owner),
        )
        return _client(con.execute("SELECT * FROM clients WHERE id=?", (client_id,)).fetchone())


@router.delete("/clients/{client_id}")
def delete_client(client_id: str, owner: Owner) -> dict[str, bool]:
    with connect() as con:
        cur = con.execute("DELETE FROM clients WHERE id=? AND owner=?", (client_id, owner))
    if not cur.rowcount:
        raise HTTPException(404, "Client not found")
    return {"ok": True}


# -------------------------------------------------------- nutritionist check

MAX_WAITING = 200  # plans waiting in one list, so a leaked code cannot flood it


class ReviewIn(BaseModel):
    code: str = Field(min_length=4, max_length=12)
    name: str = Field(min_length=1, max_length=80)
    note: str = Field(default="", max_length=1000, description="Anything the nutritionist should know")
    plan: dict[str, Any]
    consent: bool


@router.post("/reviews")
def send_for_review(body: ReviewIn) -> dict[str, str]:
    """A family sends its plan to a nutritionist. The returned token is the only way to read the answer."""
    if not body.consent:
        raise HTTPException(400, "Consent is needed to share the plan with a nutritionist")
    raw = json.dumps(body.plan)
    if len(raw) > 50_000:
        raise HTTPException(413, "Plan too large")
    code = body.code.strip().upper()
    cid, token, now = new_id(), secrets.token_urlsafe(16), time.time()
    with connect() as con:
        ws = con.execute("SELECT id FROM workspaces WHERE code=? AND code<>''", (code,)).fetchone()
        if not ws:
            raise HTTPException(404, "No nutritionist has this code")
        waiting = con.execute("SELECT COUNT(*) n FROM clients WHERE owner=? AND status='pending'", (ws["id"],)).fetchone()["n"]
        if waiting >= MAX_WAITING:
            raise HTTPException(429, "This nutritionist has too many plans waiting")
        con.execute(
            "INSERT INTO clients (id, created, updated, name, notes, plan, owner, token, status) VALUES (?,?,?,?,?,?,?,?,'pending')",
            (cid, now, now, body.name.strip() or "?", body.note, raw, ws["id"], token),
        )
    return {"token": token}


@router.get("/reviews/{token}")
def read_review(token: str, response: Response) -> dict[str, Any]:
    """The nutritionist's answer, for whoever holds the private link. Private notes are never included."""
    response.headers["Cache-Control"] = "no-store"
    with connect() as con:
        row = con.execute("SELECT * FROM clients WHERE token=? AND token<>''", (token,)).fetchone()
    if not row:
        raise HTTPException(404, "Not found")
    status = "pending" if row["status"] == "draft" else row["status"]
    answered = status in ("approved", "changes")
    return {
        "name": row["name"],
        "status": status,
        "message": row["message"] if answered else "",
        "reviewer": row["reviewer"] if answered else "",
        "decided": row["decided"] if answered else None,
        "chart": json.loads(row["chart"]) if status == "approved" and row["chart"] else None,
    }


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
    week = week_plan(50 * people, people, money)
    if week is None:
        return {"reply": "দুঃখিত, এখন পরিকল্পনা করা যাচ্ছে না।"}
    lines = [f"{_FOOD_BN.get(f['id'], f['name_bn'])}: {round(f['kg'], 1)} কেজি" for f in week["foods"]]
    cost = week["total_cost_bdt"]
    ok = "টাকা যথেষ্ট" if week["within_budget"] else f"আরও {-week['money_left_bdt']} টাকা লাগবে"
    return {"reply": f"৭ দিনের বাজার ({people} জন): " + ", ".join(lines) + f"। খরচ প্রায় {cost} টাকা — {ok}।"}


# ------------------------------------------------------------- pilot programme

PilotRole = Literal["family", "student", "nutritionist", "canteen"]

# First-step targets from the go-to-market plan (docs/PILOT_PLAN.md): (minimum, goal).
PILOT_TARGETS: dict[str, tuple[int, int] | None] = {
    "family": (50, 100),
    "student": None,
    "nutritionist": (5, 10),
    "canteen": (1, 2),
}


class PilotSignupIn(BaseModel):
    role: PilotRole
    contact: str = Field(min_length=5, max_length=80, description="Phone number or email")
    name: str | None = Field(default=None, max_length=80)
    area: str | None = Field(default=None, max_length=80)
    household_size: int | None = Field(default=None, ge=1, le=50)
    note: str | None = Field(default=None, max_length=500)
    consent: bool
    lang: Literal["bn", "en"] = "bn"

    @field_validator("contact")
    @classmethod
    def _reachable(cls, v: str) -> str:
        """A Bangladeshi mobile, an international number or an email: otherwise nobody can reply."""
        v = v.strip()
        phone = re.sub(r"[\s().-]", "", v.translate(_BN_DIGITS))
        if re.fullmatch(r"(\+?88)?01[3-9]\d{8}|\+[1-9]\d{7,14}", phone):
            return phone
        if re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@.]{2,}", v):
            return v
        raise ValueError("Enter a mobile number such as 01712345678, or an email address")


class PilotCheckinIn(BaseModel):
    ease: int = Field(ge=1, le=5, description="How easy the app was to use, 1-5")
    followed: Literal["yes", "partly", "no"] | None = None
    affordable: Literal["yes", "no"] | None = None
    comment: str | None = Field(default=None, max_length=500)
    role: PilotRole | None = None
    lang: Literal["bn", "en"] = "bn"


@router.post("/pilot/signup")
def pilot_signup(body: PilotSignupIn) -> dict[str, bool]:
    if not body.consent:
        raise HTTPException(400, "Consent is needed to join the pilot")
    with connect() as con:
        con.execute(
            "INSERT INTO pilot_signups (created, role, name, contact, area, household_size, note, lang) "
            "VALUES (?,?,?,?,?,?,?,?)",
            (time.time(), body.role, body.name, body.contact.strip(), body.area, body.household_size, body.note, body.lang),
        )
    return {"ok": True}


@router.post("/pilot/checkin")
def pilot_checkin(body: PilotCheckinIn) -> dict[str, bool]:
    with connect() as con:
        con.execute(
            "INSERT INTO pilot_checkins (created, role, ease, followed, affordable, comment, lang) VALUES (?,?,?,?,?,?,?)",
            (time.time(), body.role, body.ease, body.followed, body.affordable, body.comment, body.lang),
        )
    return {"ok": True}


@router.get("/pilot/summary")
def pilot_summary() -> dict[str, Any]:
    """Public progress of the pilot: counts and averages only, never names or contacts."""
    with connect() as con:
        roles = {r["role"]: r["n"] for r in con.execute("SELECT role, COUNT(*) n FROM pilot_signups GROUP BY role")}
        ck = con.execute("SELECT COUNT(*) n, AVG(ease) ease FROM pilot_checkins").fetchone()
        followed = {r["followed"]: r["n"] for r in con.execute(
            "SELECT followed, COUNT(*) n FROM pilot_checkins WHERE followed IS NOT NULL GROUP BY followed")}
        affordable = {r["affordable"]: r["n"] for r in con.execute(
            "SELECT affordable, COUNT(*) n FROM pilot_checkins WHERE affordable IS NOT NULL GROUP BY affordable")}
    return {
        "signups": {role: roles.get(role, 0) for role in PILOT_TARGETS},
        "targets": {role: list(t) if t else None for role, t in PILOT_TARGETS.items()},
        "checkins": {
            "count": ck["n"],
            "avg_ease": round(ck["ease"], 2) if ck["ease"] is not None else None,
            "followed": followed,
            "affordable": affordable,
        },
    }


@router.get("/pilot/signups")
def pilot_signups(x_admin_token: str | None = Header(default=None)) -> list[dict[str, Any]]:
    """Sign-ups with contact details, for the pilot team only."""
    expected = os.environ.get("PILOT_ADMIN_TOKEN", "")
    if not expected:
        raise HTTPException(404, "Not enabled")
    if not x_admin_token or not secrets.compare_digest(x_admin_token, expected):
        raise HTTPException(403, "Forbidden")
    with connect() as con:
        return [dict(r) for r in con.execute("SELECT * FROM pilot_signups ORDER BY created DESC")]
