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


def test_opencode_provider_selected(monkeypatch):
    from backend.agent.llm_client import get_foundry_status

    monkeypatch.setenv("OPENCODE_API_KEY", "test-key")
    monkeypatch.setenv("AI_PROVIDER", "opencode")
    st = get_foundry_status()
    assert st.provider == "opencode" and st.configured
    assert st.model == "muse-ember-1.1-free" and st.resource.startswith("https://opencode.ai/zen/go/")


def test_nutrition_and_prices_mcp_tools():
    from backend.mcp_nutrition import household_protein_need, plan_week, sms_meal_plan
    from backend.mcp_prices import crowd_prices, list_food_prices, price_freshness, report_price

    need = household_protein_need(adults=2, children=2)
    assert need["total_g_per_day"] == 150
    week = plan_week(people=4, budget_bdt=1000)
    assert week["feasible"] and week["total_cost_bdt"] > 0 and week["shopping_list_kg"]
    assert "কেজি" in sms_meal_plan("4 1000")
    rows = list_food_prices()
    assert rows[0]["bdt_per_100g_protein"] <= rows[-1]["bdt_per_100g_protein"]
    assert "age_days" in price_freshness()
    report_price("red_lentil", 110)
    assert crowd_prices()  # summary returned


def test_rag_semantic_contextual_chunks():
    from backend.agent.rag import get_literature_index, search_literature, semantic_chunks

    text = "Soy protein forms fibres when extruded. Extrusion aligns protein strands. " * 6 + "Rice prices rose in Dhaka markets last year."
    assert len(semantic_chunks(text)) >= 1
    idx = get_literature_index()
    assert all(c.context.startswith("This passage is from") for c in idx.chunks)
    hits = search_literature("hexanal off-flavour masking", top_k=3)
    assert hits and hits[0].context
