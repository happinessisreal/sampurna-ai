"""Affordable food combinations, the pilot programme endpoints and the Bangla advisor fallback."""

import pytest
from fastapi.testclient import TestClient

from backend.combos import build_combos, quality_band
from backend.core.optimizer import OptimizeRequest, optimize_blend
from backend.core.data import list_plant_ingredients
from backend.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    monkeypatch.setenv("SAMPURNA_DB", str(tmp_path / "test.db"))


def test_quality_bands_follow_fao_2013_claims():
    assert quality_band(1.0) == "excellent"
    assert quality_band(0.9) == "good"
    assert quality_band(0.75) == "good"
    assert quality_band(0.61) == "low"


def test_combos_explain_why_mixing_works():
    data = client.get("/api/combos").json()
    by_id = {c["id"]: c for c in data["combos"]}
    k = by_id["khichuri"]
    # Each food alone is low quality; together they become good quality.
    alone = {a["id"]: a for a in k["alone"]}
    assert alone["red_lentil"]["band"] == "low" and alone["white_rice"]["band"] == "low"
    assert k["quality"]["band"] == "good"
    assert k["quality"]["pct"] > max(a["pct"] for a in k["alone"])
    # One serving gives the asked-for protein, with a full nutrition label and sources.
    assert abs(k["label"]["protein_g"] - 20) < 0.6
    assert k["label"]["kcal"] > 0 and k["label"]["iron_mg"] > 0
    assert all(i["source_nutrition"] and i["source_price"] for i in k["items"])
    # A small add-on (part of the dal swapped for it) makes it complete; still far cheaper than chicken.
    b = k["booster"]
    assert b and b["quality"]["band"] == "excellent" and 0 < b["grams"] < 30
    assert b["id"] in {i["id"] for i in b["items"]} and b["cost_bdt"] > 0
    assert k["label"]["cost_bdt"] < k["chicken_cost_bdt"] and k["saving_vs_chicken_pct"] > 0
    # Sorted cheapest first; complete dishes need no add-on.
    costs = [c["label"]["cost_bdt"] for c in data["combos"]]
    assert costs == sorted(costs)
    assert by_id["soya_khichuri"]["quality"]["band"] == "excellent" and by_id["soya_khichuri"]["booster"] is None


def test_combos_respect_allergies_and_tcb_prices():
    no_soy = client.get("/api/combos", params={"avoid": "soy,gluten,egg"}).json()
    for c in no_soy["combos"]:
        assert not {"soy", "gluten"} & set(c["allergens"])
        if c["booster"]:
            assert not {"soy", "gluten", "egg"} & set(c["booster"]["allergens"])
    open_k = next(c for c in build_combos("open_market")["combos"] if c["id"] == "khichuri")
    tcb_k = next(c for c in build_combos("tcb_subsidized")["combos"] if c["id"] == "khichuri")
    assert tcb_k["label"]["cost_bdt"] < open_k["label"]["cost_bdt"]
    assert client.get("/api/combos", params={"protein_g": 5}).status_code == 422


def test_min_share_keeps_a_dish_recognisable():
    others = [i.id for i in list_plant_ingredients() if i.id not in ("soy_tvp", "red_lentil")]
    base = dict(protein_target_g=20, exclude_ids=others, min_fibrous_share=0.0, max_share_override=0.85, max_mass_g=400)
    loose = optimize_blend(OptimizeRequest(mode="cheapest", min_score=0.9, include_ids=["soy_tvp", "red_lentil"], **base))
    kept = optimize_blend(
        OptimizeRequest(mode="cheapest", min_score=0.9, min_share_by_id={"red_lentil": 0.4}, **base)
    )
    assert loose.feasible and kept.feasible
    share = kept.grams_by_id["red_lentil"] / sum(kept.grams_by_id.values())
    assert share >= 0.4 - 1e-6
    assert kept.grams_by_id["red_lentil"] > loose.grams_by_id["red_lentil"]


def test_pilot_signup_checkin_and_private_contacts(monkeypatch):
    ok = {"role": "family", "contact": "01700000000", "area": "Mirpur", "household_size": 5, "consent": True}
    assert client.post("/api/pilot/signup", json=ok).status_code == 200
    assert client.post("/api/pilot/signup", json={**ok, "consent": False}).status_code == 400
    assert client.post("/api/pilot/signup", json={**ok, "role": "robot"}).status_code == 422
    client.post("/api/pilot/signup", json={**ok, "role": "nutritionist", "contact": "dietitian@example.org"})
    client.post("/api/pilot/checkin", json={"ease": 4, "followed": "partly", "affordable": "yes"})
    client.post("/api/pilot/checkin", json={"ease": 5, "followed": "yes"})
    assert client.post("/api/pilot/checkin", json={"ease": 9}).status_code == 422

    s = client.get("/api/pilot/summary").json()
    assert s["signups"] == {"family": 1, "student": 0, "nutritionist": 1, "canteen": 0}
    assert s["targets"]["family"] == [50, 100] and s["targets"]["student"] is None
    assert s["checkins"]["count"] == 2 and s["checkins"]["avg_ease"] == 4.5
    assert "01700000000" not in str(s)

    # Contact details are only for the team, and only when a token is configured.
    monkeypatch.delenv("PILOT_ADMIN_TOKEN", raising=False)
    assert client.get("/api/pilot/signups").status_code == 404
    monkeypatch.setenv("PILOT_ADMIN_TOKEN", "s3cret")
    assert client.get("/api/pilot/signups", headers={"X-Admin-Token": "nope"}).status_code == 403
    rows = client.get("/api/pilot/signups", headers={"X-Admin-Token": "s3cret"}).json()
    assert {r["contact"] for r in rows} == {"01700000000", "dietitian@example.org"}


def test_advisor_fallback_answers_in_bangla(monkeypatch):
    for k in ("OPENCODE_API_KEY", "NEBIUS_API_KEY", "AZURE_FOUNDRY_API_KEY", "GEMINI_API_KEY", "AZURE_OPENAI_API_KEY"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("AZURE_FOUNDRY_PROVIDER", "none")
    body = client.post("/api/advisor", json={"question": "আমরা ৪ জন, সপ্তাহে ১০০০ টাকা"}).json()
    advice = body["advice"]
    assert "জন" in advice["answer"] and "চিকিৎসা পরামর্শ নয়" in advice["answer"]
    assert advice["weekly_cost_bdt"] > 0 and any("ঀ" <= ch <= "৿" for ch in "".join(advice["foods"]))


def test_advisor_fallback_reads_a_student_as_one_person(monkeypatch):
    for k in ("OPENCODE_API_KEY", "NEBIUS_API_KEY", "AZURE_FOUNDRY_API_KEY", "GEMINI_API_KEY", "AZURE_OPENAI_API_KEY"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("AZURE_FOUNDRY_PROVIDER", "none")
    en = client.post("/api/advisor", json={"question": "I am a student in a mess with 500 taka a week."}).json()
    assert en["advice"]["answer"].startswith("For one person,")
    assert en["advice"]["protein_g_per_day"] < 100
    family = client.post("/api/advisor", json={"question": "We are 5 people with 1200 taka a week."}).json()
    assert "For 5 people" in family["advice"]["answer"]
    bn = client.post("/api/advisor", json={"question": "আমি মেসে থাকি, সপ্তাহে ৫০০ টাকা"}).json()
    assert bn["advice"]["answer"].startswith("১ জনের")
