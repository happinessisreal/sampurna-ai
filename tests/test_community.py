"""Pilot features: saved plans, feedback, price reports, clients, price freshness, SMS replies."""

import pytest
from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    monkeypatch.setenv("SAMPURNA_DB", str(tmp_path / "test.db"))


def test_save_and_load_shared_plan():
    pid = client.post("/api/plans", json={"data": {"budget": 1000, "days": 7}}).json()["id"]
    got = client.get(f"/api/plans/{pid}").json()
    assert got["data"] == {"budget": 1000, "days": 7}
    assert client.get("/api/plans/does-not-exist").status_code == 404


def test_feedback_summary_counts_votes_and_reasons():
    client.post("/api/feedback", json={"dish": "Soya keema", "rating": 1})
    client.post("/api/feedback", json={"dish": "Soya keema", "rating": -1, "reason": "taste"})
    s = client.get("/api/feedback/summary").json()
    assert s["dishes"] == [{"dish": "Soya keema", "up": 1, "down": 1}]
    assert s["reasons"] == {"taste": 1}
    assert client.post("/api/feedback", json={"dish": "x", "rating": 5}).status_code == 422


def test_price_reports_median_and_validation():
    for p in (160, 170, 200):
        assert client.post("/api/price-reports", json={"ingredient_id": "soy_tvp", "price": p}).status_code == 200
    assert client.post("/api/price-reports", json={"ingredient_id": "unknown", "price": 10}).status_code == 400
    foods = client.get("/api/price-reports/summary").json()["foods"]
    assert foods["soy_tvp"] == {"median": 170.0, "reports": 3}


def test_client_crud():
    c = client.post("/api/clients", json={"name": "Rina", "condition": "anaemia"}).json()
    upd = client.put(f"/api/clients/{c['id']}", json={"name": "Rina", "notes": "follow up", "condition": "anaemia"}).json()
    assert upd["notes"] == "follow up"
    assert [x["id"] for x in client.get("/api/clients").json()] == [c["id"]]
    client.delete(f"/api/clients/{c['id']}")
    assert client.get("/api/clients").json() == []


def test_price_meta_reports_age():
    m = client.get("/api/prices/meta").json()
    assert m["updated"] and m["age_days"] is not None and "stale" in m


def test_sms_reply_in_bangla():
    reply = client.post("/api/sms/plan", json={"text": "৪ ১০০০"}).json()["reply"]
    assert "৭ দিনের বাজার" in reply
    assert "লিখুন" in client.post("/api/sms/plan", json={"text": "hello"}).json()["reply"]


def test_opencode_deepseek_provider_selected(monkeypatch):
    from backend.agent.llm_client import get_foundry_status

    monkeypatch.setenv("OPENCODE_API_KEY", "test-key")
    monkeypatch.setenv("AI_PROVIDER", "opencode")
    st = get_foundry_status()
    assert st.provider == "opencode" and st.configured
    assert st.model == "deepseek-v4-pro" and st.resource.startswith("https://opencode.ai/zen/go/")
