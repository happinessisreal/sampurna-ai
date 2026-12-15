"""MCP server for the food-science knowledge graph and the analytics warehouse (sampurna-knowledge-mcp).

Run: uv run python -m backend.mcp_knowledge
"""

from __future__ import annotations

try:
    from mcp.server.mcpserver import MCPServer
except ImportError:  # pragma: no cover — fallback for mcp<2
    from mcp.server.fastmcp import FastMCP as MCPServer

from backend.agent.knowledge_graph import get_graph
from backend.agent.rag import list_all_papers
from backend.warehouse import analytics, refresh

mcp = MCPServer("sampurna-knowledge-mcp")


@mcp.tool()
def food_profile(food_id: str) -> dict:
    """A food's amino acids vs the FAO 2013 reference, its limiting amino acid, foods that complement it and papers about it."""
    return get_graph().food_profile(food_id)


@mcp.tool()
def best_partners(food_id: str) -> list[dict]:
    """Foods that fill this food's amino-acid gap, best first (how far each exceeds the reference on that amino acid)."""
    g = get_graph()
    prof = g.food_profile(food_id)
    if not prof["limiting"]:
        return []
    rows = g.q(
        "MATCH (:Food {id: $f})-[r:COMPLEMENTS]->(p:Food)-[s:SUPPLIES]->(a:AminoAcid) WHERE a.code = r.amino "
        "RETURN p.id, p.name, a.name, s.ratio ORDER BY s.ratio DESC",
        {"f": food_id},
    )
    return [{"id": i, "name": n, "amino_acid": a, "ratio_vs_reference": round(r, 2)} for i, n, a, r in rows]


@mcp.tool()
def knowledge_graph_stats() -> dict:
    """Node and relationship counts in the Kùzu knowledge graph."""
    return get_graph().stats()


@mcp.tool()
def list_papers() -> list[dict]:
    """The open-access papers behind the literature search, with DOIs and links."""
    return list_all_papers()


@mcp.tool()
def warehouse_analytics(refresh_snapshot: bool = True) -> dict:
    """DuckDB analytics over the Parquet warehouse: cheapest protein, crowd vs list price, reports per week, dish feedback."""
    info = refresh() if refresh_snapshot else None
    return {"snapshot": info, **analytics()}


if __name__ == "__main__":
    mcp.run()
