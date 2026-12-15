"""Update food prices in data/ingredients.csv and stamp the date.

Usage:
    uv run python scripts/update_prices.py prices.csv [--date 2026-12-15] [--source "TCB daily list"]

prices.csv needs the columns: id, price_open, price_tcb (a blank price_tcb keeps the current one).
Rows are matched on the ingredient id; unknown ids are reported and skipped.

scripts/scrape_tcb_prices.py produces this CSV from TCB's daily Dhaka price list
(headless browser + OCR) and can call this script with --apply.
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

    # Edit only the two price cells of matching lines so every other byte of the CSV
    # (quoting, number formats) stays as it was and the git diff shows just the prices.
    lines = ING.read_text(encoding="utf-8").splitlines(keepends=True)
    header = next(csv.reader([lines[0]]))
    i_open, i_tcb = header.index("price_bdt_per_kg_open"), header.index("price_bdt_per_kg_tcb")

    seen = set()
    for n, line in enumerate(lines[1:], start=1):
        fid = line.split(",", 1)[0]
        if fid not in new:
            continue
        head, quote, rest = line.partition('"')  # price columns come before any quoted text
        cells = head.split(",")
        if max(i_open, i_tcb) >= len(cells) - 1:
            print(f"skipped {fid}: unexpected row layout")
            continue
        open_p, tcb_p = new[fid]
        cells[i_open] = f"{open_p:.1f}"
        if tcb_p is not None:
            cells[i_tcb] = f"{tcb_p:.1f}"
        lines[n] = ",".join(cells) + quote + rest
        seen.add(fid)
        print(f"updated {fid}: open {cells[i_open]}, tcb {cells[i_tcb]}")

    for missing in sorted(set(new) - seen):
        print(f"skipped unknown id: {missing}")
    ING.write_text("".join(lines), encoding="utf-8")

    meta = json.loads(META.read_text(encoding="utf-8")) if META.exists() else {}
    meta.update(updated=args.date, source=args.source)
    META.write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(seen)} prices updated; stamped {args.date}")


if __name__ == "__main__":
    main()
