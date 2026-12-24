"""Everyday dishes, one weekly cost everywhere, and calculator answers that fit the question."""

import pytest
from fastapi.testclient import TestClient

from backend.agent import advisor_agent
from backend.dishes import DISHES, DishesRequest, menu_dishes, plan_dishes
from backend.main import app

client = TestClient(app)
SHARES = {d["id"]: d["min"] for d in DISHES}


@pytest.fixture(autouse=True)
def offline(tmp_path, monkeypatch):
    monkeypatch.setenv("SAMPURNA_DB", str(tmp_path / "test.db"))
    monkeypatch.setattr(advisor_agent, "_agent", lambda: (None, None))


def ask(question: str) -> dict:
    return client.post("/api/advisor", json={"question": question}).json()["advice"]


@pytest.mark.parametrize("avoid", [[], ["soy"], ["gluten"], ["soy", "gluten"]])
@pytest.mark.parametrize("protein", [10, 11, 15, 40])
def test_dishes_are_real_dishes(avoid, protein):
    dishes = plan_dishes(DishesRequest(protein_g=protein, excluded_allergens=avoid))
    assert dishes
    for d in dishes:
        total = d.score.total_mass_g
        grams = {i.id: i.grams for i in d.score.items}
        assert d.score.is_complete_protein
        assert abs(d.score.total_protein_g - protein) < 0.5
        assert not set(avoid) & set(d.score.allergens_present)
        assert min(grams.values()) >= 0.045 * total  # no 1 g ingredients
        for food, share in SHARES[d.id].items():
            assert grams[food] / total >= share - 0.01


@pytest.mark.parametrize("no_soya", [{"exclude_ids": ["soy_tvp"]}, {"excluded_allergens": ["soy"]}, {"excluded_allergens": ["soy", "gluten"]}])
@pytest.mark.parametrize("protein", [10, 15])
def test_a_menu_without_soya_still_has_enough_dishes(no_soya, protein):
    plants = [d for d in menu_dishes(DishesRequest(protein_g=protein, **no_soya)) if d.kind == "plant"]
    assert len(plants) >= 5 and plants[0].score.is_complete_protein
    assert all(d.score.diaas_score >= 0.895 and "soy_tvp" not in {i.id for i in d.score.items} for d in plants)


def test_excluded_foods_stay_out():
    for d in plan_dishes(DishesRequest(protein_g=15, exclude_ids=["white_rice"])):
        assert "white_rice" not in {i.id for i in d.score.items}


def test_chat_and_planner_agree_on_the_cost_of_a_week():
    a = ask("We are 2 adults and 2 children with 1000 taka a week")
    dish = client.post("/api/dishes", json={"protein_g": 11}).json()["dishes"][0]
    rice = next(i for i in client.get("/api/ingredients").json()["plant_ingredients"] if i["id"] == "white_rice")
    meals = 4 * 2 * 7
    expected = meals * (dish["score"]["cost_bdt"] + 0.075 * rice["price_bdt_per_kg_open"] + 0.1 * 50)
    assert a["protein_g_per_day"] == 150
    assert abs(a["weekly_cost_bdt"] - expected) <= 1


def test_dish_question_gets_a_dish_answer():
    a = ask("Is khichuri a complete protein?")
    assert "95%" in a["answer"] and a["weekly_cost_bdt"] is None
    assert "৯৫%" in ask("খিচুড়ি কি সম্পূর্ণ প্রোটিন?")["answer"]


def test_swap_partner_and_need_questions():
    assert "eggs" in ask("What can I eat instead of egg?")["answer"]
    assert "Lentil" in ask("Which foods go well with rice to make complete protein?")["answer"]
    assert ask("ভাতের সাথে কোন খাবার খেলে প্রোটিন সম্পূর্ণ হয়?")["foods"]
    assert "50 g" in ask("How much protein does an adult need?")["answer"]


@pytest.mark.parametrize("q", ["My son is allergic to soya, what can he eat?", "আমার ছেলের সয়াতে অ্যালার্জি, কী খাবে?",
                               "I have kidney disease and 1000 taka", "What is the capital of France?"])
def test_no_food_is_named_when_the_calculator_cannot_answer_safely(q):
    a = ask(q)
    assert a["foods"] == [] and a["weekly_cost_bdt"] is None


def test_days_are_not_people():
    assert "For 3 people" in ask("Plan 7 days for 3 people with 900 taka")["answer"]


def test_health_says_if_the_server_is_ready_for_a_pilot(monkeypatch):
    monkeypatch.delenv("PILOT_ADMIN_TOKEN", raising=False)
    assert client.get("/api/health").json()["pilot"] == {"data_survives_deploys": True, "signups_readable": False}


def test_number_words_and_big_money_words():
    assert advisor_agent._digits("পাঁচ জন, দেড় হাজার টাকা") == "5 জন, 1500 টাকা"
    assert advisor_agent._digits("two adults and one child, 1,500 taka") == "2 adults and 1 child, 1500 taka"
    assert advisor_agent._digits("which one is better?") == "which one is better?"
    assert "৫ জনের" in ask("পাঁচ জনের জন্য দেড় হাজার টাকায় সপ্তাহের বাজার")["answer"]


def test_price_comparison_is_answered():
    a = ask("Is egg cheaper than dal?")
    assert "20 g of protein" in a["answer"] and a["weekly_cost_bdt"] is None
    assert a["foods"][0] == "Red Lentil"
    assert "সবচেয়ে সস্তা" in ask("ডিম নাকি ডাল, কোনটা সস্তা?")["answer"]


def test_child_question_uses_the_age():
    assert ask("What should my 5 year old child eat?")["protein_g_per_day"] == 25
    assert ask("আমার ১৫ বছরের ছেলে কী খাবে?")["protein_g_per_day"] == 45
    baby = ask("What can my 2 year old child eat?")
    assert "health worker" in baby["answer"] and not baby["foods"]


@pytest.mark.parametrize("contact,ok", [
    ("01712345678", True), ("+880 1712-345678", True), ("০১৭১২৩৪৫৬৭৮", True), ("a.b@example.org", True),
    ("      ", False), ("abcdef", False), ("12345", False), ("0171234", False), ("a@b", False),
])
def test_pilot_contact_must_be_reachable(contact, ok):
    r = client.post("/api/pilot/signup", json={"role": "family", "contact": contact, "consent": True})
    assert (r.status_code == 200) is ok


def test_food_maker_reports_a_missed_budget_and_only_real_ingredients():
    r = client.post("/api/agent/formulate", json={"brief": "Soy-free, gluten-free snack under 5 taka"}).json()
    assert r["score"]["cost_bdt"] > 5 and not r["audit_passed"]
    assert "over budget" in " ".join(r["audit_notes_en"]).lower()
    ids = {i["id"] for i in r["score"]["items"]}
    steps = " ".join(r["recipe_steps_en"]).lower()
    assert ("soy chunks" in steps) == ("soy_tvp" in ids)
    assert ("mushroom" in steps) == ("oyster_mushroom" in ids)


def test_solver_survives_many_short_lived_threads():
    """HiGHS froze the server when its calling threads came and went; see backend/core/optimizer.py."""
    import threading

    done: list[int] = []

    def work() -> None:
        done.append(len(plan_dishes(DishesRequest(protein_g=15))))

    for _ in range(60):
        batch = [threading.Thread(target=work, daemon=True) for _ in range(4)]
        for t in batch:
            t.start()
        for t in batch:
            t.join(timeout=20)
    assert len(done) == 240
