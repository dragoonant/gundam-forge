#!/usr/bin/env python3
"""
Gemini Nano Banana 3 Playmat Generator for Gundam Forge (Anime Mecha Cel Collector).
Generates a 16:9 2K full-bleed overhead cel-shaded orbital launch deck playmat
to art/masters/hangar-mat.png.
"""
import base64
import os
import sys
import time
from pathlib import Path
from google import genai

REPO_ROOT = Path(__file__).resolve().parents[2]
ENV_PATH = REPO_ROOT / ".env"
MASTER_PATH = REPO_ROOT / "art" / "masters" / "hangar-mat.png"
MASTER_PATH.parent.mkdir(parents=True, exist_ok=True)


def load_env(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ[k.strip()] = v.strip().strip('"').strip("'")


PROMPT = (
    "Ultra-crisp full-bleed top-down orthographic overhead background surface of an Anime Mecha Cel Collector "
    "orbital space-carrier launch deck tabletop playmat filling 100 percent of the 16:9 frame edge-to-edge. "
    "Sleek dark midnight-gunmetal and deep titanium-slate armored deck plating with clean subtle cel-shaded panel seams, "
    "razor-straight luminous amber-gold and plasma-cyan diagonal launch catapult guide stripes across the horizontal midline, "
    "and a crisp symmetrical geometric angular V-crest tactical alignment motif dead-center. "
    "Subtle warm crimson hangar warning edge glow along the upper enemy half transitioning into cool orbital cobalt-blue "
    "launch bay glow along the lower player half. "
    "Clean, calm, richly darkened outer zones providing high contrast behind tabletop playing cards. "
    "Strictly flat overhead orthographic 2D surface view, bold clean 2D anime mecha aesthetic, completely wordless, "
    "zero letters, zero numbers, zero logos, edge-to-edge full-bleed."
)


def main() -> int:
    load_env(ENV_PATH)
    if not os.environ.get("GEMINI_API_KEY"):
        print("ERROR: GEMINI_API_KEY not found", file=sys.stderr)
        return 1

    if MASTER_PATH.exists() and MASTER_PATH.stat().st_size > 200_000 and "--force" not in sys.argv:
        print(f"Playmat already cached at {MASTER_PATH}")
        return 0

    client = genai.Client(http_options={"api_version": "v1beta", "timeout": 300_000})
    t0 = time.time()
    interaction = client.interactions.create(
        model="gemini-nano-banana-3",
        input=PROMPT,
        response_modalities=["image"],
        generation_config={"thinking_level": "medium"},
        response_format={
            "type": "image",
            "aspect_ratio": "16:9",
            "image_size": "2K",
            "mime_type": "image/png",
        },
    )
    img = interaction.output_image
    if not img or not img.data:
        raise RuntimeError("No image returned for playmat")
    raw = base64.b64decode(img.data)
    MASTER_PATH.write_bytes(raw)
    print(f"OK playmat generated in {time.time() - t0:.1f}s ({len(raw)} bytes) -> {MASTER_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
