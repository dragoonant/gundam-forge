#!/usr/bin/env node
/**
 * Non-destructive 3x3 (and 2x1) Slicer & Manifest Appender for the 83 v0.15.0 tournament cards + 6 tokens.
 * Never overwrites existing pre-v0.15 card WebPs or drops existing artManifest entries.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SRC_DIR = process.env.ART_SOURCE_DIR ? path.resolve(process.env.ART_SOURCE_DIR) : path.resolve('art/audition');
const AUDITION_DIR = path.resolve('art/audition');
const MASTERS_DIR = path.resolve('art/masters');
const OUT_DIR = path.resolve('public/art/cards');
fs.mkdirSync(AUDITION_DIR, { recursive: true });
fs.mkdirSync(MASTERS_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const SHEETS = [
  {
    id: 'v15-sheet-01',
    src: `${SRC_DIR}/v15-sheet-01.jpg`,
    cols: 3,
    rows: 3,
    cards: [
      ['GD01-008', 'guntank-blue-unit-gd01-008'],
      ['GD01-015', 'ball-blue-unit'],
      ['GD01-016', 'jegan-blue-unit'],
      ['GD01-051', 'kshatriya-red-unit-gd01-051'],
      ['GD02-079', 'rick-dias-white-unit'],
      ['GD03-003', 'messala-blue-unit'],
      ['GD03-008', 'bolinoak-sammahn-blue-unit'],
      ['GD03-035', 'gfred-red-unit'],
      ['GD03-056', 'gundam-barbatos-adapt-purple-unit'],
    ],
  },
  {
    id: 'v15-sheet-02',
    src: `${SRC_DIR}/v15-sheet-02.jpg`,
    cols: 3,
    rows: 3,
    cards: [
      ['GD03-063', '0-gundam-purple-unit'],
      ['GD04-006', 'v-dash-gundam-blue-unit'],
      ['GD04-016', 'zoloat-league-militaire-blue-unit'],
      ['GD04-068', 'silver-bullet-white-unit'],
      ['GD05-003', 'waldfeld-s-murasame-blue-unit'],
      ['GD05-004', 'akatsuki-oowashi-blue-unit'],
      ['GD05-010', 'kira-s-strike-rouge-blue-unit'],
      ['GD05-015', 'm1-astray-shrike-blue-unit'],
      ['GD05-016', 'murasame-blue-unit'],
    ],
  },
  {
    id: 'v15-sheet-03',
    src: `${SRC_DIR}/v15-sheet-03.jpg`,
    cols: 3,
    rows: 3,
    cards: [
      ['GD05-034', 'gaia-gundam-red-unit'],
      ['GD05-039', 'chaos-gundam-red-unit'],
      ['GD05-040', 'abyss-gundam-red-unit'],
      ['GD05-041', 'gaia-gundam-ma-mode-red-unit'],
      ['GD05-046', 'abyss-gundam-ma-mode-red-unit'],
      ['GD05-047', 'exass-red-unit'],
      ['GD05-058', 'shiden-custom-ryusei-go-purple-unit'],
      ['GD05-060', 'gundam-flauros-ryusei-go-purple-unit'],
      ['GD05-069', 'gundam-maxter-white-unit'],
    ],
  },
  {
    id: 'v15-sheet-04',
    src: `${SRC_DIR}/v15-sheet-04.jpg`,
    cols: 3,
    rows: 3,
    cards: [
      ['GD05-071', 'gundam-sandrock-custom-ew-white-unit'],
      ['GD05-077', 'leo-white-unit'],
      ['GD05-079', 'gundam-heavyarms-custom-ew-white-unit'],
      ['GD06-009', 'gm-custom-blue-unit'],
      ['GD06-013', 'zaku-ii-f2-efsf-blue-unit'],
      ['GD06-014', 'gm-type-c-blue-unit'],
      ['GD06-016', 'dom-trooper-blue-unit'],
      ['GD06-041', 'neo-lorrnoke-s-windam-jet-striker-red-unit'],
      ['GD06-047', 'windam-red-unit'],
    ],
  },
  {
    id: 'v15-sheet-05',
    src: `${SRC_DIR}/v15-sheet-05.jpg`,
    cols: 3,
    rows: 3,
    cards: [
      ['GD06-053', 'xavier-s-gyan-hakuji-packs-gq-purple-unit'],
      ['GD06-062', 'gyan-hakuji-packs-gq-purple-unit'],
      ['GD06-068', 'gundam-heavyarms-custom-ew-white-unit-gd06-068'],
      ['GD06-073', 'wing-gundam-zero-ew-white-unit-gd06-073'],
      ['ST05-006', 'hyakuren-purple-unit'],
      ['ST11-001', 'char-s-z-gok-blue-unit'],
      ['ST11-003', 'zock-blue-unit'],
      ['ST11-007', 'gundam-leopard-purple-unit-st11-007'],
      ['ST11-008', 'daughseat-purple-unit'],
    ],
  },
  {
    id: 'v15-sheet-06',
    src: `${SRC_DIR}/v15-sheet-06.jpg`,
    cols: 3,
    rows: 3,
    cards: [
      ['ST11-009', 'kapool-purple-unit'],
      ['ST11-010', 'abyss-gundam-purple-unit'],
      ['ST12-006', 'unicorn-gundam-02-banshee-destroy-mode-purple-unit'],
      ['ST13-001', 'qubeley-green-unit'],
      ['ST13-006', 'gundam-aerial-red-unit'],
      ['ST13-008', 'gundam-throne-zwei-red-unit'],
      ['ST14-005', 'g-falcon-dx-white-unit'],
      ['GD05-082', 'andrew-waldfeld-blue-pilot'],
      ['GD05-090', 'stellar-loussier-red-pilot'],
    ],
  },
  {
    id: 'v15-sheet-07',
    src: `${SRC_DIR}/v15-sheet-07.jpg`,
    cols: 3,
    rows: 3,
    cards: [
      ['GD05-092', 'auel-neider-red-pilot'],
      ['GD05-100', 'quatre-raberba-winner-white-pilot'],
      ['GD06-092', 'neo-lorrnoke-red-pilot'],
      ['ST04-011', 'athrun-zala-red-pilot'],
      ['ST11-011', 'char-aznable-blue-pilot'],
      ['ST12-012', 'ple-twelve-purple-pilot'],
      ['ST13-011', 'haman-karn-green-pilot'],
      ['ST13-012', 'suletta-mercury-red-pilot'],
      ['ST14-011', 'paptimus-scirocco-white-pilot'],
    ],
  },
  {
    id: 'v15-sheet-08',
    src: `${SRC_DIR}/v15-sheet-08.jpg`,
    cols: 3,
    rows: 3,
    cards: [
      ['GD01-109', 'the-path-to-victory-or-defeat-green-command'],
      ['GD01-118', 'overflowing-affection-white-command'],
      ['GD04-109', 'overwhelming-pressure-red-command'],
      ['GD04-117', 'graceful-demeanor-white-command'],
      ['GD05-105', 'exclusively-defense-oriented-policy-blue-command'],
      ['GD05-111', 'airframe-seizure-red-command'],
      ['GD05-114', 'widespread-annihilation-purple-command'],
      ['GD05-120', 'shining-finger-white-command'],
      ['GD06-120', 'hoping-for-peace-white-command'],
    ],
  },
  {
    id: 'v15-sheet-09',
    src: `${SRC_DIR}/v15-sheet-09.jpg`,
    cols: 3,
    rows: 3,
    cards: [
      ['ST04-012', 'striker-pack-white-command'],
      ['GD01-128', 'mining-asteroid-palau-red-base'],
      ['GD02-126', 'shuji-s-hideout-red-base'],
      ['GD02-129', 'argama-white-base'],
      ['GD04-121', 'reineforce-jr-blue-base'],
      ['GD04-122', 'jaburo-blue-base'],
      ['GD05-123', 'archangel-blue-base'],
      ['GD05-129', 'axis-purple-base'],
      ['ST02-016', 'corsica-base-blue-base'],
    ],
  },
  {
    id: 'v15-sheet-10',
    src: `${SRC_DIR}/v15-sheet-10.jpg`,
    cols: 2,
    rows: 1,
    cards: [
      ['ST04-016', 'vesalius-red-base'],
      ['ST14-016', 'gryphios-2-white-base'],
    ],
  },
];

const TOKEN_MAPPINGS = [
  ['T-TALLGEESE', 'tallgeese-blue-unit'],
  ['T-AILE-STRIKE', 'aile-strike-gundam-white-unit'],
  ['T-SWORD-STRIKE', 'strike-gundam-white-unit'],
  ['T-LAUNCHER-STRIKE', 'strike-gundam-white-unit'],
  ['T-LEO', 'leo-white-unit'],
  ['T-FUNNEL', 'qubeley-green-unit'],
];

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
    const maxLo = Math.max(searchStart, minIdx - 14);
    const maxHi = Math.min(searchEnd, minIdx + 14);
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

async function detectGrid(filePath, cols, rows) {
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

  const colRanges = [];
  if (cols === 3) {
    const v1 = findDividerBand(colMeans, x0 + Math.floor(effW * 0.29), x0 + Math.floor(effW * 0.375), x0 + Math.round(effW / 3));
    const v2 = findDividerBand(colMeans, x0 + Math.floor(effW * 0.625), x0 + Math.floor(effW * 0.71), x0 + Math.round((effW * 2) / 3));
    colRanges.push([x0 + inset, v1.lo - inset], [v1.hi + inset, v2.lo - inset], [v2.hi + inset, xEnd - inset]);
  } else {
    const v1 = findDividerBand(colMeans, x0 + Math.floor(effW * 0.45), x0 + Math.floor(effW * 0.55), x0 + Math.round(effW / 2));
    colRanges.push([x0 + inset, v1.lo - inset], [v1.hi + inset, xEnd - inset]);
  }

  const rowRanges = [];
  if (rows === 3) {
    const h1 = findDividerBand(rowMeans, y0 + Math.floor(effH * 0.29), y0 + Math.floor(effH * 0.375), y0 + Math.round(effH / 3));
    const h2 = findDividerBand(rowMeans, y0 + Math.floor(effH * 0.625), y0 + Math.floor(effH * 0.71), y0 + Math.round((effH * 2) / 3));
    rowRanges.push([y0 + inset, h1.lo - inset], [h1.hi + inset, h2.lo - inset], [h2.hi + inset, yEnd - inset]);
  } else {
    rowRanges.push([y0 + inset, yEnd - inset]);
  }
  return { W, H, colRanges, rowRanges };
}

function sha1(p) {
  return crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex').slice(0, 8);
}

const newManifestEntries = new Map();
let slicedCount = 0;

for (const sh of SHEETS) {
  const localSheet = path.join(AUDITION_DIR, `${sh.id}.jpg`);
  fs.copyFileSync(sh.src, localSheet);
  const { W, H, colRanges, rowRanges } = await detectGrid(localSheet, sh.cols, sh.rows);
  console.log(`[${sh.id}] ${W}x${H} -> ${sh.cards.length} cards`);

  let idx = 0;
  for (let r = 0; r < sh.rows; r++) {
    for (let c = 0; c < sh.cols; c++) {
      const [cardId, slug] = sh.cards[idx++];
      const [left, right] = colRanges[c];
      const [top, bottom] = rowRanges[r];
      const width = Math.max(32, right - left);
      const height = Math.max(32, bottom - top);

      const masterPath = path.join(MASTERS_DIR, `${slug}.png`);
      const outPath = path.join(OUT_DIR, `${slug}.webp`);

      await sharp(localSheet)
        .extract({ left, top, width, height })
        .png()
        .toFile(masterPath);

      await sharp(masterPath)
        .resize(512, 384, { fit: 'cover', position: 'attention' })
        .webp({ quality: 88 })
        .toFile(outPath);

      newManifestEntries.set(cardId, `./art/cards/${slug}.webp?v=${sha1(outPath)}`);
      slicedCount++;
    }
  }
}

for (const [tokenId, slug] of TOKEN_MAPPINGS) {
  const p = path.join(OUT_DIR, `${slug}.webp`);
  if (!fs.existsSync(p)) throw new Error(`Missing token target art: ${p}`);
  newManifestEntries.set(tokenId, `./art/cards/${slug}.webp?v=${sha1(p)}`);
}

// Safely merge into src/client/artManifest.ts without dropping a single existing entry!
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

console.log(`DONE: sliced ${slicedCount} card WebPs, added ${added} entries (total manifest keys: ${Object.keys(sortedObj).length}).`);
