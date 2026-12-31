#!/usr/bin/env python3
"""
Zero-cost Local Anime Kinetic Attack Cut-In Generator for Gundam Forge v0.16.0 (52 Units).
Renders 640x360 24fps 3.0s silent H.264 (+faststart, CRF 27) anime attack cut-ins directly
from each Unit's high-resolution master art (art/masters/<slug>.png) with:
  - Dynamic anime camera zoom-push + dramatic impact recoil shake at t=1.15s
  - Color-keyed radiating anime speed lines matching each card's faction color
  - Diagonal plasma slash / beam burst flare & brightness punch at impact peak
  - Drifting glowing energy sparks across the foreground
Zero external API spend; cleanly replaceable with AI-generated MP4s anytime via ?v= hashes.
"""
import concurrent.futures
import hashlib
import json
import math
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

PLAN_PATH = Path("art/video-grids/v15-grids-plan.json")
MASTERS_DIR = Path("art/masters")
OUT_DIR = Path("public/video/attacks")
OUT_DIR.mkdir(parents=True, exist_ok=True)

W, H = 640, 360
FPS = 24
FRAMES = 72  # 3.0s @ 24fps

COLOR_THEMES = {
    "blue":   ((56, 189, 248), (224, 242, 254), (14, 165, 233)),
    "red":    ((251, 113, 133), (254, 240, 138), (239, 68, 68)),
    "purple": ((192, 132, 252), (250, 204, 21), (147, 51, 234)),
    "white":  ((250, 204, 21), (224, 242, 254), (56, 189, 248)),
    "green":  ((74, 222, 128), (254, 249, 195), (16, 185, 129)),
}


def color_from_slug(slug: str):
    for key, val in COLOR_THEMES.items():
        if f"-{key}-unit" in slug:
            return val
    return COLOR_THEMES["blue"]


def is_melee_action(action: str) -> bool:
    a = action.lower()
    return any(w in a for w in ("saber", "slash", "blade", "sword", "mace", "claw", "lance", "katana", "shotel", "uppercut", "trident", "tomahawk"))


def build_speedlines_layer(accent_rgb: tuple[int, int, int], seed: int) -> np.ndarray:
    """Pre-render crisp radial anime speed-line streaks on an RGBA layer."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cx, cy = W * 0.5, H * 0.48
    rng = np.random.default_rng(seed)
    for _ in range(44):
        ang = rng.uniform(0, 2 * math.pi)
        r0 = rng.uniform(135, 215)
        r1 = rng.uniform(360, 440)
        x0, y0 = cx + math.cos(ang) * r0, cy + math.sin(ang) * r0
        x1, y1 = cx + math.cos(ang) * r1, cy + math.sin(ang) * r1
        width = int(rng.choice([1, 2, 2, 3]))
        alpha = int(rng.uniform(75, 170))
        draw.line([(x0, y0), (x1, y1)], fill=(*accent_rgb, alpha), width=width)
    return np.asarray(img, dtype=np.float32)


def render_unit_video(item: dict) -> tuple[str, str, int]:
    slug = item["slug"]
    card_id = item["cardId"]
    action = item["action"]
    master_path = MASTERS_DIR / f"{slug}.png"
    out_path = OUT_DIR / f"{slug}.mp4"

    # Load and prepare oversized 16:9 canvas (900x506) for buttery smooth zoom + recoil pan
    base = Image.open(master_path).convert("RGB")
    bw, bh = base.size
    target_ar = W / H
    src_ar = bw / bh
    if src_ar < target_ar:
        crop_h = int(bw / target_ar)
        top = max(0, int((bh - crop_h) * 0.24))  # Bias slightly upward so Mobile Suit heads stay framed!
        base = base.crop((0, top, bw, min(bh, top + crop_h)))
    else:
        crop_w = int(bh * target_ar)
        left = (bw - crop_w) // 2
        base = base.crop((left, 0, left + crop_w, bh))

    hi_w, hi_h = 896, 504
    base_hi = base.resize((hi_w, hi_h), Image.Resampling.LANCZOS)

    c_main, c_core, c_glow = color_from_slug(slug)
    melee = is_melee_action(action)
    seed = int(hashlib.sha1(slug.encode()).hexdigest()[:8], 16)
    rng = np.random.default_rng(seed)

    speed_a = build_speedlines_layer(c_main, seed)
    speed_b = build_speedlines_layer(c_core, seed + 77)

    # Pre-generate 24 glowing foreground sparks
    sparks = [
        (
            rng.uniform(0.08 * W, 0.92 * W),
            rng.uniform(0.15 * H, 0.92 * H),
            rng.uniform(-95, 95),
            rng.uniform(-110, -25),
            rng.uniform(1.8, 4.2),
            rng.uniform(0.0, 1.0),
        )
        for _ in range(26)
    ]

    cmd = [
        "ffmpeg",
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "rawvideo",
        "-vcodec",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        f"{W}x{H}",
        "-r",
        str(FPS),
        "-i",
        "-",
        "-an",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-crf",
        "27",
        "-preset",
        "medium",
        "-movflags",
        "+faststart",
        str(out_path),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    try:
        for f in range(FRAMES):
            t = f / (FRAMES - 1)  # 0.0 -> 1.0 over 3.0s

            # Anime attack curve: quick anticipation -> explosive push-in at t=0.35 -> recoil settle
            if t < 0.35:
                ease = (t / 0.35) ** 2.1
                zoom = 1.02 + 0.16 * ease
            elif t < 0.50:
                p = (t - 0.35) / 0.15
                zoom = 1.18 + 0.07 * math.sin(p * math.pi * 0.5)
            else:
                p = (t - 0.50) / 0.50
                zoom = 1.25 + 0.05 * p

            # Impact recoil shake between t=0.34 and t=0.58
            shake_x = 0.0
            shake_y = 0.0
            if 0.34 <= t <= 0.58:
                decay = 1.0 - (t - 0.34) / 0.24
                amp = 10.5 * decay
                shake_x = math.sin(f * 2.7) * amp
                shake_y = math.cos(f * 3.4) * amp * 0.7

            # Smooth horizontal kinetic drift
            drift_x = (t - 0.5) * (24.0 if (seed & 1) == 0 else -24.0)

            crop_w = hi_w / zoom
            crop_h = hi_h / zoom
            cx = hi_w * 0.5 + drift_x + shake_x
            cy = hi_h * 0.47 + shake_y
            x0 = max(0.0, min(hi_w - crop_w, cx - crop_w * 0.5))
            y0 = max(0.0, min(hi_h - crop_h, cy - crop_h * 0.5))

            frame_img = base_hi.crop((x0, y0, x0 + crop_w, y0 + crop_h)).resize((W, H), Image.Resampling.BILINEAR)
            arr = np.asarray(frame_img, dtype=np.float32)

            # Subtle impact brightness/color punch around peak t=0.40 (never blowing out to white!)
            peak = math.exp(-((t - 0.40) / 0.13) ** 2)
            if peak > 0.02:
                arr = arr * (1.0 + 0.22 * peak) + np.array(c_main, dtype=np.float32) * (0.14 * peak)

            # Overlay alternating anime speed lines (strongest during rush & impact)
            sl_strength = 0.35 + 0.65 * peak
            sl = speed_a if (f % 4) < 2 else speed_b
            sl_alpha = (sl[:, :, 3:4] / 255.0) * sl_strength
            arr = arr * (1.0 - sl_alpha * 0.4) + sl[:, :, :3] * sl_alpha

            # Weapon slash / plasma beam flash overlay on PIL canvas for crisp vector glow
            if 0.28 <= t <= 0.74:
                fx = Image.new("RGBA", (W, H), (0, 0, 0, 0))
                d = ImageDraw.Draw(fx)
                bt = (t - 0.28) / 0.46  # 0 -> 1
                env = math.sin(bt * math.pi)
                if melee:
                    # Sweeping curved/diagonal glowing beam saber arc
                    p0 = (int(-40 + bt * 180), int(H * 0.88 - bt * 90))
                    p1 = (int(W * 0.55 + bt * 260), int(H * 0.08 + bt * 110))
                    d.line([p0, p1], fill=(*c_glow, int(115 * env)), width=max(4, int(34 * env)))
                    d.line([p0, p1], fill=(*c_main, int(185 * env)), width=max(3, int(16 * env)))
                    d.line([p0, p1], fill=(*c_core, int(240 * env)), width=max(2, int(6 * env)))
                else:
                    # High-intensity plasma beam discharge + lens starburst
                    ox, oy = int(W * 0.52), int(H * 0.46)
                    ex, ey = (W + 40, int(H * 0.26)) if (seed & 2) else (-40, int(H * 0.28))
                    d.line([(ox, oy), (ex, ey)], fill=(*c_glow, int(125 * env)), width=max(4, int(38 * env)))
                    d.line([(ox, oy), (ex, ey)], fill=(*c_main, int(195 * env)), width=max(3, int(18 * env)))
                    d.line([(ox, oy), (ex, ey)], fill=(255, 255, 255, int(245 * env)), width=max(2, int(7 * env)))
                    r = int(42 * env)
                    if r > 2:
                        d.ellipse([ox - r, oy - r, ox + r, oy + r], fill=(*c_core, int(170 * env)))
                fx_arr = np.asarray(fx, dtype=np.float32)
                fa = fx_arr[:, :, 3:4] / 255.0
                arr = arr + fx_arr[:, :, :3] * fa

            # Foreground drifting glowing sparks
            sp_img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            sd = ImageDraw.Draw(sp_img)
            for sx0, sy0, vx, vy, rad, phase in sparks:
                st = (t + phase) % 1.0
                sx = (sx0 + vx * st) % W
                sy = (sy0 + vy * st) % H
                a = int(190 * math.sin(st * math.pi))
                if a > 12:
                    sd.ellipse([sx - rad, sy - rad, sx + rad, sy + rad], fill=(*c_core, a))
            sp_arr = np.asarray(sp_img, dtype=np.float32)
            sa = sp_arr[:, :, 3:4] / 255.0
            arr = arr + sp_arr[:, :, :3] * sa

            out_rgb = np.clip(arr, 0, 255).astype(np.uint8)
            proc.stdin.write(out_rgb.tobytes())
    finally:
        proc.stdin.close()
        rc = proc.wait()
        if rc != 0:
            raise RuntimeError(f"ffmpeg failed for {slug} rc={rc}")

    return (card_id, slug, out_path.stat().st_size)


def sha256_8(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()[:8]


def merge_record(source: str, marker: str, additions: dict[str, str]) -> str:
    start = source.index(marker)
    obj_start = source.index("{", start)
    obj_end = source.index("\n};", obj_start) + 2
    existing = json.loads(source[obj_start:obj_end])
    existing.update(additions)
    sorted_obj = dict(sorted(existing.items()))
    return source[:obj_start] + json.dumps(sorted_obj, indent=2) + source[obj_end:]


def main():
    grids = json.loads(PLAN_PATH.read_text(encoding="utf-8"))
    items = [it for g in grids for it in g["items"]]
    print(f"Rendering {len(items)} anime kinetic attack cut-in MP4s (640x360 @ 24fps, 3s)...", flush=True)

    new_by_card = {}
    new_by_slug = {}
    workers = min(8, os.cpu_count() or 4)
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        futs = [ex.submit(render_unit_video, it) for it in items]
        done = 0
        for fut in concurrent.futures.as_completed(futs):
            card_id, slug, sz = fut.result()
            p = OUT_DIR / f"{slug}.mp4"
            url = f"./video/attacks/{slug}.mp4?v={sha256_8(p)}"
            new_by_card[card_id] = url
            new_by_slug[slug] = url
            done += 1
            if done % 10 == 0 or done == len(items):
                print(f"  [{done}/{len(items)}] latest={slug} ({sz // 1024} KB)", flush=True)

    vid_ts = Path("src/client/attackVideos.ts")
    src = vid_ts.read_text(encoding="utf-8")
    src = merge_record(src, "export const ATTACK_VIDEO_BY_CARD_ID: Record<string, string> = ", new_by_card)
    src = merge_record(src, "export const ATTACK_VIDEO_BY_SLUG: Record<string, string> = ", new_by_slug)
    vid_ts.write_text(src, encoding="utf-8")
    print(f"DONE: wired {len(new_by_card)} new Unit attack videos into src/client/attackVideos.ts.", flush=True)


if __name__ == "__main__":
    main()
