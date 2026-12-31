#!/usr/bin/env python3
"""
Parallel Gemini Omni 1.2 Flash 2x2 Attack Video Grid Generator for Gundam Forge v0.15.0 (52 Units = 13 grids).
Reads art/video-grids/v15-grids-plan.json and invokes the official gemini-omni-flash-api generate_video.py script.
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
PLAN_PATH = Path("art/video-grids/v15-grids-plan.json")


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
        "Static locked 2x2 split-screen grid layout with fixed black center cross dividers that NEVER shift or blend across quadrants. "
        "Each of the 4 independent 2D anime cel-shaded mecha panels animates smoothly from its exact starting frame in dramatic Japanese anime attack motion (zero text, zero UI, zero borders moving): "
        f"Top-Left panel: {items[0]['action']}; "
        f"Top-Right panel: {items[1]['action']}; "
        f"Bottom-Left panel: {items[2]['action']}; "
        f"Bottom-Right panel: {items[3]['action']}. "
        "High-energy anime lighting flashes, beam glows, thruster plumes, sparks, and dynamic camera push strictly inside each quadrant."
    )


def run_grid(grid: dict, force: bool) -> tuple[str, bool, str]:
    out_mp4 = Path(grid["rawMp4"])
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
    parser.add_argument("--only", default=None)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    load_dotenv(Path(".env"))
    if not os.environ.get("GEMINI_API_KEY"):
        print("Missing GEMINI_API_KEY in .env", file=sys.stderr)
        sys.exit(1)

    grids = json.loads(PLAN_PATH.read_text(encoding="utf-8"))
    if args.only:
        grids = [g for g in grids if g["id"] == args.only]
        if not grids:
            print(f"Unknown grid: {args.only}", file=sys.stderr)
            sys.exit(1)

    print(f"Running {len(grids)} grid(s) with {args.workers} worker(s)...", flush=True)
    failures = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(run_grid, g, args.force): g["id"] for g in grids}
        for fut in concurrent.futures.as_completed(futs):
            gid, ok, msg = fut.result()
            print(f"[{gid}] {msg}", flush=True)
            if not ok:
                failures += 1

    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
