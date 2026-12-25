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

class SoundDirector {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private lastTakeIdx = new Map<SfxKind, number>();
  private lastPlayAt = new Map<SfxKind, number>();
  private currentMusicId: MusicTrackId | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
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
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!this.unlocked) {
      this.unlocked = true;
      if (this.currentMusicId && !this.musicSource) {
        this.playMusic(this.currentMusicId);
      }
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
    if (this.musicSource) {
      try {
        this.musicSource.stop();
      } catch {
        // ignore
      }
      this.musicSource = null;
    }
    const url = AUDIO_MANIFEST.music[track];
    if (!url) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain || ctx.state !== 'running') return;
    const buf = await this.loadBuffer(url);
    if (!buf || this.currentMusicId !== track) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = track !== 'victory' && track !== 'defeat';
    src.connect(this.musicGain);
    src.start(0);
    this.musicSource = src;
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
}

export const soundDirector = new SoundDirector();
