// Audio Director for Gundam Forge (Rules 9, 34, 35)
// Single AudioContext with iOS Safari gesture unlock, multi-take non-repeating SFX,
// and escalating mecha battle music tracks. Populated with content-hashed ElevenLabs MP3s in M6.
import type { LogEvent } from '../engine/types.ts';

export type SfxKind =
  | 'card-play'
  | 'card-draw'
  | 'resource-lock'
  | 'pilot-link'
  | 'beam-attack'
  | 'beam-impact'
  | 'blocker-clang'
  | 'shield-break'
  | 'burst-flare'
  | 'unit-explode'
  | 'repair-chime'
  | 'turn-chime';

export type MusicTrackId = 'title' | 'battle' | 'tense' | 'victory' | 'defeat';

export interface AudioManifest {
  sfx: Record<SfxKind, string[]>;
  music: Record<MusicTrackId, string>;
}

// Populated by tools/audio/gen-elevenlabs.mjs with content-hashed URLs
export const AUDIO_MANIFEST: AudioManifest = {
  "sfx": {
    "card-play": [
      "./audio/sfx/card-play-1.mp3?v=ec799d1c",
      "./audio/sfx/card-play-2.mp3?v=f8607d6d",
      "./audio/sfx/card-play-3.mp3?v=ee163764"
    ],
    "card-draw": [
      "./audio/sfx/card-draw-1.mp3?v=f97a64d9",
      "./audio/sfx/card-draw-2.mp3?v=66b56172",
      "./audio/sfx/card-draw-3.mp3?v=0552ccf9"
    ],
    "resource-lock": [
      "./audio/sfx/resource-lock-1.mp3?v=5da1a5a3",
      "./audio/sfx/resource-lock-2.mp3?v=f9df3642"
    ],
    "pilot-link": [
      "./audio/sfx/pilot-link-1.mp3?v=75e05dea",
      "./audio/sfx/pilot-link-2.mp3?v=4d8010c6"
    ],
    "beam-attack": [
      "./audio/sfx/beam-attack-1.mp3?v=7d86834b",
      "./audio/sfx/beam-attack-2.mp3?v=d1773af2",
      "./audio/sfx/beam-attack-3.mp3?v=c5211eaa"
    ],
    "beam-impact": [
      "./audio/sfx/beam-impact-1.mp3?v=56108d0f",
      "./audio/sfx/beam-impact-2.mp3?v=cc8a014e",
      "./audio/sfx/beam-impact-3.mp3?v=8946113a"
    ],
    "blocker-clang": [
      "./audio/sfx/blocker-clang-1.mp3?v=28747d80",
      "./audio/sfx/blocker-clang-2.mp3?v=6ca300fc"
    ],
    "shield-break": [
      "./audio/sfx/shield-break-1.mp3?v=63c91c22",
      "./audio/sfx/shield-break-2.mp3?v=c53750ff"
    ],
    "burst-flare": [
      "./audio/sfx/burst-flare-1.mp3?v=f424175c",
      "./audio/sfx/burst-flare-2.mp3?v=c7d500a8"
    ],
    "unit-explode": [
      "./audio/sfx/unit-explode-1.mp3?v=7d715597",
      "./audio/sfx/unit-explode-2.mp3?v=f06788c7"
    ],
    "repair-chime": [
      "./audio/sfx/repair-chime-1.mp3?v=c4a63d0f",
      "./audio/sfx/repair-chime-2.mp3?v=ab95aad0"
    ],
    "turn-chime": [
      "./audio/sfx/turn-chime-1.mp3?v=ebc97f91",
      "./audio/sfx/turn-chime-2.mp3?v=b0ad7ee4"
    ]
  },
  "music": {
    "title": "./audio/music/title.mp3?v=3adf61ce",
    "battle": "./audio/music/battle.mp3?v=21317593",
    "tense": "./audio/music/tense.mp3?v=a91ce64f",
    "victory": "./audio/music/victory.mp3?v=c87845bb",
    "defeat": "./audio/music/defeat.mp3?v=cbbe8acd"
  }
};

export function logEventToSfx(ev: LogEvent): SfxKind | null {
  switch (ev.type) {
    case 'UNIT_DEPLOY':
    case 'BASE_DEPLOY':
    case 'COMMAND_PLAY':
    case 'TOKEN_DEPLOY':
      return 'card-play';
    case 'DRAW':
      return 'card-draw';
    case 'RESOURCE_ADD':
      return 'resource-lock';
    case 'PILOT_PAIR':
    case 'LINK_ACTIVATE':
      return 'pilot-link';
    case 'ATTACK_DECLARE':
      return 'beam-attack';
    case 'BLOCK_DECLARE':
      return 'blocker-clang';
    case 'DAMAGE_UNIT':
    case 'DAMAGE_BASE':
    case 'BREACH_DAMAGE':
      return 'beam-impact';
    case 'SHIELD_BREAK':
      return 'shield-break';
    case 'BURST_TRIGGER':
      return 'burst-flare';
    case 'UNIT_DESTROY':
    case 'BASE_DESTROY':
      return 'unit-explode';
    case 'UNIT_RECOVER':
    case 'BUFF_STAT':
      return 'repair-chime';
    case 'PHASE_CHANGE':
      return 'turn-chime';
    default:
      return null;
  }
}

/**
 * Trim leading/trailing silence and bake a seamless equal-power crossfade loop
 * right into a new AudioBuffer so looping tracks (`title`, `battle`, `tense`)
 * never end, pause in silence, or abruptly restart.
 */
function buildTrimmedOrLoopedBuffer(
  ctx: AudioContext,
  raw: AudioBuffer,
  shouldLoop: boolean
): AudioBuffer {
  const channels = raw.numberOfChannels;
  const len = raw.length;
  const sr = raw.sampleRate;
  if (len < sr * 2) return raw;

  // 1. Locate first and last audible sample across all channels (~ -46 dB threshold)
  const silenceThresh = 0.005;
  let start = 0;
  outerStart: for (let i = 0; i < len; i++) {
    for (let ch = 0; ch < channels; ch++) {
      if (Math.abs(raw.getChannelData(ch)[i]) > silenceThresh) {
        start = i;
        break outerStart;
      }
    }
  }

  let end = len;
  outerEnd: for (let i = len - 1; i > start; i--) {
    for (let ch = 0; ch < channels; ch++) {
      if (Math.abs(raw.getChannelData(ch)[i]) > silenceThresh) {
        end = i + 1;
        break outerEnd;
      }
    }
  }

  // For looping tracks, also pull `end` inward past any quiet outro fade-out (< -32 dB RMS in 50ms windows)
  if (shouldLoop) {
    const win = Math.max(1, Math.floor(sr * 0.05));
    const rmsThresh = 0.025;
    while (end - start > sr * 6) {
      let sumSq = 0;
      const wStart = Math.max(start, end - win);
      const count = (end - wStart) * channels;
      for (let ch = 0; ch < channels; ch++) {
        const data = raw.getChannelData(ch);
        for (let i = wStart; i < end; i++) {
          const s = data[i];
          sumSq += s * s;
        }
      }
      if (Math.sqrt(sumSq / Math.max(1, count)) >= rmsThresh) break;
      end = wStart;
    }
  }

  const trimmedLen = end - start;
  if (trimmedLen <= sr * 2) return raw;

  if (!shouldLoop) {
    const out = ctx.createBuffer(channels, trimmedLen, sr);
    for (let ch = 0; ch < channels; ch++) {
      out.getChannelData(ch).set(raw.getChannelData(ch).subarray(start, end));
    }
    return out;
  }

  // 2. Bake a 3.0-second equal-power crossfade overlap (tail dissolves smoothly into head)
  const fadeSamples = Math.min(Math.floor(sr * 3.0), Math.floor(trimmedLen * 0.18));
  const loopLen = trimmedLen - fadeSamples;
  const out = ctx.createBuffer(channels, loopLen, sr);

  for (let ch = 0; ch < channels; ch++) {
    const src = raw.getChannelData(ch);
    const dst = out.getChannelData(ch);
    // Copy main body
    for (let i = fadeSamples; i < loopLen; i++) {
      dst[i] = src[start + i];
    }
    // Equal-power crossfade: tail [end - fadeSamples .. end) -> head [start .. start + fadeSamples)
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const headGain = Math.sin(t * Math.PI * 0.5);
      const tailGain = Math.cos(t * Math.PI * 0.5);
      dst[i] = src[start + i] * headGain + src[end - fadeSamples + i] * tailGain;
    }
  }
  return out;
}

class SoundDirector {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loopBuffers = new Map<string, AudioBuffer>();
  private lastTakeIdx = new Map<SfxKind, number>();
  private lastPlayAt = new Map<SfxKind, number>();
  private currentMusicId: MusicTrackId | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicTrackGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicLoadSeq = 0;
  private muted = false;
  private unlocked = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => this.wake();
      window.addEventListener('pointerup', unlock, { passive: true });
      window.addEventListener('touchend', unlock, { passive: true });
      window.addEventListener('click', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.muted ? 0 : 0.32;
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.muted ? 0 : 0.65;
      this.sfxGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  wake(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const onReady = () => {
      this.unlocked = true;
      if (this.currentMusicId && !this.musicSource) {
        const pending = this.currentMusicId;
        this.currentMusicId = null;
        void this.playMusic(pending);
      }
    };
    if (ctx.state === 'suspended') {
      ctx.resume().then(onReady).catch(() => {});
    } else if (!this.unlocked || (this.currentMusicId && !this.musicSource)) {
      onReady();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.musicGain) this.musicGain.gain.value = muted ? 0 : 0.32;
    if (this.sfxGain) this.sfxGain.gain.value = muted ? 0 : 0.65;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    if (!url) return null;
    const cached = this.buffers.get(url);
    if (cached) return cached;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const buf = await ctx.decodeAudioData(arr);
      this.buffers.set(url, buf);
      return buf;
    } catch {
      return null;
    }
  }

  private async loadMusicBuffer(url: string, shouldLoop: boolean): Promise<AudioBuffer | null> {
    const key = `${url}|${shouldLoop ? 'loop' : 'once'}`;
    const cached = this.loopBuffers.get(key);
    if (cached) return cached;
    const raw = await this.loadBuffer(url);
    const ctx = this.ensureContext();
    if (!raw || !ctx) return null;
    const processed = buildTrimmedOrLoopedBuffer(ctx, raw, shouldLoop);
    this.loopBuffers.set(key, processed);
    return processed;
  }

  async playSfx(kind: SfxKind): Promise<void> {
    if (this.muted) return;
    const now = performance.now();
    const prev = this.lastPlayAt.get(kind) ?? 0;
    if (now - prev < 85) return; // Rate limit rapid repeats
    this.lastPlayAt.set(kind, now);

    const takes = AUDIO_MANIFEST.sfx[kind];
    if (!takes || takes.length === 0) return;

    // Pick random take, never repeating the immediately previous take (Rule 35)
    const lastIdx = this.lastTakeIdx.get(kind) ?? -1;
    let idx = Math.floor(Math.random() * takes.length);
    if (takes.length > 1 && idx === lastIdx) {
      idx = (idx + 1) % takes.length;
    }
    this.lastTakeIdx.set(kind, idx);

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state !== 'running') return;
    const buf = await this.loadBuffer(takes[idx]);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.sfxGain);
    src.start(0);
  }

  async playMusic(track: MusicTrackId): Promise<void> {
    if (this.currentMusicId === track && this.musicSource) return;
    this.currentMusicId = track;
    const loadToken = ++this.musicLoadSeq;

    // Smoothly fade out and stop any previous track
    if (this.musicSource) {
      const oldSrc = this.musicSource;
      const oldGain = this.musicTrackGain;
      this.musicSource = null;
      this.musicTrackGain = null;
      const ctxNow = this.ctx?.currentTime ?? 0;
      if (oldGain && this.ctx) {
        try {
          oldGain.gain.cancelScheduledValues(ctxNow);
          oldGain.gain.setValueAtTime(oldGain.gain.value, ctxNow);
          oldGain.gain.linearRampToValueAtTime(0, ctxNow + 0.35);
          window.setTimeout(() => {
            try {
              oldSrc.stop();
              oldSrc.disconnect();
              oldGain.disconnect();
            } catch {
              // ignore
            }
          }, 380);
        } catch {
          try {
            oldSrc.stop();
          } catch {
            // ignore
          }
        }
      } else {
        try {
          oldSrc.stop();
        } catch {
          // ignore
        }
      }
    }

    const url = AUDIO_MANIFEST.music[track];
    if (!url) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain || ctx.state !== 'running') return;

    const shouldLoop = track !== 'victory' && track !== 'defeat';
    const buf = await this.loadMusicBuffer(url, shouldLoop);
    if (!buf || this.musicLoadSeq !== loadToken || this.currentMusicId !== track) return;

    const trackGain = ctx.createGain();
    const t0 = ctx.currentTime;
    trackGain.gain.setValueAtTime(0.0001, t0);
    trackGain.gain.linearRampToValueAtTime(1, t0 + 0.35);
    trackGain.connect(this.musicGain);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = shouldLoop;
    src.loopStart = 0;
    src.loopEnd = buf.duration;
    src.connect(trackGain);
    src.onended = () => {
      if (this.musicSource === src) {
        this.musicSource = null;
        this.musicTrackGain = null;
      }
    };
    // Start looping tracks just past the crossfade splice or from 0 (0 already blends smoothly!)
    src.start(0);
    this.musicSource = src;
    this.musicTrackGain = trackGain;
  }

  playLogEvents(events: LogEvent[]): void {
    const seen = new Set<SfxKind>();
    let delay = 0;
    for (const ev of events) {
      const kind = logEventToSfx(ev);
      if (!kind || seen.has(kind)) continue;
      seen.add(kind);
      const d = delay;
      delay += 120;
      window.setTimeout(() => {
        void this.playSfx(kind);
      }, d);
    }
  }

  /**
   * Layered audio climax for the end-of-match anime finisher:
   * combines existing mecha SFX with synthesized sub-bass impact, victory shimmer, or cockpit power-down.
   */
  playFinaleStinger(kind: 'impact-win' | 'impact-loss' | 'deck-out'): void {
    if (this.muted) return;
    if (kind === 'impact-win') {
      void this.playSfx('beam-impact');
      window.setTimeout(() => void this.playSfx('unit-explode'), 140);
      window.setTimeout(() => void this.playSfx('shield-break'), 290);
    } else if (kind === 'impact-loss') {
      void this.playSfx('unit-explode');
      window.setTimeout(() => void this.playSfx('shield-break'), 160);
    } else {
      void this.playSfx('shield-break');
      window.setTimeout(() => void this.playSfx('unit-explode'), 200);
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (kind === 'impact-win') {
      // Sub-bass shockwave boom
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(105, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 0.55);
      subGain.gain.setValueAtTime(0.45, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      sub.connect(subGain);
      subGain.connect(this.sfxGain);
      sub.start(now);
      sub.stop(now + 0.68);

      // Rising Gundam heroic synth triad shimmer
      const freqs = [523.25, 659.25, 783.99, 1046.5];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        const t0 = now + 0.22 + idx * 0.06;
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.11, t0 + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.95);
        osc.connect(g);
        g.connect(this.sfxGain!);
        osc.start(t0);
        osc.stop(t0 + 1.0);
      });
    } else {
      // Cockpit alarm klaxon + pitch-down power-off sweep
      if (kind === 'deck-out') {
        [0, 0.22].forEach(offset => {
          const beep = ctx.createOscillator();
          const bg = ctx.createGain();
          beep.type = 'square';
          beep.frequency.setValueAtTime(880, now + offset);
          bg.gain.setValueAtTime(0.1, now + offset);
          bg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
          beep.connect(bg);
          bg.connect(this.sfxGain!);
          beep.start(now + offset);
          beep.stop(now + offset + 0.15);
        });
      }

      const down = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const downGain = ctx.createGain();
      down.type = 'sawtooth';
      down.frequency.setValueAtTime(280, now + 0.06);
      down.frequency.exponentialRampToValueAtTime(36, now + 0.95);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now + 0.06);
      filter.frequency.exponentialRampToValueAtTime(110, now + 0.95);
      downGain.gain.setValueAtTime(0.24, now + 0.06);
      downGain.gain.exponentialRampToValueAtTime(0.001, now + 1.02);
      down.connect(filter);
      filter.connect(downGain);
      downGain.connect(this.sfxGain);
      down.start(now + 0.06);
      down.stop(now + 1.05);
    }
  }
}

export const soundDirector = new SoundDirector();
