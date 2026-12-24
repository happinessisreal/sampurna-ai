"""A family sends its plan to a nutritionist, who checks it and approves the exact chart."""

import sqlite3

import pytest
from fastapi.testclient import TestClient

from backend.community import db_path
from backend.main import app

client = TestClient(app)
PLAN = {"budget": 700, "members": [{"kind": "adult"}]}
CHART = {"week": [["fish_curry"]]}


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    monkeypatch.setenv("SAMPURNA_DB", str(tmp_path / "test.db"))


def nutritionist():
    h = {"X-Workspace-Key": client.post("/api/clients/workspace").json()["key"]}
    return h, client.get("/api/clients/workspace", headers=h).json()["code"]


def send(code, **extra):
    return client.post("/api/reviews", json={"code": code, "name": "Rina", "plan": PLAN, "consent": True, **extra})


def body(c, **extra):
    return {"name": c["name"], "notes": c["notes"], "condition": c["condition"], "plan": c["plan"], **extra}


def test_plan_is_checked_and_only_the_approved_chart_is_shown():
    h, code = nutritionist()
    token = send(code.lower(), note="No beef").json()["token"]
    c = client.get("/api/clients", headers=h).json()[0]
    assert (c["status"], c["plan"], c["notes"]) == ("pending", PLAN, "No beef")
    url = f"/api/clients/{c['id']}"

    client.put(url, json=body(c, notes="private: check iron", message="half written"), headers=h)
    r = client.get(f"/api/reviews/{token}").json()
    assert r["status"] == "pending" and r["message"] == "" and r["chart"] is None and "private" not in str(r)

    assert client.put(url, json=body(c, status="approved"), headers=h).status_code == 422  # needs the checked chart
    client.put(url, json=body(c, status="approved", chart=CHART, message="Good", reviewer="Dr Test"), headers=h)
    r = client.get(f"/api/reviews/{token}").json()
    assert (r["status"], r["chart"], r["message"], r["reviewer"]) == ("approved", CHART, "Good", "Dr Test")

    # Notes can change afterwards; a changed plan is no longer approved.
    assert client.put(url, json=body(c, notes="seen"), headers=h).json()["status"] == "approved"
    assert client.put(url, json=body(c, plan={**PLAN, "budget": 500}), headers=h).json()["status"] == "pending"
    r = client.get(f"/api/reviews/{token}").json()
    assert r["status"] == "pending" and r["chart"] is None


def test_asking_for_changes_sends_the_message_but_no_chart():
    h, code = nutritionist()
    token = send(code).json()["token"]
    c = client.get("/api/clients", headers=h).json()[0]
    client.put(f"/api/clients/{c['id']}", json=body(c, status="changes", message="Please visit me"), headers=h)
    r = client.get(f"/api/reviews/{token}").json()
    assert (r["status"], r["message"], r["chart"]) == ("changes", "Please visit me", None)


def test_code_only_sends_and_consent_is_needed():
    h, code = nutritionist()
    assert client.get("/api/clients", headers={"X-Workspace-Key": code}).status_code == 401
    assert send("ZZZZZZ").status_code == 404
    assert send(code, consent=False).status_code == 400
    assert client.get("/api/clients", headers=h).json() == []
    assert client.get("/api/reviews/guess").status_code == 404
    other, _ = nutritionist()
    send(code)
    assert client.get("/api/clients", headers=other).json() == []


def test_lists_from_before_codes_get_one():
    h, _ = nutritionist()
    con = sqlite3.connect(db_path())
    con.execute("UPDATE workspaces SET code=''")
    con.commit()
    con.close()
    code = client.get("/api/clients/workspace", headers=h).json()["code"]
    assert len(code) == 6 and code == client.get("/api/clients/workspace", headers=h).json()["code"]
    assert send(code).status_code == 200


def test_menu_has_real_fish_egg_and_chicken_plates():
    def dishes(**k):
        return client.post("/api/dishes", json={"protein_g": 15, **k}).json()["dishes"]

    all_ = dishes()
    kinds = {d["kind"] for d in all_}
    assert kinds == {"plant", "egg", "fish", "chicken"} and len(all_) >= 10
    assert all(d["score"]["is_complete_protein"] for d in all_)
    fish = next(d for d in all_ if d["kind"] == "fish")
    assert {i["id"]: round(i["grams"]) for i in fish["score"]["items"]} == {"fish_pangas_rohu": 60, "red_lentil": 16}
    assert {d["staple"] for d in all_ if "ruti" in d["id"]} == {"wheat_atta"}
    assert not {"egg", "fish"} & {d["kind"] for d in dishes(excluded_allergens=["egg", "fish"])}
    assert "chicken" not in {d["kind"] for d in dishes(exclude_ids=["chicken_broiler"])}
    assert "red_lentil" not in {i["id"] for d in dishes(exclude_ids=["red_lentil"]) for i in d["score"]["items"]}
