"""Analytics warehouse: Parquet snapshots queried with DuckDB.

Each refresh writes date-partitioned Parquet snapshots (a small local lakehouse):
    <warehouse>/foods/snapshot=YYYY-MM-DD/data.parquet          food list, prices, protein
    <warehouse>/price_reports/snapshot=YYYY-MM-DD/data.parquet  crowd price reports
    <warehouse>/feedback/snapshot=YYYY-MM-DD/data.parquet       dish ratings (no free-text comments)
Client records are never exported: they hold health notes.

DuckDB then runs the analytics over the newest snapshot of each table.
Location: $SAMPURNA_WAREHOUSE, default data/warehouse.
"""

from __future__ import annotations

import os
import threading
from datetime import date
from pathlib import Path
from typing import Any

import duckdb
import pandas as pd
from fastapi import APIRouter

from backend.community import connect
from backend.core.data import DATA_DIR

router = APIRouter(prefix="/api", tags=["analytics"])
_lock = threading.Lock()


def warehouse_dir() -> Path:
    return Path(os.environ.get("SAMPURNA_WAREHOUSE", DATA_DIR / "warehouse"))


def _frames() -> dict[str, pd.DataFrame]:
    foods = pd.read_csv(DATA_DIR / "ingredients.csv")[
        ["id", "name", "category", "is_baseline", "protein_g_per_100g", "price_bdt_per_kg_open", "price_bdt_per_kg_tcb", "co2e_kg_per_kg"]
    ]
    with connect() as con:
        reports = pd.read_sql_query("SELECT created, ingredient_id, price, place FROM price_reports", con)
        feedback = pd.read_sql_query("SELECT created, dish, rating, reason, lang FROM feedback", con)
    return {"foods": foods, "price_reports": reports, "feedback": feedback}


def refresh(snapshot: str | None = None) -> dict[str, Any]:
    """Write today's Parquet snapshot of every table; returns row counts and paths."""
    snapshot = snapshot or date.today().isoformat()
    root = warehouse_dir()
    out: dict[str, Any] = {"snapshot": snapshot, "tables": {}}
    with _lock, duckdb.connect() as db:
        for name, df in _frames().items():
            path = root / name / f"snapshot={snapshot}" / "data.parquet"
            path.parent.mkdir(parents=True, exist_ok=True)
            db.register("df", df)
            db.execute(f"COPY (SELECT * FROM df) TO '{path.as_posix()}' (FORMAT PARQUET)")
            db.unregister("df")
            out["tables"][name] = {"rows": len(df), "path": str(path)}
    return out


def _latest(db: duckdb.DuckDBPyConnection, table: str) -> str:
    glob = (warehouse_dir() / table / "*" / "data.parquet").as_posix()
    return (
        f"(SELECT * EXCLUDE (snapshot) FROM read_parquet('{glob}', hive_partitioning = true) "
        f"WHERE snapshot = (SELECT max(snapshot) FROM read_parquet('{glob}', hive_partitioning = true)))"
    )


def analytics() -> dict[str, Any]:
    with _lock, duckdb.connect() as db:
        foods, reports, feedback = (_latest(db, t) for t in ("foods", "price_reports", "feedback"))

        def rows(sql: str) -> list[dict[str, Any]]:
            cur = db.execute(sql)
            cols = [d[0] for d in cur.description]
            return [dict(zip(cols, r)) for r in cur.fetchall()]

        return {
            "cheapest_protein": rows(f"""
                SELECT id, name, round(price_bdt_per_kg_open / (protein_g_per_100g * 10) * 100, 1) AS bdt_per_100g_protein,
                       round(price_bdt_per_kg_tcb / (protein_g_per_100g * 10) * 100, 1) AS tcb_bdt_per_100g_protein
                FROM {foods} WHERE NOT is_baseline AND protein_g_per_100g > 0
                ORDER BY bdt_per_100g_protein LIMIT 8"""),
            "crowd_vs_list": rows(f"""
                SELECT *, round((crowd_median - list_price) / list_price * 100, 1) AS diff_pct FROM (
                    SELECT f.id, f.name, f.price_bdt_per_kg_open AS list_price, median(r.price) AS crowd_median,
                           count(*) AS reports
                    FROM {reports} r JOIN {foods} f ON f.id = r.ingredient_id
                    GROUP BY f.id, f.name, f.price_bdt_per_kg_open)
                ORDER BY abs(diff_pct) DESC"""),
            "reports_by_week": rows(f"""
                SELECT strftime(date_trunc('week', to_timestamp(created)), '%Y-%m-%d') AS week, count(*) AS reports,
                       count(DISTINCT ingredient_id) AS foods
                FROM {reports} GROUP BY ALL ORDER BY week"""),
            "dish_feedback": rows(f"""
                SELECT dish, count_if(rating > 0) AS up, count_if(rating < 0) AS down,
                       mode(reason) FILTER (WHERE rating < 0) AS top_reason
                FROM {feedback} GROUP BY ALL ORDER BY down DESC, up DESC"""),
        }


@router.get("/analytics")
def analytics_endpoint(refresh_snapshot: bool = True) -> dict[str, Any]:
    """Refresh today's Parquet snapshot (cheap) and return DuckDB analytics over it."""
    info = refresh() if refresh_snapshot or not warehouse_dir().exists() else None
    return {"engine": "duckdb + parquet", "snapshot": info, **analytics()}
