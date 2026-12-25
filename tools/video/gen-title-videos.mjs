#!/usr/bin/env node
/**
 * Gemini Omni 1.2 Flash Title-Screen Mecha Battle Video Generator for Gundam Forge.
 * Runs 3 10s 720p anime MGSD mecha clash loops in parallel using our sliced MGSD card art
 * as appearance/style reference images, transcodes to muted fast-start H.264 MP4s in
 * public/video/battle-1..3.mp4, and updates src/client/titleVideos.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

const envPath = path.resolve('.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');

const RAW_DIR = path.resolve('video/raw');
const OUT_DIR = path.resolve('public/video');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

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

const PLAN_PATH = path.resolve('art/audition/gemini/sheets-plan.json');
const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));
const refFor = cardId => path.resolve('public/art/cards', `${plan.cardIdToSlug[cardId]}.webp`);

const VIDEO_SPECS = [
  {
    id: 'battle-1',
    label: 'Gundam vs Sinanju',
    leftCardId: 'ST01-001',
    rightCardId: 'ST03-001',
    refs: [refFor('ST01-001'), refFor('ST03-001')],
    duration: 10,
    resolution: '720p',
    prompt:
      'In a single continuous unbroken sweeping anime camera orbit with no scene cuts, a high-budget 2D cel-shaded Japanese mecha anime battle in orbit above Earth surrounded by drifting asteroid colony lights and blazing thruster trails. On the left, the heroic Master Grade Super Deformed white-blue-red armored mobile suit from the first reference image rockets forward swinging a radiant glowing pink beam saber; on the right, the sleek crimson-and-gold commander mobile suit from the second reference image dashes across in a shower of golden booster sparks wielding a blazing golden beam naginata. Their plasma blades collide dead-center in a blinding burst of electric sparks, glowing shockwave rings, and dramatic anime speed lines. Use the reference images strictly as mobile suit design and MGSD cel-shaded 2D anime art style references rather than starting frames. Vibrant crisp cel-shading, fluid high-frame-rate anime animation, zero text, zero logos, zero UI, no dialogue.',
  },
  {
    id: 'battle-2',
    label: 'Wing Zero (EW) vs Barbatos Lupus Rex',
    leftCardId: 'GD05-067',
    rightCardId: 'GD05-051',
    refs: [refFor('GD05-067'), refFor('GD05-051')],
    duration: 10,
    resolution: '720p',
    prompt:
      'In a single continuous unbroken dramatic low-angle anime tracking shot with no scene cuts, an epic 2D cel-shaded Japanese mecha anime showdown beneath a glowing twilight space-colony sky filled with drifting luminous silver feathers and crimson embers. On the left, the angelic Master Grade Super Deformed white-and-blue winged mobile suit with sweeping feathered angel wings from the first reference image flares its wings wide and fires twin blazing turquoise energy beams; on the right, the ferocious white-and-blue horned wolf-king mobile suit with glowing red eye-trails and a whipping blade tail from the second reference image leaps forward smashing its colossal brutal metal mace through the plasma shockwave. Brilliant cyan energy clashes against blazing crimson sparks as the camera sweeps dynamically around both compact high-detail MGSD mecha. Use the reference images strictly as design and cel-shaded anime art style references rather than starting frames. Crisp cel-shaded 2D animation, zero text, zero logos, zero UI, no dialogue.',
  },
  {
    id: 'battle-3',
    label: 'Strike Freedom vs Sazabi',
    leftCardId: 'GD05-002',
    rightCardId: 'GD05-049',
    refs: [refFor('GD05-002'), refFor('GD05-049')],
    duration: 10,
    resolution: '720p',
    prompt:
      'In a single continuous unbroken high-speed orbital anime camera orbit with no scene cuts, a dazzling 2D cel-shaded Japanese mecha anime battle across a deep starlit nebula lit by emerald and cyan plasma streaks. On the left, the radiant Master Grade Super Deformed white-navy-and-gold winged mobile suit from the first reference image deploys glowing cyan wing dragoon pods firing synchronized blue laser beams; on the right, the colossal crimson-red heavy commander mobile suit from the second reference image unleashes glowing emerald remote funnels and charges forward swinging a blazing green beam tomahawk. Dozens of criss-crossing blue and emerald laser beams illuminate both high-detail MGSD mobile suits in a climactic burst of cel-shaded explosions and floating starlight sparks. Use the reference images strictly as design and cel-shaded anime art style references rather than starting frames. Vibrant 2D anime animation, zero text, zero logos, zero UI, no dialogue.',
  },
];

function transcodeWebMp4(inFile, outFile) {
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      inFile,
      '-an',
      '-vf',
      'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=24',
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '25',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      outFile,
    ],
    { stdio: 'inherit' }
  );
  return fs.statSync(outFile).size;
}

function updateManifest() {
  const entries = VIDEO_SPECS.map(spec => {
    const outPath = path.join(OUT_DIR, `${spec.id}.mp4`);
    let url = null;
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 16384) {
      const hash = crypto.createHash('sha1').update(fs.readFileSync(outPath)).digest('hex').slice(0, 8);
      url = `./video/${spec.id}.mp4?v=${hash}`;
    }
    return {
      id: spec.id,
      label: spec.label,
      leftCardId: spec.leftCardId,
      rightCardId: spec.rightCardId,
      url,
    };
  });
  const content = `// Auto-updated by tools/video/gen-title-videos.mjs with content-hashed MP4 URLs

export interface TitleVideoScene {
  id: string;
  label: string;
  leftCardId: string;
  rightCardId: string;
  url: string | null;
}

export const TITLE_VIDEO_SCENES: TitleVideoScene[] = ${JSON.stringify(entries, null, 2)};
`;
  fs.writeFileSync(path.resolve('src/client/titleVideos.ts'), content, 'utf8');
  console.log(`Updated src/client/titleVideos.ts (${entries.filter(e => e.url).length}/3 videos wired).`);
}

if (dryRun) {
  for (const s of VIDEO_SPECS) console.log(s.id, s.label, s.refs.map(r => `${path.basename(r)}(exists=${fs.existsSync(r)})`).join(', '));
  process.exit(0);
}

const jobs = [];
for (const spec of VIDEO_SPECS) {
  const rawOut = path.join(RAW_DIR, `${spec.id}.mp4`);
  const webOut = path.join(OUT_DIR, `${spec.id}.mp4`);
  if (!force && fs.existsSync(rawOut) && fs.statSync(rawOut).size > 50_000) {
    transcodeWebMp4(rawOut, webOut);
    continue;
  }
  jobs.push({
    prompt: spec.prompt,
    image: spec.refs,
    duration: spec.duration,
    resolution: spec.resolution,
    aspect_ratio: '16:9',
    output: rawOut,
  });
}

if (jobs.length > 0) {
  const batchFile = path.join(RAW_DIR, 'jobs.json');
  fs.writeFileSync(batchFile, JSON.stringify(jobs, null, 2), 'utf8');
  const res = spawnSync(
    'python',
    [PLUGIN_SCRIPT, '--batch', batchFile, '--concurrency', String(jobs.length), '--timeout', '600'],
    { stdio: 'inherit', env: process.env }
  );
  if (res.status !== 0) process.exit(res.status || 1);
  for (const spec of VIDEO_SPECS) {
    const rawOut = path.join(RAW_DIR, `${spec.id}.mp4`);
    const webOut = path.join(OUT_DIR, `${spec.id}.mp4`);
    if (fs.existsSync(rawOut) && fs.statSync(rawOut).size > 50_000) {
      const sz = transcodeWebMp4(rawOut, webOut);
      console.log(`[VIDEO ready] ${spec.id}.mp4 (${(sz / 1024 / 1024).toFixed(2)} MB)`);
    }
  }
}

updateManifest();
