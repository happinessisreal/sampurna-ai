"""Everyday dishes for the weekly plan (POST /api/dishes).

The optimiser on its own finds the cheapest *mix*, which is not always a dish: it could
answer "dal with ruti" using 1 g of atta. Here every dish keeps the shares that make it that
dish (khichuri is at least half rice, ruti meals at least 45 % atta) and the optimiser only
chooses the rest. Each dish must still be a complete protein (FAO 2013 DIAAS >= 1.00).

The web planner, the advisor chat and the SMS reply all use this module, so they agree.
"""

from __future__ import annotations

import math
from typing import Any, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from backend.core.baselines import compare_to_baselines
from backend.core.data import PriceTier, list_plant_ingredients, load_ingredients
from backend.core.optimizer import OptimizeRequest, optimize_blend
from backend.core.scoring import BlendScore, score_blend

router = APIRouter(prefix="/api")

MIN_FOOD_SHARE = 0.05  # nobody shops for or cooks 1 g of a food: smaller shares are left out
MAX_DISHES = 3
# Without soya only two dishes reach a full DIAAS of 1.00, which made the same two meals all week. Then the menu may
# also use everyday dishes this close to it. They are never shown as complete.
NEARLY = 0.9
ENOUGH_DISHES = 5

# main = the food that names the dish; min = smallest share of dry weight; extra = what may complete it.
DISHES: tuple[dict[str, Any], ...] = (
    {"id": "soya_keema", "en": "Soya keema", "bn": "সয়া কিমা", "main": "soy_tvp",
     "min": {"soy_tvp": 0.6}, "extra": ("red_lentil", "soybean_dry", "chickpea")},
    {"id": "soya_keema_ruti", "en": "Soya keema with ruti", "bn": "সয়া কিমা ও রুটি", "main": "soy_tvp",
     "min": {"wheat_atta": 0.5, "soy_tvp": 0.2}, "extra": ("red_lentil",)},
    {"id": "soya_khichuri", "en": "Soya khichuri", "bn": "সয়া খিচুড়ি", "main": "soy_tvp",
     "min": {"white_rice": 0.5, "red_lentil": 0.2, "soy_tvp": 0.05}, "extra": ()},
    {"id": "dal_ruti", "en": "Dal with ruti", "bn": "ডাল-রুটি", "main": "red_lentil",
     "min": {"wheat_atta": 0.45, "red_lentil": 0.35}, "extra": ("soy_tvp", "chickpea", "black_gram", "mung_bean")},
    {"id": "khichuri", "en": "Dal khichuri", "bn": "ডাল খিচুড়ি", "main": "red_lentil",
     "min": {"white_rice": 0.5, "red_lentil": 0.3}, "extra": ("soy_tvp", "chickpea", "black_gram", "mung_bean")},
    {"id": "chola_ruti", "en": "Chola (ghugni) with ruti", "bn": "ছোলা (ঘুগনি) ও রুটি", "main": "chickpea",
     "min": {"wheat_atta": 0.45, "chickpea": 0.3}, "extra": ("soy_tvp", "red_lentil", "black_gram")},
    {"id": "cholar_dal_bhat", "en": "Cholar dal with rice", "bn": "ছোলার ডাল ও ভাত", "main": "chickpea",
     "min": {"white_rice": 0.5, "chickpea": 0.3}, "extra": ("soy_tvp", "red_lentil", "black_gram", "mung_bean")},
    {"id": "moog_khichuri", "en": "Moong dal khichuri", "bn": "মুগ ডালের খিচুড়ি", "main": "mung_bean",
     "min": {"white_rice": 0.5, "mung_bean": 0.3}, "extra": ("soy_tvp", "red_lentil", "chickpea", "black_gram")},
    {"id": "mashkalai_bhat", "en": "Mashkalai dal with rice", "bn": "মাষকলাই ডাল ও ভাত", "main": "black_gram",
     "min": {"white_rice": 0.5, "black_gram": 0.3}, "extra": ("soy_tvp", "red_lentil", "chickpea", "mung_bean")},
    # Without soya it takes several kinds of dal to complete rice.
    {"id": "mixed_dal_khichuri", "en": "Mixed dal khichuri", "bn": "পাঁচমিশালি ডালের খিচুড়ি", "main": "mixed_dal",
     "min": {"white_rice": 0.4}, "extra": ("red_lentil", "chickpea", "black_gram", "mung_bean")},
)

# Fish, egg and chicken plates: one ordinary piece each, and dal gives the rest of the protein.
ANIMAL_DISHES: tuple[dict[str, Any], ...] = (
    {"id": "egg_curry", "kind": "egg", "en": "Egg curry with dal", "bn": "ডিমের তরকারি ও ডাল", "food": "egg_farm", "piece_g": 50},
    {"id": "fish_curry", "kind": "fish", "en": "Fish curry with dal", "bn": "মাছের ঝোল ও ডাল", "food": "fish_pangas_rohu", "piece_g": 60},
    {"id": "chicken_curry", "kind": "chicken", "en": "Chicken curry with dal", "bn": "মুরগির ঝোল ও ডাল", "food": "chicken_broiler", "piece_g": 60},
)
DALS = ("red_lentil", "mung_bean", "black_gram", "chickpea")


class DishesRequest(BaseModel):
    protein_g: float = Field(default=15.0, ge=5.0, le=100.0, description="Protein per serving")
    price_tier: PriceTier = "open_market"
    excluded_allergens: list[str] = Field(default_factory=list)
    exclude_ids: list[str] = Field(default_factory=list)
    price_overrides: dict[str, float] = Field(default_factory=dict)


class Dish(BaseModel):
    id: str
    name_en: str
    name_bn: str
    score: BlendScore
    kind: Literal["plant", "egg", "fish", "chicken"] = "plant"
    staple: Literal["white_rice", "wheat_atta"] = "white_rice"  # more of what the dish is eaten with


def _solve(
    req: DishesRequest, min_share: dict[str, float], allowed: set[str], min_score: float = 1.0
) -> BlendScore | None:
    """Cheapest mix of at least this protein quality (1.0 = complete) of the allowed foods, without foods too small to buy or cook."""
    keep = set(allowed)
    best: BlendScore | None = None
    while True:
        res = optimize_blend(
            OptimizeRequest(
                mode="cheapest",
                min_score=min_score,
                protein_target_g=req.protein_g,
                max_mass_g=500,
                price_tier=req.price_tier,
                excluded_allergens=req.excluded_allergens,
                exclude_ids=[*req.exclude_ids, *(i.id for i in list_plant_ingredients() if i.id not in keep)],
                price_overrides=req.price_overrides,
                min_share_by_id=min_share,
                max_share_override=0.8 if min_share else None,
            )
        )
        if not res.feasible or res.score is None:
            return best
        best = res.score
        small = {i.id for i in best.items if i.grams < MIN_FOOD_SHARE * best.total_mass_g and i.id not in min_share}
        if not small:
            return best
        keep -= small


def _plant_dishes(req: DishesRequest, min_score: float = 1.0) -> list[tuple[str, Dish]]:
    """Every everyday plant dish that is possible, with its main food, cheapest first."""
    found: list[tuple[str, Dish]] = []
    for d in DISHES:
        sc = _solve(req, d["min"], {*d["min"], *d["extra"]}, min_score)
        if sc is not None:
            staple = "wheat_atta" if "wheat_atta" in d["min"] else "white_rice"
            found.append((d["main"], Dish(id=d["id"], name_en=d["en"], name_bn=d["bn"], score=sc, staple=staple)))
    return sorted(found, key=lambda x: x[1].score.cost_bdt)


def _animal_dishes(req: DishesRequest) -> list[Dish]:
    foods = load_ingredients()

    def allowed(fid: str) -> bool:
        return fid not in req.exclude_ids and not set(foods[fid].allergens) & set(req.excluded_allergens)

    dal = next((f for f in DALS if allowed(f)), None)
    out = []
    for d in ANIMAL_DISHES:
        if not allowed(d["food"]):
            continue
        per_g = foods[d["food"]].protein_g_per_100g / 100
        grams = {d["food"]: min(d["piece_g"], req.protein_g / per_g)}
        rest = req.protein_g - grams[d["food"]] * per_g
        if rest > 0.5 and dal:
            grams[dal] = rest / (foods[dal].protein_g_per_100g / 100)
        sc = score_blend(grams, price_tier=req.price_tier, price_overrides=req.price_overrides)
        out.append(Dish(id=d["id"], name_en=d["en"], name_bn=d["bn"], score=sc, kind=d["kind"]))
    return out


def menu_dishes(req: DishesRequest) -> list[Dish]:
    """Everything the weekly menu can choose from: complete plant dishes cheapest first, nearly complete ones if
    there are few of those, then egg, fish and chicken plates."""
    plants = [d for _, d in _plant_dishes(req)] or plan_dishes(req)
    if len(plants) < ENOUGH_DISHES:
        have = {d.id for d in plants}
        plants += [d for _, d in _plant_dishes(req, NEARLY) if d.id not in have]
    return plants + _animal_dishes(req)


def plan_dishes(req: DishesRequest) -> list[Dish]:
    """Up to three affordable complete-protein dishes, cheapest first, each built on a different main food."""
    out: list[Dish] = []
    mains: set[str] = set()
    for main, dish in _plant_dishes(req):
        if main not in mains:
            mains.add(main)
            out.append(dish)
    if not out:
        # Unusual exclusions: no everyday dish works, so offer the cheapest complete mix.
        sc = _solve(req, {}, {i.id for i in list_plant_ingredients()})
        if sc is not None:
            out.append(Dish(id="mixed", name_en="Mixed dish", name_bn="মিশ্র পদ", score=sc))
    return out[:MAX_DISHES]


# ------------------------------------------------------------ cost of a week
# Same rules as the web planner (frontend/src/components/consumer/household.ts and planMath.ts).

PLAN_SHARE = 0.6  # share of daily protein the planned meals cover
SIDE_RICE_G = 75  # raw rice and vegetables served with every meal
SIDE_VEG_G = 100
VEG_PRICE_KG = 50.0


def protein_per_meal(daily_need_g: float, people: int, meals_per_day: int) -> int:
    raw = daily_need_g * PLAN_SHARE / max(people, 1) / max(meals_per_day, 1)
    return min(40, max(5, math.floor(raw + 0.5)))


def side_costs(meals: int, tier: PriceTier, staple: str = "white_rice") -> dict[str, tuple[float, float]]:
    """Rice (or atta, for ruti dishes) and vegetables for `meals` servings: {id: (grams, cost)}."""
    return {
        staple: (SIDE_RICE_G * meals, SIDE_RICE_G * meals / 1000 * load_ingredients()[staple].price_for_tier(tier)),
        "veg": (SIDE_VEG_G * meals, SIDE_VEG_G * meals / 1000 * VEG_PRICE_KG),
    }


def week_plan(
    daily_need_g: float,
    people: int,
    budget_bdt: float,
    days: int = 7,
    meals_per_day: int = 2,
    price_tier: PriceTier = "open_market",
    excluded_allergens: list[str] | None = None,
) -> dict[str, Any] | None:
    """Lowest cost of a plan: the cheapest dish every day plus rice and vegetables. None if no dish is possible."""
    people, days, meals_per_day = max(people, 1), max(days, 1), max(meals_per_day, 1)
    per_meal = protein_per_meal(daily_need_g, people, meals_per_day)
    options = plan_dishes(
        DishesRequest(protein_g=per_meal, price_tier=price_tier, excluded_allergens=excluded_allergens or [])
    )
    if not options:
        return None
    meals = people * days * meals_per_day
    dish = options[0]
    foods = {i.id: [i.grams * meals, i.cost_bdt * meals] for i in dish.score.items}
    for fid, (grams, cost) in side_costs(meals, price_tier, dish.staple).items():
        row = foods.setdefault(fid, [0.0, 0.0])
        row[0] += grams
        row[1] += cost
    names = {i.id: (i.name, i.name_bn) for i in list_plant_ingredients()} | {"veg": ("Seasonal vegetables", "মৌসুমি সবজি")}
    total = sum(c for _, c in foods.values())
    return {
        "meals": meals,
        "protein_per_meal_g": per_meal,
        "dish": dish,
        "other_dishes": options[1:],
        "foods": [
            {"id": k, "name": names[k][0], "name_bn": names[k][1], "kg": round(g / 1000, 2), "cost_bdt": round(c)}
            for k, (g, c) in foods.items()
        ],
        "total_cost_bdt": round(total),
        "within_budget": total <= budget_bdt + 0.5,
        "money_left_bdt": round(budget_bdt - total),
    }


@router.post("/dishes")
def dishes(req: DishesRequest) -> dict[str, Any]:
    """Everything the weekly menu can choose from, per serving, with the same protein from chicken for comparison."""
    out = []
    for d in menu_dishes(req):
        chicken = next(
            b for b in compare_to_baselines(d.score, price_tier=req.price_tier, price_overrides=req.price_overrides)
            if b.baseline_id == "chicken_broiler"
        )
        k = d.score.total_protein_g / 20.0
        out.append({**d.model_dump(), "chicken": {"cost": chicken.cost_bdt * k, "co2": chicken.co2e_g * k}})
    return {"dishes": out}
