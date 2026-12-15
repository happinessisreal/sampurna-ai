"""MCP server for Bangladeshi food prices and crowd price reports (sampurna-prices-mcp).

Run: uv run python -m backend.mcp_prices
"""

from __future__ import annotations

from typing import Literal

try:
    from mcp.server.mcpserver import MCPServer
except ImportError:  # pragma: no cover — fallback for mcp<2
    from mcp.server.fastmcp import FastMCP as MCPServer

from backend.community import PriceReportIn, add_price_report, price_report_summary, prices_meta
from backend.core.data import list_plant_ingredients

mcp = MCPServer("sampurna-prices-mcp")


@mcp.tool()
def list_food_prices(sort_by: Literal["protein_cost", "price", "name"] = "protein_cost") -> list[dict]:
    """Shop and TCB prices (BDT/kg) for every plant food, with the cost of 100 g of protein."""
    rows = []
    for ing in list_plant_ingredients():
        per100 = ing.price_bdt_per_kg_open / (ing.protein_g_per_100g * 10) * 100 if ing.protein_g_per_100g else None
        rows.append(
            {
                "id": ing.id,
                "name": ing.name,
                "name_bn": ing.name_bn,
                "protein_g_per_100g": ing.protein_g_per_100g,
                "shop_bdt_per_kg": ing.price_bdt_per_kg_open,
                "tcb_bdt_per_kg": ing.price_bdt_per_kg_tcb,
                "bdt_per_100g_protein": round(per100, 1) if per100 else None,
                "source": ing.source_price,
            }
        )
    key = {"protein_cost": lambda r: r["bdt_per_100g_protein"] or 1e9, "price": lambda r: r["shop_bdt_per_kg"], "name": lambda r: r["name"]}
    return sorted(rows, key=key[sort_by])


@mcp.tool()
def price_freshness() -> dict:
    """When the price list was last updated, its source, and whether it is stale."""
    return prices_meta()


@mcp.tool()
def crowd_prices(days: int = 60) -> dict:
    """Median price people reported paying per food over the last N days."""
    return price_report_summary(days=days)


@mcp.tool()
def report_price(ingredient_id: str, price_bdt_per_kg: float, place: str | None = None) -> dict:
    """Record a price someone paid (BDT/kg). Writes to the app database."""
    return add_price_report(PriceReportIn(ingredient_id=ingredient_id, price=price_bdt_per_kg, place=place))


if __name__ == "__main__":
    mcp.run()
