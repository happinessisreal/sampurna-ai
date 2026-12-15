"""Scrape TCB's daily Dhaka retail price list and turn it into a price CSV.

Pipeline (each step keeps its raw output for review, in --out):
1. Headless Chromium renders https://tcb.gov.bd/pages/daily-rmps (the page is
   built by JavaScript, and the site sends an incomplete TLS chain that browsers
   complete themselves; certificates are still verified).
2. The newest daily-price PDF link and its date are read from the table.
3. The PDF is downloaded (verified TLS) and rendered to images with pdftoppm.
4. The scanned pages are OCR'd with Tesseract's Bangla model (tessdata_best,
   page segmentation mode 4: one table row per line).
5. Rows for our foods are matched by Bangla keywords; the first two prices on a
   row (today's low and high) are averaged.
6. Each price is sanity-checked against the current list (0.5x to 2x); a failed
   check is reported, not written.

Output: <out>/tcb_prices.csv (id, price_open = market price, price_tcb = the
unchanged subsidised price) ready for
scripts/update_prices.py, plus <out>/tcb_report.json with the OCR lines used.

Usage:
    uv run python scripts/scrape_tcb_prices.py [--out data/scrape] [--tessdata DIR] [--apply]

Needs: chromium, pdftoppm (poppler), tesseract with ben.traineddata
(set --tessdata or TESSDATA_PREFIX to the folder holding it).
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ING = ROOT / "data" / "ingredients.csv"
LIST_URL = "https://tcb.gov.bd/pages/daily-rmps"
BN = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")

# our ingredient id -> keyword groups; a row must contain every word of one group
TARGETS: dict[str, list[list[str]]] = {
    "red_lentil": [["মশুর", "বড়"], ["মসুর", "বড়"], ["মশুর", "মোটা"], ["মসুর", "মোটা"], ["মশুর"], ["মসুর"]],
    "chickpea": [["ছোলা"]],
    "mung_bean": [["মুগ"]],
    "black_gram": [["মাষ"], ["মাস কলাই"]],
    "white_rice": [["চাল", "আটাশ"], ["চাল", "মাঝার"], ["চাল", "মোটা"]],
    # wheat_atta is whole-wheat (red) atta; TCB lists only white atta, so it is not matched.
}


def browser() -> str:
    for name in ("chromium", "chromium-browser", "google-chrome", "chrome"):
        if path := shutil.which(name):
            return path
    sys.exit("No Chromium/Chrome found for rendering the TCB page.")


def render(url: str) -> str:
    out = subprocess.run(
        [browser(), "--headless=new", "--disable-gpu", "--virtual-time-budget=25000", "--dump-dom", url],
        capture_output=True, text=True, timeout=120,
    )
    return out.stdout


def latest_pdf(html: str) -> tuple[str, str]:
    """Return (date ISO, pdf url) of the newest daily retail price list."""
    rows = re.findall(r"<tr.*?</tr>", html, re.S)
    best: tuple[str, str] | None = None
    for r in rows:
        pdf = re.search(r'href="([^"]+\.pdf)"', r)
        day = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4})", r)
        if not (pdf and day):
            continue
        iso = datetime(int(day[3]), int(day[1]), int(day[2])).date().isoformat()
        if best is None or iso > best[0]:
            best = (iso, pdf[1])
    if not best:
        sys.exit("No price PDF found on the TCB page; the layout may have changed.")
    return best


def ocr_pdf(pdf: Path, work: Path, tessdata: str | None) -> list[str]:
    subprocess.run(["pdftoppm", "-r", "300", "-png", str(pdf), str(work / "page")], check=True)
    env = {**os.environ, **({"TESSDATA_PREFIX": tessdata} if tessdata else {})}
    lines: list[str] = []
    for img in sorted(work.glob("page-*.png")):
        txt = subprocess.run(
            ["tesseract", str(img), "-", "-l", "ben", "--psm", "4"],
            capture_output=True, text=True, env=env, check=True,
        ).stdout
        lines += [ln.strip() for ln in txt.splitlines() if ln.strip()]
    return lines


def prices_on(line: str) -> list[int]:
    """Numbers on a row after the unit column, Bangla digits converted."""
    tail = re.split(r"প্রতি\s*\S*|\d\s*কেজি|লিটার", line, maxsplit=1)[-1]
    return [int(n) for n in re.findall(r"\d{2,5}", tail.translate(BN)) if 10 <= int(n) <= 5000]


def match(lines: list[str], current: dict[str, float]) -> tuple[dict[str, float], dict]:
    found: dict[str, float] = {}
    report: dict[str, dict] = {}
    for fid, groups in TARGETS.items():
        for group in groups:
            hits = [ln for ln in lines if all(w in ln for w in group)]
            if not hits:
                continue
            # a name can wrap onto its own line; use the first row that carries prices
            hit = next((ln for ln in hits if len(prices_on(ln)) >= 2), hits[0])
            nums = prices_on(hit)
            entry: dict = {"line": hit, "keywords": group, "numbers": nums[:6], "current": current.get(fid)}
            if len(nums) >= 2 and nums[0] <= nums[1]:
                price = (nums[0] + nums[1]) / 2
                cur = current.get(fid)
                ok = cur is None or 0.5 * cur <= price <= 2 * cur
                entry.update(price=price, accepted=ok)
                if ok:
                    found[fid] = price
            else:
                entry.update(accepted=False, reason="no low/high pair read")
            report[fid] = entry
            break
        else:
            report[fid] = {"accepted": False, "reason": "row not found by OCR"}
    return found, report


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "data" / "scrape"))
    ap.add_argument("--tessdata", default=os.environ.get("TESSDATA_PREFIX"))
    ap.add_argument("--apply", action="store_true", help="write accepted prices into data/ingredients.csv")
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    day, url = latest_pdf(render(LIST_URL))
    print(f"latest TCB list: {day}\n  {url}")
    with open(ING, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    current = {r["id"]: float(r["price_bdt_per_kg_open"]) for r in rows}
    subsidised = {r["id"]: r["price_bdt_per_kg_tcb"] for r in rows}  # TCB truck-sale prices stay as they are

    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        pdf = work / "list.pdf"
        with urllib.request.urlopen(url, timeout=120) as r:  # normal TLS verification
            pdf.write_bytes(r.read())
        lines = ocr_pdf(pdf, work, args.tessdata)

    (out / "tcb_ocr.txt").write_text("\n".join(lines), encoding="utf-8")
    found, report = match(lines, current)
    with open(out / "tcb_prices.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["id", "price_open", "price_tcb"])
        for fid, p in found.items():
            w.writerow([fid, f"{p:g}", subsidised.get(fid, "")])
    (out / "tcb_report.json").write_text(
        json.dumps({"date": day, "source": url, "foods": report, "ocr_lines": len(lines)}, ensure_ascii=False, indent=1),
        encoding="utf-8",
    )
    for fid, e in report.items():
        mark = "ok " if e.get("accepted") else "-- "
        print(f"{mark}{fid}: {e.get('price', '')} {e.get('reason', '')} (now {current.get(fid)})")
    print(f"wrote {out / 'tcb_prices.csv'} ({len(found)} foods); review {out / 'tcb_report.json'}")

    if args.apply and found:
        subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "update_prices.py"), str(out / "tcb_prices.csv"),
             "--date", day, "--source", f"TCB daily Dhaka retail list {day} (OCR scrape, reviewed)"],
            check=True,
        )


if __name__ == "__main__":
    main()
