#!/usr/bin/env node
/**
 * Smart 3x3 Grid Auto-Slicer + Content-Hashed Manifest Builder for Gundam Forge.
 * Detects exact black divider bands on each 4K 3x3 sheet, slices safely inside every cell,
 * writes PNG masters to art/masters/<slug>.png and 512x384 WebP textures to public/art/cards/<slug>.webp,
 * encodes playmat if present, and updates src/client/artManifest.ts with content-hashed ?v= URLs.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const PLAN_PATH = path.resolve('art/audition/gemini/sheets-plan.json');
const MASTERS_DIR = path.resolve('art/masters');
const OUT_DIR = path.resolve('public/art/cards');
const PLAYMAT_MASTER = path.resolve('art/masters/hangar-mat.png');
const PLAYMAT_OUT = path.resolve('public/art/playmat/hangar-mat.webp');
fs.mkdirSync(MASTERS_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.dirname(PLAYMAT_OUT), { recursive: true });

function findDividerBand(means, searchStart, searchEnd, fallbackCenter) {
  let minVal = Infinity;
  let minIdx = fallbackCenter;
  for (let i = searchStart; i <= searchEnd; i++) {
    if (means[i] < minVal) {
      minVal = means[i];
      minIdx = i;
    }
  }
  if (minVal < 25) {
    let lo = minIdx;
    let hi = minIdx;
    const maxLo = Math.max(searchStart, minIdx - 12);
    const maxHi = Math.min(searchEnd, minIdx + 12);
    while (lo > maxLo && means[lo - 1] < 25) lo--;
    while (hi < maxHi && means[hi + 1] < 25) hi++;
    return { lo, hi, minVal, found: true };
  }
  return { lo: fallbackCenter - 2, hi: fallbackCenter + 2, minVal, found: false };
}

function findOuterTrim(means, fromStart, maxScan) {
  const n = means.length;
  if (fromStart) {
    let i = 0;
    while (i < maxScan && means[i] < 28) i++;
    return i;
  } else {
    let i = n - 1;
    while (i > n - 1 - maxScan && means[i] < 28) i--;
    return i + 1;
  }
}

async function detectGridBounds(filePath) {
  const { data, info } = await sharp(filePath).greyscale().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const colMeans = new Float64Array(W);
  const rowMeans = new Float64Array(H);

  for (let y = 0; y < H; y++) {
    let rSum = 0;
    const rowOff = y * W;
    for (let x = 0; x < W; x++) {
      const v = data[rowOff + x];
      rSum += v;
      colMeans[x] += v;
    }
    rowMeans[y] = rSum / W;
  }
  for (let x = 0; x < W; x++) colMeans[x] /= H;

  const x0 = findOuterTrim(colMeans, true, Math.floor(W * 0.03));
  const x3 = findOuterTrim(colMeans, false, Math.floor(W * 0.03));
  const y0 = findOuterTrim(rowMeans, true, Math.floor(H * 0.03));
  const y3 = findOuterTrim(rowMeans, false, Math.floor(H * 0.03));
  const effW = x3 - x0;
  const effH = y3 - y0;

  const v1 = findDividerBand(colMeans, x0 + Math.floor(effW * 0.29), x0 + Math.floor(effW * 0.375), x0 + Math.round(effW / 3));
  const v2 = findDividerBand(colMeans, x0 + Math.floor(effW * 0.625), x0 + Math.floor(effW * 0.71), x0 + Math.round((effW * 2) / 3));
  const h1 = findDividerBand(rowMeans, y0 + Math.floor(effH * 0.29), y0 + Math.floor(effH * 0.375), y0 + Math.round(effH / 3));
  const h2 = findDividerBand(rowMeans, y0 + Math.floor(effH * 0.625), y0 + Math.floor(effH * 0.71), y0 + Math.round((effH * 2) / 3));

  const inset = Math.max(8, Math.round(W * 0.003));
  return {
    W,
    H,
    colRanges: [
      [x0 + inset, v1.lo - inset],
      [v1.hi + inset, v2.lo - inset],
      [v2.hi + inset, x3 - inset],
    ],
    rowRanges: [
      [y0 + inset, h1.lo - inset],
      [h1.hi + inset, h2.lo - inset],
      [h2.hi + inset, y3 - inset],
    ],
    dividers: { v1, v2, h1, h2 },
  };
}

function hashFile(p) {
  return crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex').slice(0, 8);
}

async function main() {
  const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));
  let sliced = 0;

  for (const sh of plan.sheets) {
    const sheetPath = path.resolve(sh.file);
    if (!fs.existsSync(sheetPath)) {
      console.warn(`[SKIP] Missing sheet: ${sh.id}`);
      continue;
    }
    const { W, H, colRanges, rowRanges, dividers } = await detectGridBounds(sheetPath);
    const dOk = dividers.v1.found && dividers.v2.found && dividers.h1.found && dividers.h2.found;
    console.log(`[${sh.id}] ${W}x${H} dividers=${dOk ? 'EXACT' : 'FALLBACK'}`);

    const sheetBuf = fs.readFileSync(sheetPath);
    for (let idx = 0; idx < sh.cards.length; idx++) {
      const card = sh.cards[idx];
      const r = Math.floor(idx / 3);
      const c = idx % 3;
      const [left, right] = colRanges[c];
      const [top, bottom] = rowRanges[r];
      const width = right - left;
      const height = bottom - top;
      if (width < 200 || height < 150) {
        throw new Error(`Invalid crop for ${sh.id} cell ${idx} (${card.name}): ${width}x${height}`);
      }
      const masterPath = path.join(MASTERS_DIR, `${card.slug}.png`);
      const webpPath = path.join(OUT_DIR, `${card.slug}.webp`);

      const cellBuf = await sharp(sheetBuf).extract({ left, top, width, height }).png().toBuffer();
      fs.writeFileSync(masterPath, cellBuf);
      await sharp(cellBuf).resize(512, 384, { fit: 'cover', position: 'centre' }).webp({ quality: 86 }).toFile(webpPath);
      sliced++;
    }
  }

  // Encode playmat if master exists
  const playmatManifest = {};
  if (fs.existsSync(PLAYMAT_MASTER)) {
    await sharp(PLAYMAT_MASTER).resize(1600, 900, { fit: 'cover', position: 'centre' }).webp({ quality: 84 }).toFile(PLAYMAT_OUT);
    playmatManifest.default = `./art/playmat/hangar-mat.webp?v=${hashFile(PLAYMAT_OUT)}`;
    console.log(`Encoded playmat -> ${PLAYMAT_OUT}`);
  }

  // Rebuild src/client/artManifest.ts with content-hashed ?v= URLs
  const cardManifest = {};
  for (const [cardId, slug] of Object.entries(plan.cardIdToSlug)) {
    const webpPath = path.join(OUT_DIR, `${slug}.webp`);
    if (fs.existsSync(webpPath)) {
      cardManifest[cardId] = `./art/cards/${slug}.webp?v=${hashFile(webpPath)}`;
    }
  }

  const manifestTs = `// Auto-generated by tools/art/slice-gemini-sheets.mjs
// Verified by tools/check-art.mjs (RIFF/WEBP magic bytes, exact filename case, content hashes)

export const CARD_ART_MANIFEST: Record<string, string> = ${JSON.stringify(cardManifest, null, 2)};

export const PLAYMAT_ART_MANIFEST: Record<string, string> = ${JSON.stringify(playmatManifest, null, 2)};

export function getCardArtUrl(cardId: string): string | null {
  return CARD_ART_MANIFEST[cardId] ?? null;
}

export function getPlaymatArtUrl(): string | null {
  return PLAYMAT_ART_MANIFEST.default ?? null;
}
`;
  fs.writeFileSync(path.resolve('src/client/artManifest.ts'), manifestTs, 'utf8');
  console.log(`Done! Sliced ${sliced} cards; wired ${Object.keys(cardManifest).length} card/token IDs into src/client/artManifest.ts.`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
