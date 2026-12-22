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


def _workspace() -> dict[str, str]:
    return {"X-Workspace-Key": client.post("/api/clients/workspace").json()["key"]}


def test_client_crud():
    h = _workspace()
    c = client.post("/api/clients", json={"name": "Rina", "condition": "anaemia"}, headers=h).json()
    body = {"name": "Rina", "notes": "follow up", "condition": "anaemia"}
    assert client.put(f"/api/clients/{c['id']}", json=body, headers=h).json()["notes"] == "follow up"
    assert [x["id"] for x in client.get("/api/clients", headers=h).json()] == [c["id"]]
    client.delete(f"/api/clients/{c['id']}", headers=h)
    assert client.get("/api/clients", headers=h).json() == []


def test_clients_need_the_right_key():
    mine, other = _workspace(), _workspace()
    body = {"name": "Rina", "notes": "private"}
    c = client.post("/api/clients", json=body, headers=mine).json()
    url = f"/api/clients/{c['id']}"
    for h in ({}, {"X-Workspace-Key": "guess"}):
        assert client.get("/api/clients", headers=h).status_code == 401
        assert client.post("/api/clients", json=body, headers=h).status_code == 401
        assert client.put(url, json=body, headers=h).status_code == 401
        assert client.delete(url, headers=h).status_code == 401
    assert client.get("/api/clients", headers=other).json() == []
    assert client.put(url, json=body, headers=other).status_code == 404
    assert client.delete(url, headers=other).status_code == 404
    assert client.get("/api/clients", headers=mine).json()[0]["notes"] == "private"


def test_old_client_rows_are_kept_but_not_exposed():
    import sqlite3

    from backend.community import db_path

    con = sqlite3.connect(db_path())
    con.execute("CREATE TABLE clients (id TEXT PRIMARY KEY, created REAL NOT NULL, updated REAL NOT NULL, "
                "name TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', condition TEXT NOT NULL DEFAULT 'none', "
                "plan TEXT NOT NULL DEFAULT '{}')")
    con.execute("INSERT INTO clients (id, created, updated, name) VALUES ('old', 1, 1, 'Old')")
    con.commit()
    con.close()
    assert client.get("/api/clients", headers=_workspace()).json() == []
    con = sqlite3.connect(db_path())
    assert con.execute("SELECT name FROM clients").fetchall() == [("Old",)]
    con.close()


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
    assert st.model == "deepseek-v4.1-flash" and st.resource.startswith("https://opencode.ai/zen/go/")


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


def test_graph_rag_and_vector_index():
    from backend.agent.knowledge_graph import get_graph
    from backend.agent.rag import get_literature_index, graph_rag

    g = get_graph()
    counts = g.stats()
    assert counts["Food"] >= 10 and counts["COMPLEMENTS"] > 0 and counts["MENTIONS_FOOD"] > 0
    res = graph_rag("what complements rice for lysine", top_k=3)
    assert any("limited in lysine" in f for f in res["graph_facts"])
    assert res["hits"]
    idx = get_literature_index()
    sims = idx.vector_scores(idx.vectorizer.transform(["soy protein texture extrusion"]))
    assert sims.max() > 0  # sqlite-vec nearest-neighbour search returns scores


def test_warehouse_parquet_and_duckdb(tmp_path, monkeypatch):
    monkeypatch.setenv("SAMPURNA_WAREHOUSE", str(tmp_path / "wh"))
    r = client.post("/api/price-reports", json={"ingredient_id": "chickpea", "price": 120})
    assert r.status_code == 200
    client.post("/api/feedback", json={"dish": "Dal khichuri", "rating": -1, "reason": "taste"})
    data = client.get("/api/analytics").json()
    assert data["snapshot"]["tables"]["foods"]["rows"] > 10
    assert (tmp_path / "wh" / "foods").exists()
    assert data["cheapest_protein"] and data["crowd_vs_list"][0]["id"] == "chickpea"
    assert data["dish_feedback"][0]["dish"] == "Dal khichuri"


def test_tcb_scraper_parsing():
    import importlib.util
    from pathlib import Path

    spec = importlib.util.spec_from_file_location("scrape", Path(__file__).parents[1] / "scripts" / "scrape_tcb_prices.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    html = '<table><tr><td>১</td><td>12/12/2026</td><td><a href="https://x/a.pdf">pdf</a></td></tr>' \
           '<tr><td>২</td><td>12/13/2026</td><td><a href="https://x/b.pdf">pdf</a></td></tr></table>'
    assert mod.latest_pdf(html) == ("2026-12-13", "https://x/b.pdf")
    lines = ["মশুর ডাল (বড় দানা) প্রতি কেজি ৯০ ১০০ ৯০ ১০০", "আটা সাদা (খোলা)", "ছোলা (মানভেদে) প্রতি কেজি ১১০ ১২০ ১১০ ১২০"]
    found, report = mod.match(lines, {"red_lentil": 105.0, "chickpea": 105.0})
    assert found == {"red_lentil": 95.0, "chickpea": 115.0}
    assert report["mung_bean"]["accepted"] is False


def test_clients_and_knowledge_mcp_tools():
    from backend.mcp_clients import client_protein_need, create_client, get_client, list_clients, update_client_notes
    from backend.mcp_knowledge import best_partners, food_profile, knowledge_graph_stats, list_papers

    c = create_client("Rina", condition="pregnancy_t3", notes="first visit")
    assert any(x["id"] == c["id"] for x in list_clients())
    update_client_notes(c["id"], "second visit")
    assert get_client(c["id"])["notes"] == "second visit"
    need = client_protein_need(c["id"])
    assert need["people"][0]["protein_g_per_day"] == 50 + 31  # no weight: 50 g + third-trimester extra
    prof = food_profile("white_rice")
    assert prof["limiting"]["amino_acid"] == "Lysine" and prof["complemented_by"]
    assert best_partners("white_rice")[0]["ratio_vs_reference"] >= 1.2
    assert knowledge_graph_stats()["Food"] >= 10 and list_papers()


def test_advisor_agent_fallback(monkeypatch):
    for k in ("OPENCODE_API_KEY", "NEBIUS_API_KEY", "AZURE_FOUNDRY_API_KEY", "GEMINI_API_KEY", "AZURE_OPENAI_API_KEY"):
        monkeypatch.delenv(k, raising=False)
    r = client.post("/api/advisor", json={"question": "We are 4 people with 1000 taka a week"})
    assert r.status_code == 200
    body = r.json()
    assert body["framework"].startswith("pydantic-ai")
    assert body["advice"]["weekly_cost_bdt"] > 0 and body["advice"]["foods"]
