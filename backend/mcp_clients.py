"""MCP server for a nutritionist's client records (sampurna-clients-mcp).

Run: uv run python -m backend.mcp_clients
Client records hold health notes: run this server only on the nutritionist's own
machine, over stdio. It reads and writes the same SQLite database as the web app. Set
SAMPURNA_WORKSPACE_KEY to the key from the web app to work on that client list; without it,
records are kept in a separate local list that the web app does not show.
"""

from __future__ import annotations

import os
from typing import Any, Literal

try:
    from mcp.server.mcpserver import MCPServer
except ImportError:  # pragma: no cover — fallback for mcp<2
    from mcp.server.fastmcp import FastMCP as MCPServer

from fastapi import Response

from backend import community
from backend.community import ClientIn
from backend.mcp_nutrition import PLAN_SHARE, person_need

mcp = MCPServer("sampurna-clients-mcp")
Condition = Literal["none", "anaemia", "diabetes", "kidney", "pregnancy_t1", "pregnancy_t2", "pregnancy_t3"]


def _owner() -> str:
    key = os.environ.get("SAMPURNA_WORKSPACE_KEY", "").strip()
    return community.workspace(key) if key else ""


def _all() -> list[dict[str, Any]]:
    return community.list_clients(_owner(), Response())


def _find(client_id: str) -> dict[str, Any]:
    for c in _all():
        if c["id"] == client_id:
            return c
    raise ValueError(f"No client with id {client_id}")


@mcp.tool()
def list_clients() -> list[dict]:
    """All clients: id, name, condition and when they were last updated (no notes)."""
    return [{k: c[k] for k in ("id", "name", "condition", "updated")} for c in _all()]


@mcp.tool()
def get_client(client_id: str) -> dict:
    """One client's full record: notes, condition and saved meal plan."""
    return _find(client_id)


@mcp.tool()
def create_client(name: str, condition: Condition = "none", notes: str = "") -> dict:
    """Add a client. Writes to the app database."""
    return community.create_client(ClientIn(name=name, condition=condition, notes=notes), _owner())


@mcp.tool()
def update_client_notes(client_id: str, notes: str, condition: Condition | None = None) -> dict:
    """Replace a client's notes (and optionally their condition). Writes to the app database."""
    c = _find(client_id)
    body = ClientIn(name=c["name"], notes=notes, condition=condition or c["condition"], plan=c["plan"])
    return community.update_client(client_id, body, _owner())


@mcp.tool()
def client_protein_need(client_id: str) -> dict:
    """Daily protein need for everyone in the client's saved plan; the condition applies to the client (first person)."""
    c = _find(client_id)
    members = c["plan"].get("members") or [{"kind": "adult"}]
    people = []
    for i, m in enumerate(members):
        cond = c["condition"] if i == 0 else "none"
        need = person_need(m.get("kind", "adult"), m.get("kg"), cond)
        people.append({"name": m.get("name") or f"Person {i + 1}", "kind": m.get("kind", "adult"), "kg": m.get("kg"),
                       "condition": cond, "protein_g_per_day": need})
    total = sum(p["protein_g_per_day"] for p in people)
    return {"client": c["name"], "people": people, "total_g_per_day": total,
            "planned_meals_cover_g": round(total * PLAN_SHARE), "note": "Approximate reference values, not medical advice."}


if __name__ == "__main__":
    mcp.run()
