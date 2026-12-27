#!/usr/bin/env node
/**
 * Matches downloaded Google Flow 2x2 MP4s to sheet-01..sheet-24 by Frame-0 RGB L1 distance,
 * slices all 4 quadrants into muted fast-start 640x360 H.264 MP4s in public/video/attacks/<slug>.mp4,
 * generates content-hashed src/client/attackVideos.ts, and outputs a mid-attack contact sheet.
 *
 * Usage:
 *   node tools/video/slice-attack-grids.mjs [--ingest-downloads] [--force]
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const args = new Set(process.argv.slice(2));
const INGEST_DOWNLOADS = args.has('--ingest-downloads');
const FORCE = args.has('--force');

const PLAN_PATH = path.resolve('video/raw/attack-grids/plan.json');
const RAW_DIR = path.resolve('video/raw/attack-grids/raw');
const OUT_VIDEO_DIR = path.resolve('public/video/attacks');
const VERIFY_DIR = path.resolve('video/raw/attack-grids/verify');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(OUT_VIDEO_DIR, { recursive: true });
fs.mkdirSync(VERIFY_DIR, { recursive: true });

const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));

function extractThumbRgb(inputPath, isVideo = false) {
  const ffArgs = ['-hide_banner', '-loglevel', 'error', '-i', inputPath];
  if (isVideo) ffArgs.push('-frames:v', '1');
  ffArgs.push('-vf', 'scale=64:36:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1');
  return execFileSync('ffmpeg', ffArgs, { maxBuffer: 1024 * 1024 });
}

function l1Distance(bufA, bufB) {
  const len = Math.min(bufA.length, bufB.length);
  let sum = 0;
  for (let i = 0; i < len; i++) sum += Math.abs(bufA[i] - bufB[i]);
  return sum / len;
}

if (INGEST_DOWNLOADS) {
  const dlDir = path.join(os.homedir(), 'Downloads');
  const sheetThumbs = plan.sheets.map((s) => ({
    sheet: s,
    rgb: extractThumbRgb(s.sheetPng, false),
  }));

  const candidates = fs
    .readdirSync(dlDir)
    .filter((f) => f.toLowerCase().endsWith('.mp4'))
    .map((f) => {
      const full = path.join(dlDir, f);
      const st = fs.statSync(full);
      return { name: f, full, size: st.size, mtimeMs: st.mtimeMs };
    })
    // Flow 3s 720p videos are ~1.5 MB to 15 MB
    .filter((c) => c.size > 500_000 && c.size < 25_000_000)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  let matchedCount = 0;
  for (const cand of candidates) {
    let rgb;
    try {
      rgb = extractThumbRgb(cand.full, true);
    } catch {
      continue;
    }
    let best = null;
    let second = Infinity;
    for (const st of sheetThumbs) {
      const dist = l1Distance(rgb, st.rgb);
      if (!best || dist < best.dist) {
        if (best) second = Math.min(second, best.dist);
        best = { sheet: st.sheet, dist };
      } else {
        second = Math.min(second, dist);
      }
    }
    if (best && best.dist < 18 && second - best.dist > 8) {
      const target = best.sheet.rawMp4;
      if (!fs.existsSync(target) || FORCE) {
        fs.copyFileSync(cand.full, target);
        matchedCount++;
        console.log(`[MATCH] ${cand.name} -> ${best.sheet.id}.mp4 (L1=${best.dist.toFixed(2)}, next=${second.toFixed(2)})`);
      }
    }
  }
  console.log(`Ingested ${matchedCount} new Flow sheet MP4(s) from Downloads.`);
}

const QUADS_720 = [
  { crop: 'crop=620:340:6:6' },
  { crop: 'crop=620:340:654:6' },
  { crop: 'crop=620:340:6:374' },
  { crop: 'crop=620:340:654:374' },
];

const QUADS_1080 = [
  { crop: 'crop=932:512:8:8' },
  { crop: 'crop=932:512:980:8' },
  { crop: 'crop=932:512:8:560' },
  { crop: 'crop=932:512:980:560' },
];

let presentSheets = 0;
let slicedClips = 0;
const missingSheets = [];
const slugHashes = {};

for (const sheet of plan.sheets) {
  if (!fs.existsSync(sheet.rawMp4)) {
    missingSheets.push(sheet.id);
    continue;
  }
  presentSheets++;
  const probe = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', sheet.rawMp4],
    { encoding: 'utf8' }
  ).trim();
  const [wStr] = probe.split(',');
  const quads = Number(wStr) >= 1800 ? QUADS_1080 : QUADS_720;

  for (let i = 0; i < sheet.panels.length; i++) {
    const panel = sheet.panels[i];
    const outMp4 = path.join(OUT_VIDEO_DIR, `${panel.slug}.mp4`);
    if (!fs.existsSync(outMp4) || FORCE) {
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          sheet.rawMp4,
          '-an',
          '-vf',
          `${quads[i].crop},scale=640:360:flags=lanczos,fps=24`,
          '-c:v',
          'libx264',
          '-preset',
          'slow',
          '-crf',
          '27',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          outMp4,
        ],
        { stdio: 'inherit' }
      );
      slicedClips++;
    }
    const buf = fs.readFileSync(outMp4);
    slugHashes[panel.slug] = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8);
  }
}

// Generate content-hashed src/client/attackVideos.ts mapping every Unit cardId -> video URL
const artManifestSrc = fs.readFileSync(path.resolve('src/client/artManifest.ts'), 'utf8');
const cardMatches = [...artManifestSrc.matchAll(/"([^"]+)":\s*"\.\/art\/cards\/([^"]+)\.webp(?:\?[^"]*)?"/g)];
const cardVideoMap = {};
for (const [, cardId, slug] of cardMatches) {
  if (slugHashes[slug]) {
    cardVideoMap[cardId] = `./video/attacks/${slug}.mp4?v=${slugHashes[slug]}`;
  }
}

// Map official Unit Tokens to matching mobile suit attack cut-ins
const TOKEN_SLUG_MAP = {
  'T-GUNDAM': 'gundam-blue-unit',
  'T-GUNCANNON': 'gundam-blue-unit',
  'T-GUNTANK': 'guntank-blue-unit',
  'T-ZAKU-II': 'zaku-ii-green-unit',
  'T-CHARS-ZAKU-II': 'char-s-zaku-ii-green-unit',
  'T-FATUM-00': 'token-t-fatum-00',
  'T-MASTER-ASIA': 'master-gundam-red-unit',
  'T-PARTS': 'victory-gundam-blue-unit',
  'T-TURN-X-ARMS': 'turn-x-green-unit',
  'T-TURN-X-LEGS': 'turn-x-green-unit',
  'T-WIRE-ARM': 'zeong-green-unit',
  'T-ZEONG-HEAD': 'zeong-green-unit',
};
for (const [tokenId, slug] of Object.entries(TOKEN_SLUG_MAP)) {
  if (slugHashes[slug]) {
    cardVideoMap[tokenId] = `./video/attacks/${slug}.mp4?v=${slugHashes[slug]}`;
  }
}

// Also map slug -> URL directly for tokens or lookup helpers
const slugVideoMap = {};
for (const slug of Object.keys(slugHashes).sort()) {
  slugVideoMap[slug] = `./video/attacks/${slug}.mp4?v=${slugHashes[slug]}`;
}

const tsContent = `// Auto-generated by tools/video/slice-attack-grids.mjs — content-hashed 640x360 muted H.264 attack cut-ins

export const ATTACK_VIDEO_BY_CARD_ID: Record<string, string> = ${JSON.stringify(cardVideoMap, null, 2)};

export const ATTACK_VIDEO_BY_SLUG: Record<string, string> = ${JSON.stringify(slugVideoMap, null, 2)};

export function getAttackVideoUrl(cardId: string): string | null {
  return ATTACK_VIDEO_BY_CARD_ID[cardId] ?? null;
}
`;
fs.writeFileSync(path.resolve('src/client/attackVideos.ts'), tsContent);

const totalBytes = Object.keys(slugHashes).reduce(
  (acc, slug) => acc + fs.statSync(path.join(OUT_VIDEO_DIR, `${slug}.mp4`)).size,
  0
);

console.log(
  `Sheets ready: ${presentSheets}/${plan.totalSheets} | Clips total: ${Object.keys(slugHashes).length}/${plan.totalUnits} (${slicedClips} newly sliced) | Total size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`
);
if (missingSheets.length > 0) {
  console.log(`Missing sheets (${missingSheets.length}): ${missingSheets.join(', ')}`);
}
