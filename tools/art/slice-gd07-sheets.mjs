#!/usr/bin/env node
/**
 * Non-destructive 3x3 Slicer & Manifest Appender for all 13 GD07 4K sheets (107 cards).
 * Auto-detects the black grid divider bands on each sheet, slices clean 4:3 masters into
 * art/masters/<slug>.png and 512x384 WebPs into public/art/cards/<slug>.webp,
 * and safely merges entries into src/client/artManifest.ts without dropping any existing entries.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const PLAN_PATH = path.resolve('art/audition/gd07/sheets-plan.json');
const MASTERS_DIR = path.resolve('art/masters');
const OUT_DIR = path.resolve('public/art/cards');
fs.mkdirSync(MASTERS_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));
const onlySet = new Set(process.argv.slice(2).filter(a => a.startsWith('gd07-sheet-')));

function findDividerBand(means, searchStart, searchEnd, fallbackCenter) {
  let minVal = Infinity;
  let minIdx = fallbackCenter;
  for (let i = searchStart; i <= searchEnd; i++) {
    if (means[i] < minVal) {
      minVal = means[i];
      minIdx = i;
    }
  }
  if (minVal < 36) {
    let lo = minIdx;
    let hi = minIdx;
    const maxLo = Math.max(searchStart, minIdx - 18);
    const maxHi = Math.min(searchEnd, minIdx + 18);
    while (lo > maxLo && means[lo - 1] < 36) lo--;
    while (hi < maxHi && means[hi + 1] < 36) hi++;
    return { lo, hi, found: true };
  }
  return { lo: fallbackCenter - 3, hi: fallbackCenter + 3, found: false };
}

function findOuterTrim(means, fromStart, maxScan) {
  const n = means.length;
  if (fromStart) {
    let i = 0;
    while (i < maxScan && means[i] < 24) i++;
    return i;
  } else {
    let i = n - 1;
    while (i > n - 1 - maxScan && means[i] < 24) i--;
    return i + 1;
  }
}

async function detectGrid3x3(filePath) {
  const { data, info } = await sharp(filePath).greyscale().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const colMeans = new Float64Array(W);
  const rowMeans = new Float64Array(H);
  for (let y = 0; y < H; y++) {
    let rSum = 0;
    const off = y * W;
    for (let x = 0; x < W; x++) {
      const v = data[off + x];
      rSum += v;
      colMeans[x] += v;
    }
    rowMeans[y] = rSum / W;
  }
  for (let x = 0; x < W; x++) colMeans[x] /= H;

  const x0 = findOuterTrim(colMeans, true, Math.floor(W * 0.02));
  const xEnd = findOuterTrim(colMeans, false, Math.floor(W * 0.02));
  const y0 = findOuterTrim(rowMeans, true, Math.floor(H * 0.02));
  const yEnd = findOuterTrim(rowMeans, false, Math.floor(H * 0.02));
  const effW = xEnd - x0;
  const effH = yEnd - y0;
  const inset = Math.max(4, Math.round(W * 0.004));

  const v1 = findDividerBand(colMeans, x0 + Math.floor(effW * 0.29), x0 + Math.floor(effW * 0.375), x0 + Math.round(effW / 3));
  const v2 = findDividerBand(colMeans, x0 + Math.floor(effW * 0.625), x0 + Math.floor(effW * 0.71), x0 + Math.round((effW * 2) / 3));
  const h1 = findDividerBand(rowMeans, y0 + Math.floor(effH * 0.29), y0 + Math.floor(effH * 0.375), y0 + Math.round(effH / 3));
  const h2 = findDividerBand(rowMeans, y0 + Math.floor(effH * 0.625), y0 + Math.floor(effH * 0.71), y0 + Math.round((effH * 2) / 3));

  const colRanges = [
    [x0 + inset, v1.lo - inset],
    [v1.hi + inset, v2.lo - inset],
    [v2.hi + inset, xEnd - inset],
  ];
  const rowRanges = [
    [y0 + inset, h1.lo - inset],
    [h1.hi + inset, h2.lo - inset],
    [h2.hi + inset, yEnd - inset],
  ];
  const exact = v1.found && v2.found && h1.found && h2.found;
  return { W, H, colRanges, rowRanges, exact };
}

function sha1(p) {
  return crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex').slice(0, 8);
}

const newManifestEntries = new Map();
let slicedCount = 0;

for (const sh of plan.sheets) {
  if (onlySet.size > 0 && !onlySet.has(sh.id)) continue;
  const fullPath = path.resolve(sh.file);
  if (!fs.existsSync(fullPath)) {
    console.warn(`[SKIP] Missing sheet: ${sh.file}`);
    continue;
  }
  const { W, H, colRanges, rowRanges, exact } = await detectGrid3x3(fullPath);
  console.log(`[${sh.id}] ${W}x${H} dividers=${exact ? 'EXACT' : 'APPROX'} -> ${sh.cards.length} cards`);

  for (let idx = 0; idx < sh.cards.length; idx++) {
    const r = Math.floor(idx / 3);
    const c = idx % 3;
    const { cardId, slug } = sh.cards[idx];
    const [left, right] = colRanges[c];
    const [top, bottom] = rowRanges[r];
    const width = Math.max(32, right - left);
    const height = Math.max(32, bottom - top);

    const masterPath = path.join(MASTERS_DIR, `${slug}.png`);
    const outPath = path.join(OUT_DIR, `${slug}.webp`);

    await sharp(fullPath).extract({ left, top, width, height }).png().toFile(masterPath);
    await sharp(masterPath).resize(512, 384, { fit: 'cover', position: 'attention' }).webp({ quality: 88 }).toFile(outPath);

    newManifestEntries.set(cardId, `./art/cards/${slug}.webp?v=${sha1(outPath)}`);
    slicedCount++;
  }
}

const manifestPath = path.resolve('src/client/artManifest.ts');
const src = fs.readFileSync(manifestPath, 'utf8');
const startMarker = 'export const CARD_ART_MANIFEST: Record<string, string> = ';
const startIdx = src.indexOf(startMarker);
const objStart = src.indexOf('{', startIdx);
const objEnd = src.indexOf('\n};', objStart) + 2;
const existingObj = JSON.parse(src.slice(objStart, objEnd));

let added = 0;
for (const [k, v] of newManifestEntries) {
  if (!existingObj[k]) added++;
  existingObj[k] = v;
}

const sortedObj = Object.fromEntries(Object.entries(existingObj).sort(([a], [b]) => a.localeCompare(b)));
const updated = src.slice(0, objStart) + JSON.stringify(sortedObj, null, 2) + src.slice(objEnd);
fs.writeFileSync(manifestPath, updated, 'utf8');

console.log(`DONE: sliced ${slicedCount} GD07 card WebPs, added ${added} entries (total manifest keys: ${Object.keys(sortedObj).length}).`);
