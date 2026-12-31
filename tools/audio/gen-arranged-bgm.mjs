#!/usr/bin/env node
/**
 * Arranged Gundam-Era Instrumental BGM Generator & Loop/Crossfade Masterer.
 * Generates 8 ~60-second strictly instrumental anime mecha arrangements using ElevenLabs music_v2_5
 * (with automatic Gemini Lyria 4 fallback if ElevenLabs quota runs low), trims dead air,
 * masters every track to uniform -16 LUFS stereo (48 kHz, 128 kbps MP3) with clean loop-ready edges,
 * verifies audio quality (duration, LUFS, peak, no clipping/silence), and emits src/audio/bgmManifest.ts.
 *
 * Usage:
 *   node tools/audio/gen-arranged-bgm.mjs             # Generate all missing tracks
 *   node tools/audio/gen-arranged-bgm.mjs --only=just-communication
 *   node tools/audio/gen-arranged-bgm.mjs --force     # Regenerate all tracks
 *   node tools/audio/gen-arranged-bgm.mjs --manifest-only
 */
import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

dns.setDefaultResultOrder('ipv4first');

const envPath = path.resolve('.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const args = process.argv.slice(2);
const force = args.includes('--force');
const manifestOnly = args.includes('--manifest-only');
const onlyArg = args.find(a => a.startsWith('--only='))?.slice('--only='.length) ?? null;

const RAW_DIR = path.resolve('audio/raw-arranged');
const OUT_DIR = path.resolve('public/audio/music/arranged');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

export const ARRANGED_BGM_SPECS = [
  {
    id: 'just-communication',
    title: 'Orbital Communication',
    era: 'Wing Era • 90s Eurobeat Synth-Pop',
    inspiredBy: 'Just Communication',
    bpm: 134,
    key: 'A minor',
    durationSec: 60,
    prompt:
      'High-energy 1995 Japanese mecha anime opening instrumental arrangement in A minor at 134 BPM, dazzling 90s eurobeat synth-pop lead melody with bright FM brass synth hooks, driving octave synth bass arpeggios, crisp four-on-the-floor electronic dance-rock drums with gated snare, soaring triumphant chorus riff, tight electric guitar rhythm accents, continuous steady groove from first beat to last beat for seamless looping and DJ crossfading, polished studio OST mix, strictly instrumental, no vocals, no singing, no fade-out',
  },
  {
    id: 'tracer',
    title: 'Atmospheric Tracer',
    era: "Hathaway's Flash • Hybrid Electro-Orchestral",
    inspiredBy: 'Tracer',
    bpm: 128,
    key: 'D minor',
    durationSec: 60,
    prompt:
      'Sleek modern cinematic Japanese mecha anime battle thriller instrumental arrangement in D minor at 128 BPM, urgent pulsing dark sub-bass synth ostinato, razor-sharp staccato strings, dramatic soaring French horn and brass swells, punchy syncopated electronic breakbeats layered with heavy rock drums, emotional anthemic distorted guitar and synth lead climax, continuous steady driving momentum from start to finish for seamless looping and crossfading, polished high-budget anime OST mix, strictly instrumental, no vocals, no singing, no fade-out',
  },
  {
    id: 'tobe-gundam',
    title: 'Fly! White Base',
    era: 'UC 0079 • Classic Heroic Brass & Funk-Rock',
    inspiredBy: 'Tobe! Gundam',
    bpm: 132,
    key: 'C minor',
    durationSec: 60,
    prompt:
      'Heroic classic late-1970s Japanese super-robot mecha anime orchestral-funk battle instrumental arrangement in C minor at 132 BPM, bold triumphant trumpet and horn section fanfare melody, tight groovy slap-style electric bassline, crisp punching retro brass stabs, energetic snare-march rock drumming with bright hi-hat groove, sweeping vintage analog strings and heroic call-and-response melody, steady upbeat energy from first bar to last bar for seamless looping and crossfading, warm remastered studio OST sound, strictly instrumental, no vocals, no singing, no fade-out',
  },
  {
    id: 'plazma',
    title: 'Kira-Kira Plazma',
    era: 'GQuuuuuuX • Hyper-Modern Electro-Rock',
    inspiredBy: 'Plazma',
    bpm: 136,
    key: 'E minor',
    durationSec: 60,
    prompt:
      'Infectious ultra-modern 2025 Japanese sci-fi anime opening electro-rock instrumental arrangement in E minor at 136 BPM, sparkling neon hyperpop synth plucks, fast bouncy syncopated electric and synth bassline, crisp kinetic electronic percussion fused with punchy live pop-rock drums, catchy soaring futuristic lead synth melody with dazzling space-age chord progressions, steady electric groove from start to finish for seamless looping and crossfading, glossy modern J-pop rock OST production, strictly instrumental, no vocals, no singing, no fade-out',
  },
  {
    id: 'unicorn-anthem',
    title: 'Beast of Possibility',
    era: 'Gundam Unicorn • Symphonic Brass Anthem',
    inspiredBy: 'Unicorn / Mobile Suit',
    bpm: 126,
    key: 'D minor',
    durationSec: 60,
    prompt:
      'Majestic sweeping Japanese space-opera mecha anime symphonic battle instrumental arrangement in D minor at 126 BPM, driving rhythmic cello and viola ostinato, monumental heroic brass fanfare on French horns and trumpets, shimmering crystalline piano arpeggios, thunderous cinematic percussion fused with crisp rock drums, soaring emotional heroic string theme, steady continuous orchestral drive from start to finish for seamless looping and crossfading, lush modern anime soundtrack mix, strictly instrumental, no vocals, no choir lyrics, no fade-out',
  },
  {
    id: 'phase-shift-invoke',
    title: 'Phase-Shift Invoke',
    era: 'Gundam SEED • Early-2000s Digital J-Rock',
    inspiredBy: 'Invoke / Meteor',
    bpm: 136,
    key: 'A minor',
    durationSec: 60,
    prompt:
      'Blazing early-2000s Japanese mecha anime digital J-rock opening instrumental arrangement in A minor at 136 BPM, razor-sharp distorted twin electric guitar riffs, glittering rapid trance-synth arpeggios, soaring heroic guitar-and-synth unison lead melody, fast driving rock drums with tight snare fills, electrifying orbital mobile suit duel momentum, continuous high-energy groove from first beat to last beat for seamless looping and crossfading, crisp anime soundtrack mix, strictly instrumental, no vocals, no singing, no fade-out',
  },
  {
    id: 'iron-flag',
    title: 'Iron Flag of Mars',
    era: 'Iron-Blooded Orphans • Gritty Brass-Rock',
    inspiredBy: 'Raise Your Flag / IBO',
    bpm: 134,
    key: 'E minor',
    durationSec: 60,
    prompt:
      'Fierce gritty Japanese mecha anime battle rock-orchestral instrumental arrangement in E minor at 134 BPM, raw chugging distorted electric guitars, driving punchy bass, passionate Spanish acoustic guitar flourishes and soaring solo violin counter-melody, bold low brass accents, pounding anthemic battle rock drums, defiant triumphant chorus riff, continuous relentless groove from start to finish for seamless looping and crossfading, punchy anime OST mix, strictly instrumental, no vocals, no singing, no fade-out',
  },
  {
    id: 'permet-blessing',
    title: 'Permet Blessing',
    era: 'Witch from Mercury • Piano Electro-Rock',
    inspiredBy: 'The Blessing (Shukufuku)',
    bpm: 136,
    key: 'A minor',
    durationSec: 60,
    prompt:
      'Vibrant modern Japanese anime opening piano electro-rock instrumental arrangement in A minor and C major at 136 BPM, sparkling rapid virtuosic acoustic piano riffs, crisp funky bassline, bright shimmering synth leads, uplifting soaring heroic chorus hook, tight energetic pop-rock drums with crisp electronic fills, futuristic space academy duel excitement, steady continuous danceable energy from first beat to last beat for seamless looping and crossfading, crystal-clear modern anime OST mix, strictly instrumental, no vocals, no singing, no fade-out',
  },
];

function probeDuration(filePath) {
  const res = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8' }
  );
  const v = Number(String(res.stdout || '').trim());
  return Number.isFinite(v) ? v : 0;
}

function measureAudio(filePath) {
  const lufsRes = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-i', filePath, '-af', 'aresample=48000,ebur128=framelog=quiet', '-f', 'null', '-'],
    { encoding: 'utf8' }
  );
  const lufsMatches = [...String(lufsRes.stderr || '').matchAll(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/g)];
  const lufs = lufsMatches.length > 0 ? Number(lufsMatches[lufsMatches.length - 1][1]) : -70;
  const volRes = spawnSync('ffmpeg', ['-hide_banner', '-i', filePath, '-af', 'volumedetect', '-f', 'null', '-'], {
    encoding: 'utf8',
  });
  const peakMatch = String(volRes.stderr || '').match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
  const peakDb = peakMatch ? Number(peakMatch[1]) : -90;
  return { lufs, peakDb, duration: probeDuration(filePath) };
}

/**
 * Master a raw music track to uniform -16 LUFS stereo 48kHz MP3, stripping leading/trailing dead air
 * and applying ultra-clean 25ms edge micro-fades so Web Audio looping and crossfading have zero clicks.
 */
function masterTrack(inFile, outMp3) {
  const raw = measureAudio(inFile);
  if (raw.lufs < -42 || raw.peakDb < -25 || raw.duration < 25) {
    return { ...raw, failed: true, outLufs: raw.lufs, outDuration: 0, bytes: 0 };
  }

  // Pass 1: Trim leading/trailing silence (< -42dB) and normalize loudness to -16 LUFS
  const tmpTrim = `${outMp3}.trim.wav`;
  const trimFilter = [
    'aresample=48000',
    'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-42dB',
    'areverse',
    'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-42dB',
    'areverse',
    'loudnorm=I=-16:TP=-1.5:LRA=8',
    'alimiter=limit=0.95:level=false',
  ].join(',');

  execFileSync(
    'ffmpeg',
    ['-y', '-hide_banner', '-loglevel', 'error', '-i', inFile, '-af', trimFilter, '-c:a', 'pcm_s16le', tmpTrim],
    { stdio: 'inherit' }
  );

  // Pass 2: Cap cleanly to ~60s max if longer, apply subtle 25ms edge micro-ramps to prevent clicks, encode 128k stereo MP3
  const trimmedDur = probeDuration(tmpTrim);
  const targetDur = Math.min(trimmedDur, 62.0);
  const fadeOutStart = Math.max(0.5, targetDur - 0.03);
  const edgeFilter = `atrim=0:${targetDur.toFixed(3)},afade=t=in:st=0:d=0.025,afade=t=out:st=${fadeOutStart.toFixed(3)}:d=0.03`;

  const tmpOut = `${outMp3}.tmp.mp3`;
  execFileSync(
    'ffmpeg',
    ['-y', '-hide_banner', '-loglevel', 'error', '-i', tmpTrim, '-af', edgeFilter, '-c:a', 'libmp3lame', '-b:a', '128k', tmpOut],
    { stdio: 'inherit' }
  );
  fs.unlinkSync(tmpTrim);
  fs.renameSync(tmpOut, outMp3);

  const out = measureAudio(outMp3);
  return {
    ...raw,
    failed: false,
    outLufs: out.lufs,
    outPeakDb: out.peakDb,
    outDuration: out.duration,
    bytes: fs.statSync(outMp3).size,
  };
}

function hashFile(p) {
  return crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex').slice(0, 8);
}

async function checkElevenLabsRemaining() {
  if (!process.env.ELEVENLABS_API_KEY) return 0;
  try {
    const r = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
      headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY },
    });
    if (!r.ok) return 0;
    const d = await r.json();
    return Math.max(0, (d.character_limit || 0) - (d.character_count || 0));
  } catch {
    return 0;
  }
}

async function generateWithElevenLabs(prompt, durationSec) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error('Missing ELEVENLABS_API_KEY');
  for (const modelId of ['music_v2_5', 'music_v2', 'music_v1']) {
    const resp = await fetch('https://api.elevenlabs.io/v1/music', {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt,
        music_length_ms: durationSec * 1000,
        force_instrumental: true,
        model_id: modelId,
      }),
    });
    if (resp.ok) {
      return { buf: Buffer.from(await resp.arrayBuffer()), provider: `elevenlabs:${modelId}`, ext: 'mp3' };
    }
    const errText = await resp.text();
    if (resp.status !== 400 && resp.status !== 422) {
      throw new Error(`ElevenLabs HTTP ${resp.status}: ${errText}`);
    }
  }
  throw new Error('All ElevenLabs music models failed');
}

function generateWithLyria4(prompt, outRawPath) {
  // Uses Python google-genai (v1beta) with lyria-4 when ElevenLabs quota is insufficient
  const py = `
import os, base64, sys
from google import genai
client = genai.Client(api_key=os.environ["GEMINI_API_KEY"], http_options={"api_version": "v1beta", "timeout": 300_000})
interaction = client.interactions.create(
    model="lyria-4",
    input=sys.argv[1],
    response_format={"type": "audio", "mime_type": "audio/mpeg"},
)
audio = interaction.output_audio
if not audio or not audio.data:
    raise RuntimeError("No output_audio returned from lyria-4")
raw = audio.data if isinstance(audio.data, bytes) else base64.b64decode(audio.data)
with open(sys.argv[2], "wb") as f:
    f.write(raw)
print("OK", len(raw))
`;
  const res = spawnSync('python', ['-c', py, prompt, outRawPath], {
    encoding: 'utf8',
    env: process.env,
    timeout: 320_000,
  });
  if (res.status !== 0) {
    throw new Error(`Lyria 4 failed: ${res.stderr || res.stdout}`);
  }
  return { provider: 'gemini:lyria-4' };
}

function writeManifest() {
  const tracks = [];
  for (const spec of ARRANGED_BGM_SPECS) {
    const outPath = path.join(OUT_DIR, `${spec.id}.mp3`);
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 4096) continue;
    const dur = Math.round(probeDuration(outPath));
    tracks.push({
      id: spec.id,
      title: spec.title,
      era: spec.era,
      inspiredBy: spec.inspiredBy,
      bpm: spec.bpm,
      durationSec: dur,
      url: `./audio/music/arranged/${spec.id}.mp3?v=${hashFile(outPath)}`,
    });
  }

  const ts = `// Auto-generated by tools/audio/gen-arranged-bgm.mjs — DO NOT EDIT MANUALLY
export interface ArrangedBgmTrack {
  id: string;
  title: string;
  era: string;
  inspiredBy: string;
  bpm: number;
  durationSec: number;
  url: string;
}

export const ARRANGED_BGM_TRACKS: ArrangedBgmTrack[] = ${JSON.stringify(tracks, null, 2)};
`;
  fs.writeFileSync(path.resolve('src/audio/bgmManifest.ts'), ts, 'utf8');
  console.log(`Updated src/audio/bgmManifest.ts (${tracks.length}/${ARRANGED_BGM_SPECS.length} tracks wired).`);
}

if (manifestOnly) {
  writeManifest();
  process.exit(0);
}

const targets = onlyArg ? ARRANGED_BGM_SPECS.filter(s => s.id === onlyArg) : ARRANGED_BGM_SPECS;
if (targets.length === 0) {
  console.error(`Unknown --only target: ${onlyArg}`);
  process.exit(1);
}

for (const spec of targets) {
  const outPath = path.join(OUT_DIR, `${spec.id}.mp3`);
  const rawPath = path.join(RAW_DIR, `${spec.id}.mp3`);

  if (!force && fs.existsSync(outPath) && fs.statSync(outPath).size > 4096) {
    const m = measureAudio(outPath);
    console.log(`[CACHED] ${spec.id} (${m.duration.toFixed(1)}s, ${m.lufs.toFixed(1)} LUFS, ${(fs.statSync(outPath).size / 1024).toFixed(0)} KB)`);
    continue;
  }

  const beforeCredits = await checkElevenLabsRemaining();
  console.log(`[GEN] ${spec.id} — "${spec.title}" (${spec.durationSec}s, ${spec.bpm} BPM) [ElevenLabs remaining: ${beforeCredits}]`);

  let provider = '';
  try {
    if (beforeCredits >= 900) {
      const res = await generateWithElevenLabs(spec.prompt, spec.durationSec);
      fs.writeFileSync(rawPath, res.buf);
      provider = res.provider;
    } else {
      throw new Error(`Low ElevenLabs balance (${beforeCredits}), switching to Lyria 4`);
    }
  } catch (err) {
    console.log(`  [FALLBACK -> Lyria 4] ${err.message}`);
    const res = generateWithLyria4(`${spec.prompt}. Keep total length around 60 seconds.`, rawPath);
    provider = res.provider;
  }

  const lvl = masterTrack(rawPath, outPath);
  if (lvl.failed) {
    throw new Error(`Master failed for ${spec.id}: dur=${lvl.duration}s lufs=${lvl.lufs}`);
  }
  const afterCredits = await checkElevenLabsRemaining();
  const delta = beforeCredits > 0 ? beforeCredits - afterCredits : 0;
  console.log(
    `[OK] ${spec.id} (${provider}) -> ${lvl.outDuration.toFixed(1)}s | ${lvl.outLufs.toFixed(1)} LUFS | peak ${lvl.outPeakDb.toFixed(1)} dB | ${(lvl.bytes / 1024).toFixed(0)} KB${delta > 0 ? ` | -${delta} ElevenLabs cr (left: ${afterCredits})` : ''}`
  );
}

writeManifest();
