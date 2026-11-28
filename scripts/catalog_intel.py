#!/usr/bin/env python3
"""Backstage catalog intelligence for Series 01.

Reads the published plate records plus the live edition ladder and writes two
artifacts under intel/:

  intel/catalog.csv  one row per photograph, every commercially relevant field
  intel/CATALOG.md   the readable summary: coverage, price bands, size reality

Everything here is derived from files in this repo. Nothing is guessed, and no
number is invented to hit a target. Re-run after `npm run ingest`.

Usage:  python scripts/catalog_intel.py
"""
from __future__ import annotations

import csv
import json
import pathlib
import re
from collections import Counter

ROOT = pathlib.Path(__file__).resolve().parent.parent
PLATES = ROOT / "content" / "plates.json"
CONFIG = ROOT / "site.config.ts"
OUT = ROOT / "intel"

# ppi floors used to judge what a master can carry without upscaling
PPI_WALL = 200   # acceptable for pigment prints viewed at arm's length or more
PPI_CLOSE = 300  # required for a print meant to be read up close


def parse_tiers() -> list[dict]:
    """Pull the edition ladder out of site.config.ts without executing TS."""
    src = CONFIG.read_text(encoding="utf-8")
    block = src.split("tiers: [", 1)[1].split("\n  ],", 1)[0]
    tiers = []
    for chunk in block.split("{")[1:]:
        def grab(key: str, cast=str):
            m = re.search(rf'{key}:\s*"?([^",\n]+)"?', chunk)
            return cast(m.group(1).strip()) if m else None
        tiers.append({
            "id": grab("id"),
            "label": grab("label"),
            "longEdge": grab("longEdge", int),
            "editionSize": grab("editionSize", int),
            "price": grab("price", int),
        })
    for t in tiers:
        for k in ("id", "label"):
            if t.get(k):
                t[k] = re.sub(r"^[\"\']+|[\"\']+$", "", str(t[k])).strip()
    return [t for t in tiers if t["id"] and t["longEdge"]]


def main() -> None:
    data = json.loads(PLATES.read_text(encoding="utf-8"))
    plates = data["plates"]
    tiers = parse_tiers()
    tiers.sort(key=lambda t: t["longEdge"])
    OUT.mkdir(exist_ok=True)

    rows = []
    for p in sorted(plates, key=lambda x: x["plateNumber"]):
        w = p.get("masterWidth") or 0
        cap_wall = w // PPI_WALL
        cap_close = w // PPI_CLOSE
        offered = [t for t in tiers if t["longEdge"] <= cap_wall]
        overrides = p.get("tierOverrides") or {}
        prices = []
        for t in offered:
            ov = overrides.get(t["id"]) or {}
            prices.append(ov.get("price", t["price"]))
        exif = p.get("exif") or {}
        rows.append({
            "plate": p["plateLabel"],
            "title": p["title"],
            "slug": p["slug"],
            "chapter": p["chapter"],
            "year": p.get("year") or "",
            "location": p.get("location") or "",
            "camera": exif.get("camera") or "",
            "lens": exif.get("lens") or "",
            "focal_length": exif.get("focalLength") or "",
            "aperture": exif.get("aperture") or "",
            "shutter": exif.get("shutter") or "",
            "iso": exif.get("iso") or "",
            "aspect": p.get("aspect"),
            "master_px": f"{p.get('masterWidth')}x{p.get('masterHeight')}",
            "cap_in_200ppi": cap_wall,
            "cap_in_300ppi": cap_close,
            "sizes_offered": " | ".join(t["label"] for t in offered),
            "price_low": min(prices) if prices else "",
            "price_high": max(prices) if prices else "",
            "largest_edition": max((t["editionSize"] for t in offered), default=""),
            "hero": p.get("hero"),
            "caption_chars": len((p.get("caption") or "").strip()),
            "description_chars": len((p.get("description") or "").strip()),
            "checkout_ready": bool(
                any((overrides.get(t["id"]) or {}).get("checkoutUrl") for t in offered)
            ),
        })

    csv_path = OUT / "catalog.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    # ---------------------------------------------------------------- summary
    chapters = Counter(r["chapter"] for r in rows)
    years = Counter(r["year"] for r in rows if r["year"])
    cameras = Counter(r["camera"] for r in rows if r["camera"])
    no_caption = [r["plate"] for r in rows if r["caption_chars"] == 0]
    thin_desc = [r["plate"] for r in rows if r["description_chars"] < 120]
    generic_loc = sum(1 for r in rows if r["location"].strip().lower() in {"new york, ny", "new york", ""})
    big = [r for r in rows if r["cap_in_200ppi"] >= 20]
    mid = [r for r in rows if 12 <= r["cap_in_200ppi"] < 20]
    small = [r for r in rows if r["cap_in_200ppi"] < 12]
    lo = min((r["price_low"] for r in rows if r["price_low"]), default=0)
    hi = max((r["price_high"] for r in rows if r["price_high"]), default=0)

    md = [
        "# Series 01 — Catalog Intelligence",
        "",
        f"Photographs: **{len(rows)}** · ladder: " + " / ".join(
            f"{t['label']} (ed. {t['editionSize']}, ${t['price']})" for t in tiers),
        "",
        "## Chapter split",
        *(f"- {k}: {v}" for k, v in chapters.most_common()),
        "",
        "## Capture years",
        *(f"- {k}: {v}" for k, v in sorted(years.items())),
        "",
        "## Bodies used",
        *(f"- {k}: {v}" for k, v in cameras.most_common()),
        "",
        "## Size reality (no upscaling, 200 ppi wall / 300 ppi close)",
        f"- 20 in or larger possible: {len(big)} plate(s) — " + ", ".join(f"{r['plate']} ({r['cap_in_200ppi']} in)" for r in big),
        f"- 12 to 19 in possible: {len(mid)} plate(s)",
        f"- under 12 in ceiling: {len(small)} plate(s) — " + ", ".join(
            f"{r['plate']} ({r['cap_in_200ppi']} in)" for r in small),
        "",
        f"Effective price band on this catalog: **${lo} to ${hi}**.",
        "",
        "## Coverage gaps",
        f"- Plates with no caption: {len(no_caption)}" + (f" — {', '.join(no_caption)}" if no_caption else ""),
        f"- Descriptions under 120 characters: {len(thin_desc)}" + (f" — {', '.join(thin_desc)}" if thin_desc else ""),
        f"- Generic location string: {generic_loc} of {len(rows)}",
        f"- Plates with a live checkout URL: {sum(1 for r in rows if r['checkout_ready'])} of {len(rows)}",
        "",
        "## Governance",
        "Nothing in this repo authorizes spending, outreach, publication, or a public",
        "account on the artist's behalf. Those actions require explicit artist",
        "authorization recorded as a receipt. This file is read-only analysis.",
        "",
        f"_Generated from {PLATES.relative_to(ROOT)} · rerun `python scripts/catalog_intel.py`_",
    ]
    (OUT / "CATALOG.md").write_text("\n".join(md) + "\n", encoding="utf-8")

    print(f"wrote {csv_path.relative_to(ROOT)} ({len(rows)} rows)")
    print(f"wrote intel/CATALOG.md")
    print(f"tiers: {[t['label'] for t in tiers]}")
    print(f"ceilings: >=20in:{len(big)}  12-19in:{len(mid)}  <12in:{len(small)}")
    print(f"price band: ${lo}-${hi}")


if __name__ == "__main__":
    main()
