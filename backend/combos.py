"""Affordable local food combinations with transparent nutrition (GET /api/combos).

Each combination is a dish Bangladeshi families already cook (khichuri, dal-ruti …),
in its usual home ratio by dry weight. For one serving (default: 20 g protein,
about one adult meal) we report:

* the full nutrition label, cost and carbon footprint, from the same deterministic
  scorer the rest of the app uses (no AI in any number);
* protein quality on the FAO (2013) DIAAS scale, graded the way FAO grades it:
  100 % or more = excellent (complete), 75-99 % = good, below 75 % = low;
* how each food scores alone, so people can see why the mix works;
* if the dish is not yet complete, the smallest add-on that makes it complete
  (a little soya, an egg …), found by testing every amount in 1 % steps;
* what the same protein would cost from chicken, egg, fish or beef;
* where every number comes from (nutrition and price source, verified or estimate).
"""

from __future__ import annotations

from functools import lru_cache
from typing import Any, Literal

from fastapi import APIRouter, Query

from backend.core.data import PriceTier, load_ingredients
from backend.core.scoring import BlendScore, score_blend

router = APIRouter(prefix="/api")

Band = Literal["excellent", "good", "low"]

# Dishes and their usual home ratio (dry weight parts). Order = how familiar the dish is.
COMBOS: tuple[dict[str, Any], ...] = (
    {
        "id": "khichuri",
        "emoji": "🍚",
        "dish_en": "Khichuri / dal-bhat",
        "dish_bn": "খিচুড়ি / ডাল-ভাত",
        "parts": {"white_rice": 2, "red_lentil": 1},
        "why_en": "Dal is short of one protein building block and rice of another. Eaten together, each fills the other's gap.",
        "why_bn": "ডালে একটি প্রোটিন-উপাদান কম, চালে আরেকটি। একসাথে খেলে একে অপরের ঘাটতি পূরণ করে।",
    },
    {
        "id": "dal_ruti",
        "emoji": "🫓",
        "dish_en": "Dal with ruti",
        "dish_bn": "ডাল-রুটি",
        "parts": {"wheat_atta": 1, "red_lentil": 1},
        "why_en": "Atta brings what dal lacks. One of the cheapest good-quality meals.",
        "why_bn": "ডালে যা কম, আটা তা কিছুটা পূরণ করে। সবচেয়ে কম খরচের ভালো মানের খাবারগুলোর একটি।",
    },
    {
        "id": "moog_khichuri",
        "emoji": "🥣",
        "dish_en": "Moong dal khichuri",
        "dish_bn": "মুগ ডালের খিচুড়ি",
        "parts": {"white_rice": 2, "mung_bean": 1},
        "why_en": "Light and easy to digest — good for children, older people and anyone unwell.",
        "why_bn": "হালকা ও সহজপাচ্য — শিশু, বয়স্ক ও অসুস্থদের জন্য ভালো।",
    },
    {
        "id": "chola_ruti",
        "emoji": "🧆",
        "dish_en": "Chola (ghugni) with ruti",
        "dish_bn": "ছোলা (ঘুগনি) ও রুটি",
        "parts": {"wheat_atta": 1, "chickpea": 1},
        "why_en": "Chola is rich in the building block atta lacks, and keeps you full for longer.",
        "why_bn": "আটায় যা কম, ছোলায় তা বেশি — আর অনেকক্ষণ পেট ভরা রাখে।",
    },
    {
        "id": "cholar_dal_bhat",
        "emoji": "🍛",
        "dish_en": "Cholar dal with rice",
        "dish_bn": "ছোলার ডাল ও ভাত",
        "parts": {"white_rice": 2, "chickpea": 1},
        "why_en": "A festive dal that also works every day; rice and chola complete each other well.",
        "why_bn": "উৎসবের ডাল, প্রতিদিনও চলে; চাল আর ছোলা একে অপরকে ভালোভাবে পূরণ করে।",
    },
    {
        "id": "mashkalai_bhat",
        "emoji": "🥘",
        "dish_en": "Mashkalai dal with rice",
        "dish_bn": "মাষকলাই ডাল ও ভাত",
        "parts": {"white_rice": 2, "black_gram": 1},
        "why_en": "Mashkalai adds extra iron, which helps against tiredness and anaemia.",
        "why_bn": "মাষকলাই বাড়তি আয়রন দেয়, যা ক্লান্তি ও রক্তস্বল্পতা কমাতে সাহায্য করে।",
    },
    {
        "id": "soya_khichuri",
        "emoji": "🍲",
        "dish_en": "Soya khichuri",
        "dish_bn": "সয়া খিচুড়ি",
        "parts": {"white_rice": 2, "red_lentil": 1, "soy_tvp": 0.5},
        "why_en": "A handful of soya chunks turns ordinary khichuri into a complete protein, like meat.",
        "why_bn": "এক মুঠো সয়াবিন বড়ি সাধারণ খিচুড়িকে মাংসের মতো সম্পূর্ণ প্রোটিনে বদলে দেয়।",
    },
    {
        "id": "soya_keema_ruti",
        "emoji": "🥙",
        "dish_en": "Soya keema with ruti",
        "dish_bn": "সয়া কিমা ও রুটি",
        "parts": {"wheat_atta": 2, "soy_tvp": 1},
        "why_en": "Chewy like meat keema, at a fraction of the price.",
        "why_bn": "মাংসের কিমার মতো চিবানো ভাব, দাম অনেক কম।",
    },
)

# Foods tried as add-ons that complete a dish. Eggs are a common, cheap animal add-on.
BOOSTERS: tuple[str, ...] = ("soy_tvp", "soybean_dry", "egg_farm", "chickpea", "black_gram", "sesame_seed")
ANIMAL_IDS: tuple[str, ...] = ("egg_farm", "fish_pangas_rohu", "chicken_broiler", "beef_boneless")
EGG_G = 50.0  # edible part of one farm egg


def quality_band(score: float) -> Band:
    """FAO (2013) protein quality claims: ≥1.00 excellent/high, 0.75-0.99 good, below that no claim."""
    if score >= 0.995:
        return "excellent"
    if score >= 0.75:
        return "good"
    return "low"


def _grams_for(parts: dict[str, float], protein_g: float) -> dict[str, float]:
    """Scale a dish's dry-weight ratio so it gives `protein_g` of protein."""
    ings = load_ingredients()
    protein_per_unit = sum(ings[i].protein_g_per_100g / 100.0 * p for i, p in parts.items())
    k = protein_g / protein_per_unit
    return {i: round(p * k, 1) for i, p in parts.items()}


def _quality(sc: BlendScore) -> dict[str, Any]:
    return {
        "score": round(sc.active_quality_score, 3),
        "pct": round(min(sc.active_quality_score, 1.5) * 100),
        "band": quality_band(sc.active_quality_score),
        "limiting_en": sc.limiting_aa_label_en,
        "limiting_bn": sc.limiting_aa_label_bn,
    }


def _label(sc: BlendScore) -> dict[str, float]:
    return {
        "mass_g": round(sc.total_mass_g, 1),
        "protein_g": round(sc.total_protein_g, 1),
        "kcal": round(4 * (sc.total_protein_g + sc.carbs_g) + 9 * sc.fat_g),
        "carbs_g": round(sc.carbs_g, 1),
        "fat_g": round(sc.fat_g, 1),
        "fibre_g": round(sc.fiber_g, 1),
        "iron_mg": round(sc.iron_mg, 2),
        "zinc_mg": round(sc.zinc_mg, 2),
        "cost_bdt": round(sc.cost_bdt, 2),
        "co2e_g": round(sc.co2e_g),
    }


def _items(sc: BlendScore, tier: PriceTier) -> list[dict[str, Any]]:
    ings = load_ingredients()
    out = []
    for it in sc.items:
        ing = ings[it.id]
        out.append(
            {
                "id": it.id,
                "name": ing.name,
                "name_bn": ing.name_bn,
                "grams": round(it.grams, 1),
                "protein_g": round(it.protein_g, 1),
                "cost_bdt": round(it.cost_bdt, 2),
                "price_bdt_per_kg": ing.price_for_tier(tier),
                "verified": ing.verified,
                "source_nutrition": ing.source_nutrition,
                "source_price": ing.source_price,
            }
        )
    return out


def _alone(food_id: str, protein_g: float, tier: PriceTier) -> dict[str, Any]:
    sc = score_blend(_grams_for({food_id: 1}, protein_g), price_tier=tier)
    return {"id": food_id, **_quality(sc), "cost_bdt": round(sc.cost_bdt, 2)}


def _booster(base: dict[str, float], protein_g: float, tier: PriceTier, avoid: set[str]) -> dict[str, Any] | None:
    """Cheapest single add-on that makes the dish complete, at the smallest amount that does it.

    The add-on replaces a share f of the dish's protein (f = 1 %, 2 % … 40 %); the first f
    that reaches a DIAAS of 1.00 is kept. Among add-ons the cheapest serving wins.
    """
    ings = load_ingredients()
    best: tuple[float, dict[str, Any]] | None = None
    for b in BOOSTERS:
        if b in base or set(ings[b].allergens) & avoid:
            continue
        b_per_g = ings[b].protein_g_per_100g / 100.0
        for step in range(1, 41):
            f = step / 100.0
            grams = {i: round(g * (1 - f), 1) for i, g in base.items()}
            grams[b] = round(protein_g * f / b_per_g, 1)
            sc = score_blend(grams, price_tier=tier)
            if sc.active_quality_score >= 0.995:
                cand = {
                    "id": b,
                    "name": ings[b].name,
                    "name_bn": ings[b].name_bn,
                    "grams": grams[b],
                    "eggs": round(grams[b] / EGG_G, 2) if b == "egg_farm" else None,
                    "cost_bdt": round(sc.cost_bdt, 2),
                    "quality": _quality(sc),
                    "label": _label(sc),
                    "items": _items(sc, tier),
                    "allergens": [a for a in sc.allergens_present if a and a != "none"],
                }
                if best is None or sc.cost_bdt < best[0]:
                    best = (sc.cost_bdt, cand)
                break
    return best[1] if best else None


def _animal(protein_g: float, tier: PriceTier) -> list[dict[str, Any]]:
    ings = load_ingredients()
    out = []
    for a in ANIMAL_IDS:
        ing = ings[a]
        grams = protein_g / (ing.protein_g_per_100g / 100.0)
        out.append(
            {
                "id": a,
                "name": ing.name,
                "name_bn": ing.name_bn,
                "grams": round(grams),
                "cost_bdt": round(grams / 1000.0 * ing.price_for_tier(tier), 2),
            }
        )
    return out


@lru_cache(maxsize=64)
def build_combos(tier: PriceTier = "open_market", protein_g: float = 20.0, avoid: tuple[str, ...] = ()) -> dict[str, Any]:
    ings = load_ingredients()
    avoid_set = set(avoid)
    animal = _animal(protein_g, tier)
    chicken = next(a["cost_bdt"] for a in animal if a["id"] == "chicken_broiler")
    combos = []
    for c in COMBOS:
        if any(set(ings[i].allergens) & avoid_set for i in c["parts"]):
            continue
        grams = _grams_for(c["parts"], protein_g)
        sc = score_blend(grams, price_tier=tier)
        q = _quality(sc)
        combos.append(
            {
                "id": c["id"],
                "emoji": c["emoji"],
                "dish_en": c["dish_en"],
                "dish_bn": c["dish_bn"],
                "why_en": c["why_en"],
                "why_bn": c["why_bn"],
                "ratio": c["parts"],
                "quality": q,
                "label": _label(sc),
                "items": _items(sc, tier),
                "allergens": [a for a in sc.allergens_present if a and a != "none"],
                "alone": [_alone(i, protein_g, tier) for i in c["parts"]],
                "booster": None if q["band"] == "excellent" else _booster(grams, protein_g, tier, avoid_set),
                "chicken_cost_bdt": chicken,
                "saving_vs_chicken_pct": round((1 - sc.cost_bdt / chicken) * 100) if chicken else None,
            }
        )
    combos.sort(key=lambda x: x["label"]["cost_bdt"])
    return {
        "price_tier": tier,
        "protein_g": protein_g,
        "standard": "fao_2013_diaas",
        "bands": {"excellent": 1.0, "good": 0.75},
        "animal": animal,
        "combos": combos,
    }


@router.get("/combos")
def combos(
    price_tier: PriceTier = "open_market",
    protein_g: float = Query(20.0, ge=10.0, le=40.0),
    avoid: str = Query("", description="Comma-separated allergens to leave out: soy, gluten, peanut, sesame, egg"),
) -> dict[str, Any]:
    """Familiar local dishes with their full nutrition, protein quality and cost per serving."""
    allergens = tuple(sorted({a.strip().lower() for a in avoid.split(",") if a.strip()}))
    return build_combos(price_tier, round(protein_g, 1), allergens)
