#!/usr/bin/env node
/**
 * ElevenLabs Audio Generator & Loudness Leveller for Gundam Forge.
 * Uses @elevenlabs/elevenlabs-js:
 *  - SFX:   eleven_text_to_sound_v3 (-18 LUFS mono inside -af)
 *  - Music: music_v2_5 (forceInstrumental: true, -16 LUFS stereo)
 * Auto-re-rolls near-silent takes (< -42 LUFS or peak < -25 dBFS),
 * and updates src/audio/audio.ts AUDIO_MANIFEST with content-hashed ?v= URLs.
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
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');

const RAW_DIR = path.resolve('audio/raw-elevenlabs');
const OUT_SFX = path.resolve('public/audio/sfx');
const OUT_MUSIC = path.resolve('public/audio/music');
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(OUT_SFX, { recursive: true });
fs.mkdirSync(OUT_MUSIC, { recursive: true });

const SFX_SPEC = [
  {
    id: 'card-play',
    takes: 3,
    seconds: 1.0,
    influence: 0.45,
    prompt: 'Crisp sleeved trading card snapping sharply down onto a heavy metallic cockpit tabletop mat with a subtle mechanical servo lock click, close microphone, full volume, no music, no voices',
  },
  {
    id: 'card-draw',
    takes: 3,
    seconds: 0.8,
    influence: 0.45,
    prompt: 'Quick crisp friction whoosh of one plastic-sleeved playing card sliding swiftly off a deck, clean tabletop card draw foley, close microphone, full volume, no music, no voices',
  },
  {
    id: 'resource-lock',
    takes: 2,
    seconds: 1.2,
    influence: 0.5,
    prompt: 'High-tech mecha reactor energy cell locking into a docking bay with a crisp magnetic clack and ascending cyan power-up chime, anime sci-fi UI sound effect, full volume, no voices',
  },
  {
    id: 'pilot-link',
    takes: 2,
    seconds: 1.8,
    influence: 0.5,
    prompt: 'Iconic classic Japanese mecha anime Newtype resonance flash chime with bright crystalline harmonic shimmer, soaring synth ping, and cockpit HUD lock-on chord, crisp and full volume, no voices',
  },
  {
    id: 'beam-attack',
    takes: 3,
    seconds: 1.3,
    influence: 0.5,
    prompt: 'Classic Japanese mecha anime plasma beam rifle firing blast and sweeping glowing beam saber slash whoosh, high-energy sci-fi laser discharge, loud, full volume, no music, no voices',
  },
  {
    id: 'beam-impact',
    takes: 3,
    seconds: 1.4,
    influence: 0.5,
    prompt: 'Punchy kinetic mecha plasma blast impact against heavy titanium armor plating with crisp electrical crackle and tight sub-bass concussion thump, loud, full volume, no music, no voices',
  },
  {
    id: 'blocker-clang',
    takes: 2,
    seconds: 1.2,
    influence: 0.5,
    prompt: 'Heavy armored mecha metal shield deflecting an incoming laser beam with a resonant titanium clang and ricochet energy spark, crisp anime combat sound effect, loud, full volume, no voices',
  },
  {
    id: 'shield-break',
    takes: 2,
    seconds: 1.7,
    influence: 0.5,
    prompt: 'Glowing hexagonal energy defense barrier shattering explosively into sparkling crystalline glass shards with a dramatic sci-fi power drop burst, loud, full volume, no voices',
  },
  {
    id: 'burst-flare',
    takes: 2,
    seconds: 1.6,
    influence: 0.5,
    prompt: 'Sudden dramatic anime counter-attack electric surge flash with sharp ascending plasma chime and crisp thunderous activation snap, loud, full volume, no voices',
  },
  {
    id: 'unit-explode',
    takes: 2,
    seconds: 2.0,
    influence: 0.5,
    prompt: 'Classic Japanese mecha anime mobile suit destruction explosion with a sharp initial plasma flash crack followed by a booming resonant orbital detonation, loud, full volume, no voices',
  },
  {
    id: 'repair-chime',
    takes: 2,
    seconds: 1.4,
    influence: 0.5,
    prompt: 'Bright clean sci-fi nanobot armor repair shimmer with warm rising electronic chime and gentle mechanical seal hum, crisp anime game sound effect, full volume, no voices',
  },
  {
    id: 'turn-chime',
    takes: 2,
    seconds: 0.9,
    influence: 0.45,
    prompt: 'Crisp orbital warship cockpit tactical turn-ready double chime ping with clean metallic click, modern anime mecha strategy UI sound, full volume, no voices',
  },
];

const MUSIC_SPEC = [
  {
    id: 'title',
    durationSec: 45,
    prompt: 'Heroic classic Japanese mecha anime opening lobby theme instrumental, soaring triumphant orchestral brass and sweeping strings over crisp 90s anime synth leads, driving electric bass and energetic rock drums, inspiring space colony adventure mood, polished anime game soundtrack mix, loopable, strictly instrumental, no vocals',
  },
  {
    id: 'battle',
    durationSec: 55,
    prompt: 'High-energy Japanese mecha anime space battle theme instrumental, bold heroic brass fanfare melodies, fast driving electric guitar riffs, punchy synth bass, tight rock drums, dramatic orbital mobile suit duel excitement, polished anime OST mix, loopable, strictly instrumental, no vocals',
  },
  {
    id: 'tense',
    durationSec: 45,
    prompt: 'Intense climax final-shield Japanese mecha anime showdown battle music instrumental, urgent rapid staccato orchestral strings, dramatic heroic brass stabs, blazing twin-lead electric guitars and fast driving rock drums, high-stakes orbital duel adrenaline, strictly instrumental, no vocals',
  },
  {
    id: 'victory',
    durationSec: 18,
    prompt: 'Triumphant Japanese mecha anime mission complete victory fanfare instrumental, soaring golden brass fanfare, sparkling orchestral chimes, uplifting triumphant strings and bright synth chord resolution, strictly instrumental, no vocals',
  },
  {
    id: 'defeat',
    durationSec: 16,
    prompt: 'Solemn bittersweet Japanese mecha anime post-battle instrumental, gentle expressive piano melody over warm melancholic strings and soft ambient space synth pad, dignified closure, strictly instrumental, no vocals',
  },
];

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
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
  return { lufs, peakDb };
}

function levelAudio(inFile, outMp3, kind) {
  const raw = measureAudio(inFile);
  if (raw.lufs < -42 || raw.peakDb < -25) {
    return { ...raw, tooQuiet: true, outLufs: raw.lufs, bytes: 0 };
  }
  const filter =
    kind === 'sfx'
      ? 'aresample=48000,pan=mono|c0=0.5*c0+0.5*c1,silenceremove=start_periods=1:start_silence=0.02:start_threshold=-45dB,loudnorm=I=-18:TP=-1.5:LRA=7,alimiter=limit=0.95:level=false'
      : 'aresample=48000,loudnorm=I=-16:TP=-1.5:LRA=9,alimiter=limit=0.95:level=false';

  const tmpOut = `${outMp3}.tmp.mp3`;
  execFileSync(
    'ffmpeg',
    ['-y', '-hide_banner', '-loglevel', 'error', '-i', inFile, '-af', filter, '-c:a', 'libmp3lame', '-b:a', kind === 'sfx' ? '96k' : '128k', tmpOut],
    { stdio: 'inherit' }
  );
  fs.renameSync(tmpOut, outMp3);
  const out = measureAudio(outMp3);
  return { ...raw, outLufs: out.lufs, tooQuiet: false, bytes: fs.statSync(outMp3).size };
}

function hashFile(p) {
  return crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex').slice(0, 8);
}

function updateAudioManifest() {
  const sfxObj = {};
  for (const s of SFX_SPEC) {
    const files = [];
    for (let t = 1; t <= s.takes; t++) {
      const p = path.join(OUT_SFX, `${s.id}-${t}.mp3`);
      if (fs.existsSync(p) && fs.statSync(p).size > 512) {
        files.push(`./audio/sfx/${s.id}-${t}.mp3?v=${hashFile(p)}`);
      }
    }
    sfxObj[s.id] = files;
  }
  const musicObj = {};
  for (const m of MUSIC_SPEC) {
    const p = path.join(OUT_MUSIC, `${m.id}.mp3`);
    musicObj[m.id] = fs.existsSync(p) && fs.statSync(p).size > 2048 ? `./audio/music/${m.id}.mp3?v=${hashFile(p)}` : '';
  }

  const audioTsPath = path.resolve('src/audio/audio.ts');
  const src = fs.readFileSync(audioTsPath, 'utf8');
  const start = src.indexOf('export const AUDIO_MANIFEST: AudioManifest = {');
  const end = src.indexOf('\n};\n', start) + 3;
  if (start < 0 || end < 3) throw new Error('Could not locate AUDIO_MANIFEST in src/audio/audio.ts');
  const replacement = `export const AUDIO_MANIFEST: AudioManifest = ${JSON.stringify({ sfx: sfxObj, music: musicObj }, null, 2)};`;
  fs.writeFileSync(audioTsPath, src.slice(0, start) + replacement + src.slice(end), 'utf8');
  const totalSfx = Object.values(sfxObj).reduce((a, b) => a + b.length, 0);
  const totalMus = Object.values(musicObj).filter(Boolean).length;
  console.log(`Updated src/audio/audio.ts (${totalSfx} SFX takes + ${totalMus} music tracks wired).`);
}

if (dryRun) {
  const sfxSecs = SFX_SPEC.reduce((a, s) => a + s.seconds * s.takes, 0);
  const musSecs = MUSIC_SPEC.reduce((a, m) => a + m.durationSec, 0);
  console.log(`DRY RUN: ${SFX_SPEC.length} SFX (${sfxSecs.toFixed(1)}s ~${Math.ceil(sfxSecs * 10)} cr) + ${MUSIC_SPEC.length} music (${musSecs}s ~${Math.ceil(musSecs * 12.5)} cr) = ~${Math.ceil(sfxSecs * 10 + musSecs * 12.5)} cr`);
  process.exit(0);
}

if (!process.env.ELEVENLABS_API_KEY) {
  console.error('Missing ELEVENLABS_API_KEY in .env');
  process.exit(1);
}

const API_KEY = process.env.ELEVENLABS_API_KEY;

async function generateSfx(text, durationSeconds, promptInfluence) {
  for (const modelId of ['eleven_text_to_sound_v3', 'eleven_text_to_sound_v2']) {
    const resp = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
      method: 'POST',
      headers: {
        'xi-api-key': API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        model_id: modelId,
        duration_seconds: durationSeconds,
        prompt_influence: promptInfluence,
      }),
    });
    if (resp.ok) {
      return { buf: Buffer.from(await resp.arrayBuffer()), modelId };
    }
    if (resp.status !== 400 && resp.status !== 422) {
      throw new Error(`ElevenLabs SFX HTTP ${resp.status}: ${await resp.text()}`);
    }
  }
  throw new Error('All SFX models failed');
}

async function generateMusic(prompt, durationSec) {
  for (const modelId of ['music_v2_5', 'music_v2', 'music_v1']) {
    const resp = await fetch('https://api.elevenlabs.io/v1/music', {
      method: 'POST',
      headers: {
        'xi-api-key': API_KEY,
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
      return { buf: Buffer.from(await resp.arrayBuffer()), modelId };
    }
    if (resp.status !== 400 && resp.status !== 422) {
      throw new Error(`ElevenLabs Music HTTP ${resp.status}: ${await resp.text()}`);
    }
  }
  throw new Error('All Music models failed');
}

for (const s of SFX_SPEC) {
  for (let t = 1; t <= s.takes; t++) {
    const outPath = path.join(OUT_SFX, `${s.id}-${t}.mp3`);
    const rawPath = path.join(RAW_DIR, `${s.id}-${t}.mp3`);
    if (!force && fs.existsSync(outPath) && fs.statSync(outPath).size > 512) {
      console.log(`[SFX cached] ${s.id}-${t}`);
      continue;
    }
    const inf = Math.min(0.85, Math.max(0.25, s.influence + (t - 2) * 0.08));
    let res = await generateSfx(s.prompt, s.seconds, inf);
    fs.writeFileSync(rawPath, res.buf);
    let m = levelAudio(rawPath, outPath, 'sfx');
    if (m.tooQuiet) {
      console.log(`  [re-roll] ${s.id}-${t} quiet (${m.lufs.toFixed(1)} LUFS)`);
      res = await generateSfx(`${s.prompt}, loud, close to microphone, strong punch`, s.seconds, 0.55);
      fs.writeFileSync(rawPath, res.buf);
      m = levelAudio(rawPath, outPath, 'sfx');
    }
    console.log(`[SFX ok] ${s.id}-${t} (${res.modelId}) -> ${m.outLufs.toFixed(1)} LUFS`);
  }
}

for (const mSpec of MUSIC_SPEC) {
  const outPath = path.join(OUT_MUSIC, `${mSpec.id}.mp3`);
  const rawPath = path.join(RAW_DIR, `${mSpec.id}.mp3`);
  if (!force && fs.existsSync(outPath) && fs.statSync(outPath).size > 2048) {
    console.log(`[MUSIC cached] ${mSpec.id}`);
    continue;
  }
  const res = await generateMusic(mSpec.prompt, mSpec.durationSec);
  fs.writeFileSync(rawPath, res.buf);
  const lvl = levelAudio(rawPath, outPath, 'music');
  console.log(`[MUSIC ok] ${mSpec.id} (${res.modelId}, ${mSpec.durationSec}s) -> ${lvl.outLufs.toFixed(1)} LUFS (${(lvl.bytes / 1024).toFixed(0)} KB)`);
}

updateAudioManifest();
