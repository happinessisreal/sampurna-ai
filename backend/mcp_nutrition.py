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
from backend.dishes import PLAN_SHARE, week_plan

mcp = MCPServer("sampurna-nutrition-mcp")

# Same reference values as the web planner (frontend/src/components/consumer/household.ts).
DEFAULT_NEED_G = {"adult": 50, "teen": 45, "child": 25, "older": 55, "pregnant": 70}
G_PER_KG = {"adult": 0.8, "teen": 0.85, "child": 0.95, "older": 1.0, "pregnant": 1.1}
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
    protein_need_g_per_day: float | None = None,
) -> dict:
    """Cheapest complete-protein dish plus rice and vegetables, as a shopping list checked against the budget.

    protein_need_g_per_day is the whole household's need (from household_protein_need); without it everyone
    is counted as an adult.
    """
    need = protein_need_g_per_day or DEFAULT_NEED_G["adult"] * max(people, 1)
    week = week_plan(need, people, budget_bdt, days, meals_per_day, price_tier, excluded_allergens)
    if week is None:
        return {"feasible": False, "message": "No complete-protein dish is possible with these exclusions."}
    return {
        "feasible": True,
        "meals": week["meals"],
        "protein_per_meal_g": week["protein_per_meal_g"],
        "cheapest_dish": week["dish"].name_en,
        "other_dishes": [d.name_en for d in week["other_dishes"]],
        "shopping_list_kg": {f["name"]: f["kg"] for f in week["foods"]},
        "total_cost_bdt": week["total_cost_bdt"],
        "cost_includes": "the protein dish, rice and vegetables",
        "within_budget": week["within_budget"],
        "money_left_bdt": week["money_left_bdt"],
    }


@mcp.tool()
def sms_meal_plan(text: str) -> str:
    """Bangla SMS reply for a text like "4 1000" (people, taka for 7 days)."""
    return sms_plan(SmsIn(text=text[:160]))["reply"]


if __name__ == "__main__":
    mcp.run()
