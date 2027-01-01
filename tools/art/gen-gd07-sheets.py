#!/usr/bin/env python3
"""
Batch 4K 3x3 Card Sheet Generator for GD07: Blazing Fist (13 sheets = 107 cards) using Gemini Nano Banana 3.
Follows PLAN.md D6:
  - UNIT sheets: Master Grade Super Deformed (MGSD) cel-shaded 2D anime mecha
  - PILOT sheets: Matching 2-head-tall chibi 2D cel-shaded anime pilots
  - SUPPORT sheets: Dramatic 2D cel-shaded Japanese mecha anime scenes & warships
"""
import argparse
import base64
import concurrent.futures
import json
import os
import sys
import time
from pathlib import Path
from google import genai

REPO_ROOT = Path(__file__).resolve().parents[2]
ENV_PATH = REPO_ROOT / ".env"
PLAN_PATH = REPO_ROOT / "art" / "audition" / "gd07" / "sheets-plan.json"


def load_env(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def build_sheet_prompt(sheet: dict) -> str:
    cards = sheet["cards"]
    cat = sheet["category"]

    if cat == "UNIT":
        style_note = (
            "Unified art style across all 9 panels: high-detail 2D Japanese anime mecha collector illustration "
            "with Master Grade Super Deformed (MGSD) proportions — heroic large finely-sculpted mechanical armored head "
            "with crisp V-crest and glowing optic visor, intricate layered Master Grade armor panel lines, vents, "
            "exposed mechanical inner-frame pistons, broad heroic armored shoulders, compact sturdy articulated limbs, "
            "and dynamic oversized beam weapons. Razor-clean tapered cel ink lineart, rich multi-step glossy cel shading, "
            "vivid rim highlights, dramatic lighting, pure 2D anime key-visual aesthetic, completely wordless and untitled."
        )
        item_prefix = "MGSD Master Grade Super Deformed mecha mobile suit: "
    elif cat == "PILOT":
        style_note = (
            "Unified art style across all 9 panels: vibrant glossy 2D Japanese anime chibi character illustration "
            "matching super-deformed mecha card art — strict 2-head-tall cute heroic chibi proportions (large expressive anime head "
            "about half of total body height, compact torso and energetic arms/hands), big luminous anime eyes, "
            "crisp tapered black cel ink lineart, rich multi-step cel shading, dramatic cockpit and hangar rim lighting, "
            "dynamic energetic poses, pure 2D Japanese anime collector card aesthetic, completely wordless and untitled."
        )
        item_prefix = "2-head-tall chibi 2D anime pilot character: "
    else:
        style_note = (
            "Unified art style across all 9 panels: dramatic theatrical 2D Japanese mecha anime collector key-visual illustration, "
            "razor-clean tapered ink lineart, rich multi-step cel shading, luminous plasma beam glows, crisp mechanical detail, "
            "sweeping space-colony, battlefield, and orbital warship cinematography, completely wordless and untitled."
        )
        item_prefix = "2D Japanese mecha anime scene: "

    lines = [
        "An exact, rigid, edge-to-edge 3 columns by 3 rows (3x3) grid sheet containing 9 completely separate, "
        "independent 4:3 rectangular 2D Japanese anime collector illustrations, separated strictly by razor-thin "
        "uniform solid black (#000000) straight grid divider lines (4 pixels wide) with zero outer margin, zero padding, "
        "zero borders, zero rounded corners, zero text, zero letters, zero numbers, wordless and untitled. Every single "
        "one of the 9 panels is an exact equal one-third width by one-third height rectangle filled edge-to-edge with its "
        "own completely distinct scene, lighting, color palette, and background.",
        "",
        style_note,
        "",
        "Exact 9 panels (left-to-right, top-to-bottom):",
    ]

    for idx in range(9):
        row = idx // 3 + 1
        col = idx % 3 + 1
        if idx < len(cards):
            c = cards[idx]
            lines.append(f"Row {row} Column {col}: {item_prefix}{c['subject']}.")
        else:
            lines.append(f"Row {row} Column {col}: Solid uniform flat pitch-black (#000000) empty panel.")

    return "\n".join(lines)


def generate_sheet(sheet: dict, force: bool = False) -> dict:
    out_path = REPO_ROOT / sheet["file"]
    if out_path.exists() and out_path.stat().st_size > 200_000 and not force:
        return {"id": sheet["id"], "status": "cached", "path": str(out_path)}

    prompt = build_sheet_prompt(sheet)
    client = genai.Client(http_options={"api_version": "v1beta", "timeout": 300_000})

    last_err = None
    for attempt in range(1, 5):
        t0 = time.time()
        try:
            interaction = client.interactions.create(
                model="gemini-nano-banana-3",
                input=prompt,
                response_modalities=["image"],
                generation_config={"thinking_level": "medium"},
                response_format={
                    "type": "image",
                    "aspect_ratio": "4:3",
                    "image_size": "4K",
                    "mime_type": "image/png",
                },
            )
            img = interaction.output_image
            if not img or not img.data:
                raise RuntimeError(f"No image returned (status={getattr(interaction, 'status', '?')})")
            raw = base64.b64decode(img.data)
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_bytes(raw)
            elapsed = time.time() - t0
            return {
                "id": sheet["id"],
                "status": "generated",
                "elapsed": round(elapsed, 1),
                "bytes": len(raw),
                "path": str(out_path),
            }
        except Exception as e:
            last_err = f"{type(e).__name__}: {e}"
            wait_s = min(30, 5 * attempt)
            print(f"[{sheet['id']}] attempt {attempt} error: {last_err} — retrying in {wait_s}s", flush=True)
            time.sleep(wait_s)

    raise RuntimeError(f"[{sheet['id']}] failed after retries: {last_err}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", nargs="*", default=None)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    load_env(ENV_PATH)
    if not os.environ.get("GEMINI_API_KEY"):
        print("ERROR: GEMINI_API_KEY not found in .env or environment", file=sys.stderr)
        return 1

    plan = json.loads(PLAN_PATH.read_text(encoding="utf-8"))
    sheets = plan["sheets"]
    if args.only:
        only_set = set(args.only)
        sheets = [s for s in sheets if s["id"] in only_set]

    todo = [s for s in sheets if args.force or not (REPO_ROOT / s["file"]).exists()]
    print(f"Sheets selected: {len(sheets)}, to generate: {len(todo)} (workers={args.workers})", flush=True)
    if not todo:
        print("All selected sheets already cached!")
        return 0

    t_start = time.time()
    failed = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        fut_map = {pool.submit(generate_sheet, s, args.force): s for s in todo}
        done_count = 0
        for fut in concurrent.futures.as_completed(fut_map):
            s = fut_map[fut]
            done_count += 1
            try:
                res = fut.result()
                print(
                    f"[{done_count}/{len(todo)}] {res['id']}: {res['status']} "
                    f"({res.get('bytes', 0) // 1024} KB, {res.get('elapsed', 0)}s)",
                    flush=True,
                )
            except Exception as e:
                print(f"[{done_count}/{len(todo)}] {s['id']}: FAILED — {e}", flush=True)
                failed.append(s["id"])

    print(f"Finished in {round(time.time() - t_start, 1)}s. Failed: {failed or 'NONE'}", flush=True)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
