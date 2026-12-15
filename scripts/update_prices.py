"""Update food prices in data/ingredients.csv and stamp the date.

Usage:
    uv run python scripts/update_prices.py prices.csv [--date 2026-12-15] [--source "TCB daily list"]

prices.csv needs the columns: id, price_open, price_tcb (price_tcb may be blank = same as open).
Rows are matched on the ingredient id; unknown ids are reported and skipped.

To automate: write a small fetcher that turns TCB's daily Dhaka market price list
(https://tcb.gov.bd, "Daily Market Price") into this CSV, then run this script monthly
(e.g. from cron). The fetcher is not included because the TCB page format changes and
needs checking by a person each time.
"""

from __future__ import annotations

import argparse
import csv
import json
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ING = ROOT / "data" / "ingredients.csv"
META = ROOT / "data" / "prices_meta.json"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("prices")
    ap.add_argument("--date", default=date.today().isoformat())
    ap.add_argument("--source", default="Manual price update")
    args = ap.parse_args()

    new: dict[str, tuple[float, float | None]] = {}
    with open(args.prices, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            tcb = row.get("price_tcb", "").strip()
            new[row["id"].strip()] = (float(row["price_open"]), float(tcb) if tcb else None)

    with open(ING, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        fields = reader.fieldnames or []
        rows = list(reader)

    seen = set()
    for row in rows:
        if row["id"] in new:
            open_p, tcb_p = new[row["id"]]
            row["price_bdt_per_kg_open"] = f"{open_p:g}"
            row["price_bdt_per_kg_tcb"] = f"{(tcb_p if tcb_p is not None else open_p):g}"
            seen.add(row["id"])
            print(f"updated {row['id']}: open {open_p:g}, tcb {row['price_bdt_per_kg_tcb']}")

    for missing in sorted(set(new) - seen):
        print(f"skipped unknown id: {missing}")

    with open(ING, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)

    META.write_text(json.dumps({"updated": args.date, "source": args.source}, indent=2) + "\n", encoding="utf-8")
    print(f"{len(seen)} prices updated; stamped {args.date}")


if __name__ == "__main__":
    main()
