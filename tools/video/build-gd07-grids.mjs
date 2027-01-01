#!/usr/bin/env node
/**
 * Builds 18 clean 1920x1080 2x2 starting-frame PNG grids (24px solid-black cross divider)
 * for all 72 GD07/community-deck Units (71 Unit cards + T-SHIELD-FUNNEL), and (--slice)
 * slices the generated Gemini Omni 1.2 Flash raw 2x2 MP4s into 72 crisp 640x360 H.264 24fps
 * 3s silent +faststart MP4 attack cut-ins and non-destructively merges them into src/client/attackVideos.ts.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const PLAN_PATH = path.resolve('art/video-grids/gd07-grids-plan.json');
const MASTERS_DIR = path.resolve('art/masters');
const RAW_VID_DIR = path.resolve('art/video-grids/raw');
const OUT_VID_DIR = path.resolve('public/video/attacks');
fs.mkdirSync(RAW_VID_DIR, { recursive: true });
fs.mkdirSync(OUT_VID_DIR, { recursive: true });

const doSlice = process.argv.includes('--slice');
const grids = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));

if (!doSlice) {
  let built = 0;
  for (const g of grids) {
    const missing = g.items.filter(it => !fs.existsSync(path.join(MASTERS_DIR, `${it.slug}.png`)));
    if (missing.length > 0) {
      console.warn(`[SKIP] ${g.id}: missing masters ${missing.map(x => x.slug).join(', ')}`);
      continue;
    }
    const tiles = await Promise.all(
      g.items.map(it =>
        sharp(path.join(MASTERS_DIR, `${it.slug}.png`))
          .resize(948, 528, { fit: 'cover', position: 'attention' })
          .png()
          .toBuffer()
      )
    );
    await sharp({
      create: { width: 1920, height: 1080, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } },
    })
      .composite([
        { input: tiles[0], left: 0, top: 0 },
        { input: tiles[1], left: 972, top: 0 },
        { input: tiles[2], left: 0, top: 552 },
        { input: tiles[3], left: 972, top: 552 },
      ])
      .png()
      .toFile(path.resolve(g.png));
    built++;
    console.log(`[GRID PNG 1920x1080] ${g.id} -> ${g.items.map(x => x.cardId).join(', ')}`);
  }
  console.log(`Built ${built}/${grids.length} 2x2 starting-frame PNG grids.`);
  process.exit(0);
}

function sha256(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 8);
}

const QUADS_720 = [
  'crop=620:340:6:6',
  'crop=620:340:654:6',
  'crop=620:340:6:374',
  'crop=620:340:654:374',
];

const QUADS_1080 = [
  'crop=932:512:8:8',
  'crop=932:512:980:8',
  'crop=932:512:8:560',
  'crop=932:512:980:560',
];

const newByCard = {};
const newBySlug = {};
let sliced = 0;

for (const g of grids) {
  const rawMp4 = path.resolve(g.rawMp4);
  if (!fs.existsSync(rawMp4) || fs.statSync(rawMp4).size < 10_000) {
    console.warn(`[SKIP] Missing raw grid MP4: ${g.rawMp4}`);
    continue;
  }
  const probe = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', rawMp4],
    { encoding: 'utf8' }
  ).trim();
  const [wStr] = probe.split(',');
  const crops = Number(wStr) >= 1800 ? QUADS_1080 : QUADS_720;

  for (let q = 0; q < g.items.length; q++) {
    const it = g.items[q];
    const outPath = path.join(OUT_VID_DIR, `${it.slug}.mp4`);
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        rawMp4,
        '-t',
        '3',
        '-vf',
        `${crops[q]},scale=640:360:flags=lanczos,fps=24`,
        '-an',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-crf',
        '27',
        '-preset',
        'slow',
        '-movflags',
        '+faststart',
        outPath,
      ],
      { stdio: 'inherit' }
    );
    const url = `./video/attacks/${it.slug}.mp4?v=${sha256(outPath)}`;
    newByCard[it.cardId] = url;
    newBySlug[it.slug] = url;
    sliced++;
  }
  console.log(`[SLICED] ${g.id} (${probe}) -> 4 MP4s`);
}

const vidTsPath = path.resolve('src/client/attackVideos.ts');
let src = fs.readFileSync(vidTsPath, 'utf8');

function mergeRecord(source, marker, additions) {
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`Marker not found: ${marker}`);
  const objStart = source.indexOf('{', start);
  const objEnd = source.indexOf('\n};', objStart) + 2;
  const existing = JSON.parse(source.slice(objStart, objEnd));
  Object.assign(existing, additions);
  const sorted = Object.fromEntries(Object.entries(existing).sort(([a], [b]) => a.localeCompare(b)));
  return source.slice(0, objStart) + JSON.stringify(sorted, null, 2) + source.slice(objEnd);
}

src = mergeRecord(src, 'export const ATTACK_VIDEO_BY_CARD_ID: Record<string, string> = ', newByCard);
src = mergeRecord(src, 'export const ATTACK_VIDEO_BY_SLUG: Record<string, string> = ', newBySlug);
fs.writeFileSync(vidTsPath, src, 'utf8');
console.log(`DONE: sliced & wired ${sliced} GD07 Unit attack cut-in MP4s into src/client/attackVideos.ts.`);
