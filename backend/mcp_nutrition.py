"""MCP server for household protein needs and weekly meal plans (sampurna-nutrition-mcp).

Run: uv run python -m backend.mcp_nutrition
"""

from __future__ import annotations

from typing import Literal

try:
    from mcp.server.mcpserver import MCPServer
except ImportError:  # pragma: no cover — fallback for mcp<2
    from mcp.server.fastmcp import FastMCP as MCPServer

from backend.community import SmsIn, sms_plan
from backend.core.data import PriceTier
from backend.core.optimizer import OptimizeRequest, optimize_blend

mcp = MCPServer("sampurna-nutrition-mcp")

# Same reference values as the web planner (frontend/src/components/consumer/household.ts).
DEFAULT_NEED_G = {"adult": 50, "teen": 45, "child": 25, "older": 55, "pregnant": 70}
G_PER_KG = {"adult": 0.8, "teen": 0.85, "child": 0.95, "older": 1.0, "pregnant": 1.1}
PLAN_SHARE = 0.6  # share of daily protein the planned meals cover
Kind = Literal["adult", "teen", "child", "older", "pregnant"]


TRIMESTER_EXTRA = {"pregnancy_t1": 1, "pregnancy_t2": 10, "pregnancy_t3": 31}


def person_need(kind: Kind, weight_kg: float | None = None, condition: str = "none") -> int:
    """Daily protein (g), the same rule as memberNeed() in the web planner."""
    if condition == "kidney":
        return round((weight_kg or 55) * 0.6)
    if condition in TRIMESTER_EXTRA:
        return round((weight_kg * 0.8 if weight_kg else 50) + TRIMESTER_EXTRA[condition])
    return round(weight_kg * G_PER_KG[kind]) if weight_kg else DEFAULT_NEED_G[kind]


@mcp.tool()
def household_protein_need(
    adults: int = 0, teens: int = 0, children: int = 0, older: int = 0, pregnant: int = 0
) -> dict:
    """Daily protein need (g) for a household, by group, using reference intakes."""
    counts = {"adult": adults, "teen": teens, "child": children, "older": older, "pregnant": pregnant}
    by_group = {k: n * DEFAULT_NEED_G[k] for k, n in counts.items() if n > 0}
    total = sum(by_group.values())
    return {
        "per_group_g": by_group,
        "total_g_per_day": total,
        "planned_meals_cover_g": round(total * PLAN_SHARE),
        "note": "Approximate reference values, not medical advice.",
    }


@mcp.tool()
def plan_week(
    people: int,
    budget_bdt: float,
    days: int = 7,
    meals_per_day: int = 2,
    price_tier: PriceTier = "open_market",
    excluded_allergens: list[str] | None = None,
) -> dict:
    """Cheapest complete-protein meal for a household, scaled to a shopping list and checked against the budget."""
    meals = max(people, 1) * max(days, 1) * max(meals_per_day, 1)
    per_meal_g = min(40.0, max(10.0, DEFAULT_NEED_G["adult"] * PLAN_SHARE / max(meals_per_day, 1)))
    res = optimize_blend(
        OptimizeRequest(
            mode="cheapest",
            protein_target_g=per_meal_g,
            price_tier=price_tier,
            excluded_allergens=excluded_allergens or [],
        )
    )
    if not res.feasible or res.score is None:
        return {"feasible": False, "message": res.message_en}
    sc = res.score
    cost = sc.cost_bdt * meals
    return {
        "feasible": True,
        "meals": meals,
        "protein_per_meal_g": round(per_meal_g, 1),
        "shopping_list_kg": {i.name: round(i.grams * meals / 1000, 2) for i in sc.items},
        "total_cost_bdt": round(cost),
        "within_budget": cost <= budget_bdt,
        "money_left_bdt": round(budget_bdt - cost),
    }


@mcp.tool()
def sms_meal_plan(text: str) -> str:
    """Bangla SMS reply for a text like "4 1000" (people, taka for 7 days)."""
    return sms_plan(SmsIn(text=text[:160]))["reply"]


if __name__ == "__main__":
    mcp.run()
