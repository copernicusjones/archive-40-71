"""Merge Gemini wall text into the catalog, and make it survive re-ingest.

The last caption batch was lost because copy lived only inside plates.json and
`npm run ingest` rewrote entries. Source of truth from now on:

    content/plate-copy.json   keyed by source stem, hand-editable, ingest-read

Validation is strict on purpose: a caption that invents a fact is worse than no
caption at all, so anything failing a check is reported and left out.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PLATES = ROOT / "content/plates.json"
COPY = ROOT / "content" / "plate-copy.json"

BANNED = re.compile(
    r"\b(stunning|breathtaking|evocative|poignant|striking|iconic|masterpiece)\b", re.I
)
GEAR = re.compile(
    r"\b(camera|lens|canon|nikon|sony|fujifilm|rebel|eos|dslr|mm\b|f/\d|iso\s?\d|shutter|aperture|film stock|photographer)\b",
    re.I,
)
BAD_PUNCT = re.compile(r"[!;]")


def extract_json(answer: str) -> dict:
    """Pull the first JSON object out of a possibly-chatty model reply."""
    text = answer.strip()
    text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.M).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("no JSON object in reply")
    return json.loads(text[start : end + 1])


def main() -> int:
    data = json.loads(PLATES.read_text(encoding="utf-8"))
    plates = data["plates"]
    by_slug = {p["slug"]: p for p in plates}
    by_stem = {p["sourceStem"]: p for p in plates}

    collected: dict[str, dict] = {}
    sources = sorted(ROOT.glob("cache/captions-*.json"))
    if not sources:
        sys.exit("no cache/captions-*.json found")

    for path in sources:
        raw = json.loads(path.read_text(encoding="utf-8"))
        answer = raw.get("answer") or raw.get("response") or ""
        if not answer:
            print(f"{path.name}: EMPTY REPLY")
            continue
        try:
            payload = extract_json(answer)
        except Exception as exc:  # noqa: BLE001
            print(f"{path.name}: unparseable ({exc})")
            print("  first 300 chars:", answer[:300].replace("\n", " "))
            continue
        for key, value in payload.items():
            slug = key.strip()
            caption = (value.get("caption") if isinstance(value, dict) else str(value)) or ""
            collected[slug] = {"caption": " ".join(caption.split()), "source": path.name}
        print(f"{path.name}: {len(payload)} entries")

    accepted, rejected, unknown = {}, [], []
    for slug, item in collected.items():
        plate = by_slug.get(slug)
        if not plate:
            unknown.append(slug)
            continue
        caption = item["caption"]
        words = len(caption.split())
        problems = []
        if words < 20:
            problems.append(f"too short ({words} words)")
        if words > 60:
            problems.append(f"too long ({words} words)")
        if BANNED.search(caption):
            problems.append(f"banned adjective {BANNED.search(caption).group(0)!r}")
        if GEAR.search(caption):
            problems.append(f"gear reference {GEAR.search(caption).group(0)!r}")
        if BAD_PUNCT.search(caption):
            problems.append("exclamation or semicolon")
        if "—" in caption:
            problems.append("em dash")
        low = caption.lower()
        wants_mono = plate["chapter"] == "Monochrome"
        says_colour = bool(re.search(r"\bcolou?r", low)) and not re.search(
            r"\b(colou?rless|no colou?r|without colou?r|black and white)\b", low
        )
        if wants_mono and says_colour:
            problems.append("calls a monochrome frame colour")
        if not wants_mono and re.search(r"\bblack and white\b|\bmonochrome\b", low):
            problems.append("calls a colour frame monochrome")
        if problems:
            rejected.append((slug, problems, item["source"]))
            continue
        accepted[slug] = caption

    print(f"\naccepted {len(accepted)} / {len(collected)}")
    for slug, problems, source in rejected:
        print(f"  REJECT {slug} ({source}): {', '.join(problems)}")
    if unknown:
        print("  unknown keys:", ", ".join(unknown))

    if not accepted:
        sys.exit("nothing accepted, refusing to write")

    # durable copy file
    copy = json.loads(COPY.read_text(encoding="utf-8")) if COPY.exists() else {}
    for slug, caption in accepted.items():
        stem = by_slug[slug]["sourceStem"]
        copy[stem] = {"caption": caption}
    COPY.write_text(json.dumps(copy, indent=2, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")

    # live catalog
    changed = 0
    for slug, caption in accepted.items():
        plate = by_slug[slug]
        if plate.get("caption") != caption:
            plate["caption"] = caption
            changed += 1
    PLATES.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    missing = [p["plateLabel"] for p in plates if not p.get("caption")]
    print(f"plates.json: {changed} captions written, {len(plates) - len(missing)}/{len(plates)} covered")
    if missing:
        print("still missing:", ", ".join(missing))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
