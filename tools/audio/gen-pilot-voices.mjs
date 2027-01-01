#!/usr/bin/env node
/**
 * Local RTX 5080 Japanese Pilot Voiceover Generator (Audio Studio · VoxCPM2 48 kHz).
 * Generates all 60 Gundam pilots (474 deploy, link, and rival clash lines) using
 * design-once-then-clone per pilot, masters to crisp -15 LUFS mono 64 kbps MP3,
 * and writes content-hashed URLs to src/data/pilotVoiceManifest.ts + audition room HTML.
 *
 * Usage:
 *   node tools/audio/gen-pilot-voices.mjs [--only=heero-yuy,char-aznable] [--force] [--manifest-only]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const BASE = 'http://127.0.0.1:7890';
const SCRIPTS_PATH = path.resolve('tools/audio/pilot-voice-scripts.json');
const ANCHOR_DIR = path.resolve('audio/raw-voices/anchors');
const TMP_DIR = path.resolve('audio/raw-voices/tmp');
const OUT_DIR = path.resolve('public/audio/voices');
const MANIFEST_PATH = path.resolve('src/data/pilotVoiceManifest.ts');
const CAST_AUDITION_PATH = path.resolve('public/voice-poc/index.html');

fs.mkdirSync(ANCHOR_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const MANIFEST_ONLY = args.includes('--manifest-only');
const onlyArg = args.find((a) => a.startsWith('--only='));
const ONLY = onlyArg ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean)) : null;

const pilots = JSON.parse(fs.readFileSync(SCRIPTS_PATH, 'utf8'));

function hashSeed(str) {
  const h = crypto.createHash('sha256').update(str).digest();
  return h.readUInt32BE(0) % 1000000 + 1000;
}

function sha1Short(filePath) {
  return crypto.createHash('sha1').update(fs.readFileSync(filePath)).digest('hex').slice(0, 8);
}

async function api(p, opts = {}) {
  const r = await fetch(BASE + p, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  if (!r.ok) throw new Error(`${p} -> ${r.status}: ${await r.text()}`);
  return r.json();
}

async function runVoice(payload) {
  const job = await api('/api/jobs', { method: 'POST', body: JSON.stringify(payload) });
  for (;;) {
    await new Promise((r) => setTimeout(r, 900));
    const st = await api(`/api/jobs/${job.id}`);
    if (st.status === 'done') {
      const wavRes = await fetch(`${BASE}/files/${job.id}/voice.wav`);
      if (!wavRes.ok) throw new Error(`download failed ${wavRes.status}`);
      return { id: job.id, seconds: st.seconds, buf: Buffer.from(await wavRes.arrayBuffer()) };
    }
    if (st.status === 'failed' || st.status === 'cancelled') {
      throw new Error(`Job ${job.id} ${st.status}: ${st.error}\n${(st.log || []).slice(-8).join('\n')}`);
    }
  }
}

function masterVoiceMp3(wavPath, outMp3) {
  execFileSync('ffmpeg', [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    wavPath,
    '-ac',
    '1',
    '-ar',
    '44100',
    '-af',
    'silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse,highpass=f=120,equalizer=f=2400:width_type=o:width=1.4:g=2.2,loudnorm=I=-15:TP=-1.5:LRA=9',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '64k',
    outMp3,
  ]);
}

if (!MANIFEST_ONLY) {
  await api('/api/settings', { method: 'POST', body: JSON.stringify({ freeAfter: false }) });
  const batchStart = Date.now();
  let generated = 0;
  let skipped = 0;
  let failed = 0;

  try {
    for (let pIdx = 0; pIdx < pilots.length; pIdx++) {
      const pilot = pilots[pIdx];
      if (ONLY && !ONLY.has(pilot.pilotSlug)) continue;

      const anchorLine =
        pilot.lines.find((l) => l.id === pilot.anchorLineId) ?? pilot.lines[0];
      const anchorWavPath = path.join(ANCHOR_DIR, `${pilot.pilotSlug}.wav`);
      const anchorMp3Path = path.join(OUT_DIR, `${anchorLine.id}.mp3`);

      const needsAnyLine = pilot.lines.some((l) => {
        const mp3 = path.join(OUT_DIR, `${l.id}.mp3`);
        return FORCE || !fs.existsSync(mp3) || fs.statSync(mp3).size < 4000;
      });
      if (!needsAnyLine) {
        skipped += pilot.lines.length;
        continue;
      }

      // 1. Anchor Voice Design (generated once per pilot, cached on disk for future re-rolls/clones)
      if (FORCE || !fs.existsSync(anchorWavPath) || fs.statSync(anchorWavPath).size < 8000) {
        const t0 = Date.now();
        const res = await runVoice({
          mode: 'voice',
          model: 'voxcpm2',
          text: anchorLine.jp,
          language: 'auto',
          instruct: pilot.designInstruct,
          seed: pilot.anchorSeed ?? hashSeed(`anchor:${pilot.pilotSlug}`),
        });
        fs.writeFileSync(anchorWavPath, res.buf);
        masterVoiceMp3(anchorWavPath, anchorMp3Path);
        generated++;
        console.log(
          `[${pIdx + 1}/${pilots.length} ANCHOR] ${pilot.pilotName} -> ${anchorLine.id}.mp3 (${res.seconds?.toFixed?.(2) ?? '?'}s, ${((Date.now() - t0) / 1000).toFixed(1)}s)`
        );
      } else if (!fs.existsSync(anchorMp3Path) || fs.statSync(anchorMp3Path).size < 4000) {
        masterVoiceMp3(anchorWavPath, anchorMp3Path);
        generated++;
      } else {
        skipped++;
      }

      const anchorDataUrl = `data:audio/wav;base64,${fs.readFileSync(anchorWavPath).toString('base64')}`;

      // 2. Remaining lines cloned from pilot's own synthetic Anchor WAV + line-specific delivery cue
      for (const line of pilot.lines) {
        if (line.id === anchorLine.id) continue;
        const outMp3 = path.join(OUT_DIR, `${line.id}.mp3`);
        if (!FORCE && fs.existsSync(outMp3) && fs.statSync(outMp3).size >= 4000) {
          skipped++;
          continue;
        }
        const t0 = Date.now();
        let ok = false;
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const res = await runVoice({
              mode: 'voice',
              model: 'voxcpm2',
              text: line.jp,
              language: 'auto',
              ref: anchorDataUrl,
              instruct: line.delivery || pilot.defaultCloneInstruct || 'clear expressive anime pilot voice',
              seed: attempt === 1 && line.seed != null ? line.seed : hashSeed(`${line.id}:v${attempt}`),
            });
            const tmpWav = path.join(TMP_DIR, `${line.id}.wav`);
            fs.writeFileSync(tmpWav, res.buf);
            masterVoiceMp3(tmpWav, outMp3);
            fs.unlinkSync(tmpWav);
            generated++;
            ok = true;
            if (generated % 15 === 0 || line === pilot.lines[pilot.lines.length - 1]) {
              const mins = ((Date.now() - batchStart) / 60000).toFixed(1);
              console.log(
                `  [${pIdx + 1}/${pilots.length}] ${line.id} (${res.seconds?.toFixed?.(2) ?? '?'}s, ${((Date.now() - t0) / 1000).toFixed(1)}s) | total gen=${generated} skip=${skipped} elapsed=${mins}m`
              );
            }
            break;
          } catch (err) {
            console.warn(`  [RETRY ${attempt}] ${line.id}: ${err.message}`);
            await new Promise((r) => setTimeout(r, 2000));
          }
        }
        if (!ok) failed++;
      }
    }
  } finally {
    await api('/api/settings', { method: 'POST', body: JSON.stringify({ freeAfter: true }) }).catch(() => {});
    await api('/api/backend/free', { method: 'POST' }).catch(() => {});
  }
  console.log(`Batch finished: generated=${generated}, skipped=${skipped}, failed=${failed}, elapsed=${((Date.now() - batchStart) / 60000).toFixed(1)}m`);
}

// Build content-hashed src/data/pilotVoiceManifest.ts
const voiceMap = {};
let wired = 0;
let totalBytes = 0;

for (const pilot of pilots) {
  for (const line of pilot.lines) {
    const mp3 = path.join(OUT_DIR, `${line.id}.mp3`);
    if (fs.existsSync(mp3) && fs.statSync(mp3).size >= 4000) {
      const h = sha1Short(mp3);
      const key = `${pilot.pilotName}|${line.en}`;
      voiceMap[key] = `./audio/voices/${line.id}.mp3?v=${h}`;
      totalBytes += fs.statSync(mp3).size;
      wired++;
    }
  }
}

const sortedMap = Object.fromEntries(Object.entries(voiceMap).sort(([a], [b]) => a.localeCompare(b)));
const ts = `// Auto-generated by tools/audio/gen-pilot-voices.mjs — Japanese Pilot Voiceover Manifest (VoxCPM2 48kHz -> 64kbps mono MP3)

export const PILOT_VOICE_URLS: Record<string, string> = ${JSON.stringify(sortedMap, null, 2)};

export function getPilotVoiceUrl(pilotName: string, lineText: string): string | undefined {
  return PILOT_VOICE_URLS[\`${'${pilotName}|${lineText}'}\`];
}
`;
fs.writeFileSync(MANIFEST_PATH, ts, 'utf8');

// Also write full 60-Pilot Cast Audition Room to public/voice-poc/index.html for easy tuning!
const auditionRows = pilots
  .map((p) => {
    const items = p.lines
      .map((l) => {
        const url = voiceMap[`${p.pilotName}|${l.en}`];
        if (!url) return '';
        const rel = '../' + url.replace(/^\.\//, '');
        return `<div class="line"><div class="meta">${l.kind} · <code>${l.id}</code></div><div class="jp">${l.jp}</div><div class="en">${l.en}</div><audio controls preload="none" src="${rel}"></audio></div>`;
      })
      .filter(Boolean)
      .join('');
    return `<details class="pilot" data-name="${p.pilotName.toLowerCase()} ${p.series.toLowerCase()}"><summary><strong>${p.pilotName}</strong> <span class="tag">${p.series}</span> <span class="cnt">${p.lines.length} lines</span></summary><div class="prompt"><em>Voice design:</em> ${p.designInstruct}</div>${items}</details>`;
  })
  .join('\n');

const auditionHtml = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Gundam Forge — Full 60-Pilot Japanese Voice Cast Audition</title>
<style>
  *{box-sizing:border-box}body{margin:0;padding:18px;background:#090d18;color:#eaf0ff;font-family:system-ui,-apple-system,sans-serif}
  header{max-width:1100px;margin:0 auto 16px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}
  h1{margin:0;color:#f6c744;font-size:21px}p.sub{margin:4px 0 0;color:#9eb0d1;font-size:13px}
  a.back{padding:8px 14px;border-radius:8px;background:#192746;border:1px solid #35528a;color:#eaf0ff;text-decoration:none;font-size:13px;font-weight:600}
  .bar{max-width:1100px;margin:0 auto 14px;display:flex;gap:10px}
  input{flex:1;padding:10px 14px;border-radius:8px;border:1px solid #35528a;background:#111a2e;color:#fff;font-size:14px}
  main{max-width:1100px;margin:0 auto;display:grid;gap:10px}
  details.pilot{background:#111a2e;border:1px solid #24365c;border-radius:10px;padding:10px 14px}
  summary{cursor:pointer;list-style:none;display:flex;flex-wrap:wrap;align-items:center;gap:10px;font-size:15px}
  summary .tag{font-size:11px;color:#f6c744;font-weight:700;letter-spacing:.06em}
  summary .cnt{margin-left:auto;font-size:12px;color:#9eb0d1}
  .prompt{margin:8px 0 10px;font-size:12px;color:#8fa6cc;background:#0b1222;padding:6px 10px;border-radius:6px}
  .line{background:#0b1222;border:1px solid #1e2e4f;border-radius:8px;padding:8px 10px;margin-bottom:8px}
  .meta{font-size:11px;color:#7aa7ff;text-transform:uppercase;margin-bottom:2px}
  .jp{font-size:14px;font-weight:700;color:#fff}.en{font-size:12px;color:#9eb0d1;margin-bottom:6px}
  audio{width:100%;height:34px}
</style>
</head>
<body>
<header>
  <div>
    <h1>Gundam Forge — Full 60-Pilot Japanese Voice Cast (${wired} Lines)</h1>
    <p class="sub">Local RTX 5080 VoxCPM2 voices. Search any pilot or series below to audition &amp; flag anyone you want tuned.</p>
  </div>
  <a class="back" href="../">← Back to Gundam Forge</a>
</header>
<div class="bar"><input id="q" placeholder="Filter by pilot or series (e.g. Char, Heero, Amuro, Suletta, SEED, Unicorn)..." /></div>
<main id="list">${auditionRows}</main>
<script>
const q = document.getElementById('q');
q.addEventListener('input', () => {
  const v = q.value.trim().toLowerCase();
  for (const el of document.querySelectorAll('details.pilot')) {
    el.style.display = !v || el.dataset.name.includes(v) ? '' : 'none';
  }
});
</script>
</body>
</html>`;
fs.mkdirSync(path.dirname(CAST_AUDITION_PATH), { recursive: true });
fs.writeFileSync(CAST_AUDITION_PATH, auditionHtml, 'utf8');

console.log(`Manifest wired: ${wired} voice lines (${(totalBytes / 1024 / 1024).toFixed(2)} MB) -> src/data/pilotVoiceManifest.ts & public/voice-poc/index.html`);
