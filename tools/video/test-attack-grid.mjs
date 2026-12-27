#!/usr/bin/env node
/**
 * 1-call (3s 1080p) 2x2 Spatial Panel Grid Proof-of-Concept for Mecha Attack Cut-Ins.
 * Stitches 4 MGSD card arts into a 1920x1080 2x2 --first-frame with a 24px black cross divider,
 * runs ONE 3-second Gemini Omni 1.2 Flash call, slices into 4 muted 960x540 attack MP4s,
 * and exports inspection contact strips into video/raw/attack-poc/ (gitignored).
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';

const envPath = path.resolve('.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const POC_DIR = path.resolve('video/raw/attack-poc');
fs.mkdirSync(POC_DIR, { recursive: true });

const PLUGIN_SCRIPT = path.join(
  os.homedir(),
  '.gemini',
  'config',
  'plugins',
  'gemini-api',
  'skills',
  'gemini-omni-flash-api',
  'scripts',
  'video',
  'generate_video.py'
);

const PANELS = [
  {
    slug: 'gundam',
    name: 'RX-78-2 Gundam',
    pos: 'top-left',
    src: path.resolve('public/art/cards/gundam-blue-unit.webp'),
    x: 0,
    y: 0,
    action: 'fires a blinding pink plasma beam blast and sweeps its glowing pink beam saber forward with blazing thrusters',
  },
  {
    slug: 'wing-zero-ew',
    name: 'Wing Gundam Zero (EW)',
    pos: 'top-right',
    src: path.resolve('public/art/cards/wing-gundam-zero-ew-white-unit.webp'),
    x: 972,
    y: 0,
    action: 'flares its angelic feathered wings wide in a storm of glowing feathers and unleashes twin golden-cyan buster rifle energy beams',
  },
  {
    slug: 'sinanju',
    name: 'Sinanju',
    pos: 'bottom-left',
    src: path.resolve('public/art/cards/sinanju-red-unit.webp'),
    x: 0,
    y: 552,
    action: 'rockets forward in crimson afterimages while firing its beam rifle and slashing with a blazing golden beam axe',
  },
  {
    slug: 'barbatos-lupus-rex',
    name: 'Gundam Barbatos Lupus Rex',
    pos: 'bottom-right',
    src: path.resolve('public/art/cards/gundam-barbatos-lupus-rex-purple-unit.webp'),
    x: 972,
    y: 552,
    action: 'glows with fierce red eye-trails, whips its razor blade tail, and smashes its giant metal mace downward in a burst of electric crimson sparks',
  },
];

// 1. Build 1920x1080 2x2 --first-frame PNG (four 948x528 panels + 24px solid black cross divider)
const firstFramePath = path.join(POC_DIR, 'grid-first-frame.png');
const filter = [
  '[0:v]scale=948:528:force_original_aspect_ratio=increase,crop=948:528,setsar=1[p0]',
  '[1:v]scale=948:528:force_original_aspect_ratio=increase,crop=948:528,setsar=1[p1]',
  '[2:v]scale=948:528:force_original_aspect_ratio=increase,crop=948:528,setsar=1[p2]',
  '[3:v]scale=948:528:force_original_aspect_ratio=increase,crop=948:528,setsar=1[p3]',
  'color=c=black:s=1920x1080[bg]',
  '[bg][p0]overlay=0:0[b1]',
  '[b1][p1]overlay=972:0[b2]',
  '[b2][p2]overlay=0:552[b3]',
  '[b3][p3]overlay=972:552[out]',
].join(';');

execFileSync(
  'ffmpeg',
  [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    PANELS[0].src,
    '-i',
    PANELS[1].src,
    '-i',
    PANELS[2].src,
    '-i',
    PANELS[3].src,
    '-filter_complex',
    filter,
    '-map',
    '[out]',
    '-frames:v',
    '1',
    firstFramePath,
  ],
  { stdio: 'inherit' }
);
console.log(`Built 2x2 first-frame sheet: ${firstFramePath}`);

// 2. Call Gemini Omni 1.2 Flash ONCE (3s @ 1080p)
const rawGridMp4 = path.join(POC_DIR, 'grid-raw.mp4');
const prompt = [
  'Use this 2x2 split-screen image as the exact starting frame.',
  'In a single unbroken 3-second 2D cel-shaded Japanese mecha anime animation with NO scene cuts, keep the four quadrants strictly separated by the completely motionless, locked solid-black cross-shaped dividing bars at all times — never move, zoom, or shift the dividing lines, and never let energy beams, sparks, or explosions cross into neighboring panels.',
  'Inside each independent panel simultaneously, animate that exact Master Grade Super Deformed mobile suit launching an explosive signature attack straight out of its starting pose with vibrant anime speed lines and cel-shaded energy flares:',
  ...PANELS.map(p => `- ${p.pos} panel (${p.name}): ${p.action}.`),
  'Crisp high-frame-rate 2D anime cel-shading matching the starting frame art style. Zero text, zero UI, zero logos, no dialogue.',
].join(' ');

const res = spawnSync(
  'python',
  [
    PLUGIN_SCRIPT,
    prompt,
    '--first-frame',
    firstFramePath,
    '--duration',
    '3',
    '--resolution',
    '1080p',
    '--aspect-ratio',
    '16:9',
    '--timeout',
    '600',
    '--output',
    rawGridMp4,
  ],
  { stdio: 'inherit', env: process.env }
);
if (res.status !== 0) process.exit(res.status || 1);

// 3. Extract 4 inspection timestamps of the raw 2x2 grid into one 2x2 contact sheet so we can visually check drift/bleed!
const gridInspectPath = path.join(POC_DIR, 'grid-frames-inspect.png');
execFileSync(
  'ffmpeg',
  [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    rawGridMp4,
    '-vf',
    "select='eq(n,1)+eq(n,22)+eq(n,44)+eq(n,66)',scale=960:540,tile=2x2",
    '-vsync',
    'vfr',
    '-frames:v',
    '1',
    gridInspectPath,
  ],
  { stdio: 'inherit' }
);
console.log(`Exported raw grid inspection frames: ${gridInspectPath}`);

// 4. Crop all 4 individual attack clips cleanly (inset 4px inside each 948x528 panel to guarantee zero divider pixels!)
for (const p of PANELS) {
  const outMp4 = path.join(POC_DIR, `${p.slug}-attack.mp4`);
  const cropX = p.x + 4;
  const cropY = p.y + 4;
  const cropW = 940;
  const cropH = 520;
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      rawGridMp4,
      '-an',
      '-vf',
      `crop=${cropW}:${cropH}:${cropX}:${cropY},scale=960:540:flags=lanczos,fps=24`,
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
  const kb = (fs.statSync(outMp4).size / 1024).toFixed(1);
  console.log(`[CLIP ready] ${p.slug}-attack.mp4 (${kb} KB)`);

  // Also export 4-frame strip per cropped clip
  const stripPath = path.join(POC_DIR, `${p.slug}-strip.png`);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      outMp4,
      '-vf',
      "select='eq(n,1)+eq(n,22)+eq(n,44)+eq(n,66)',scale=480:270,tile=4x1",
      '-vsync',
      'vfr',
      '-frames:v',
      '1',
      stripPath,
    ],
    { stdio: 'inherit' }
  );
}
console.log('2x2 Attack Grid POC complete!');
