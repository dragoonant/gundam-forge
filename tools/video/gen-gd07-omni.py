#!/usr/bin/env python3
"""
Parallel Gemini Omni 1.2 Flash 2x2 Attack Video Grid Generator for GD07 (72 Units = 18 grids).
Reads art/video-grids/gd07-grids-plan.json and invokes the official gemini-omni-flash-api generate_video.py script.
"""
import argparse
import concurrent.futures
import json
import os
import subprocess
import sys
from pathlib import Path

GEN_SCRIPT = Path(
    os.environ.get(
        "OMNI_GEN_SCRIPT",
        str(Path.home() / ".gemini/config/plugins/gemini-api/skills/gemini-omni-flash-api/scripts/video/generate_video.py"),
    )
)
PLAN_PATH = Path("art/video-grids/gd07-grids-plan.json")


def load_dotenv(env_path: Path):
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def build_prompt(grid: dict) -> str:
    items = grid["items"]
    return (
        "Use this 2x2 split-screen image as the exact starting frame. In a single unbroken 2D cel-shaded Japanese mecha anime animation with NO scene cuts, "
        "keep the four quadrants strictly separated by the completely motionless, locked solid-black cross-shaped dividing bars at all times — never move, zoom, "
        "or shift the dividing lines, and never let energy beams, sparks, or explosions cross into neighboring panels. "
        "Inside each independent panel simultaneously, animate that exact Master Grade Super Deformed mobile suit launching an explosive signature attack straight out of its starting pose: "
        f"Top-Left panel: {items[0]['action']}; "
        f"Top-Right panel: {items[1]['action']}; "
        f"Bottom-Left panel: {items[2]['action']}; "
        f"Bottom-Right panel: {items[3]['action']}. "
        "High-energy 2D anime cel shading, luminous beam glows, thruster plumes, sparks, and dynamic motion strictly inside each quadrant. Zero text, zero UI, zero logos, no dialogue."
    )


def run_grid(grid: dict, force: bool) -> tuple[str, bool, str]:
    out_mp4 = Path(grid["rawMp4"])
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    if not force and out_mp4.exists() and out_mp4.stat().st_size > 30_000:
        return (grid["id"], True, f"CACHED ({out_mp4.stat().st_size // 1024} KB)")

    prompt = build_prompt(grid)
    cmd = [
        sys.executable,
        str(GEN_SCRIPT),
        prompt,
        "--first-frame",
        grid["png"],
        "--duration",
        "3",
        "--resolution",
        "720p",
        "--aspect-ratio",
        "16:9",
        "--output",
        str(out_mp4),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, env=os.environ, timeout=420)
    if res.returncode == 0 and out_mp4.exists() and out_mp4.stat().st_size > 10_000:
        return (grid["id"], True, f"OK ({out_mp4.stat().st_size // 1024} KB)")
    err = (res.stderr or res.stdout or "").strip()[-400:]
    return (grid["id"], False, f"FAIL rc={res.returncode}: {err}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", nargs="*", default=None)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    load_dotenv(Path(".env"))
    if not os.environ.get("GEMINI_API_KEY"):
        print("Missing GEMINI_API_KEY in .env", file=sys.stderr)
        sys.exit(1)

    grids = json.loads(PLAN_PATH.read_text(encoding="utf-8"))
    if args.only:
        only_set = set(args.only)
        grids = [g for g in grids if g["id"] in only_set]
        if not grids:
            print(f"Unknown grid(s): {args.only}", file=sys.stderr)
            sys.exit(1)

    print(f"Running {len(grids)} GD07 attack video grid(s) with {args.workers} worker(s)...", flush=True)
    failures = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(run_grid, g, args.force): g["id"] for g in grids}
        done = 0
        for fut in concurrent.futures.as_completed(futs):
            gid, ok, msg = fut.result()
            done += 1
            print(f"[{done}/{len(grids)}] [{gid}] {msg}", flush=True)
            if not ok:
                failures += 1

    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
