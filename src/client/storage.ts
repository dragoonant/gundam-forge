// Rule 22 Autosave & Persistent Storage (per-game `gf-` prefix on shared github.io origin)
import { CARDS } from '../data/cards.ts';
import type { AiDifficulty, CupState, GameState, MatchConfig } from '../engine/index.ts';

export const SAVE_KEY = 'gf-save';
export const CUP_KEY = 'gf-cup';
export const DECKS_KEY = 'gf-decks';
export const PREFS_KEY = 'gf-prefs';
export const TUTORIAL_KEY = 'gf-tutorial';
export const SAVE_VERSION = 1;

export interface SavedMatchEnvelope {
  version: number;
  savedAt: string;
  mode: 'duel' | 'cup';
  difficulty: AiDifficulty;
  config: MatchConfig;
  state: GameState;
}

export interface CustomDeck {
  id: string;
  name: string;
  cards: Record<string, number>;
  updatedAt: string;
}

export type BgmMode = 'blend' | 'loop' | 'classic';

export interface UserPrefs {
  muted: boolean;
  speed: 'full' | 'quick' | 'instant';
  autoPassActionSteps: boolean;
  bgmMode: BgmMode;
  bgmTrackId: string;
}

export interface StorageReadResult<T> {
  value: T | null;
  error: string | null;
}

export function readSave(): StorageReadResult<SavedMatchEnvelope> {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return { value: null, error: null };
    const parsed = JSON.parse(raw) as SavedMatchEnvelope;
    if (!parsed || parsed.version !== SAVE_VERSION || !parsed.state || !parsed.state.players) {
      return { value: null, error: 'Saved match format is incompatible or corrupted.' };
    }
    // Verify all referenced card IDs still exist in the build
    for (const p of parsed.state.players) {
      for (const c of [...p.hand, ...p.deck, ...p.shields, ...p.trash, ...p.exile]) {
        if (!CARDS[c.cardId]) {
          return { value: null, error: `Saved match references unknown card ${c.cardId}.` };
        }
      }
    }
    if (parsed.state.winner !== null) {
      window.localStorage.removeItem(SAVE_KEY);
      return { value: null, error: null };
    }
    return { value: parsed, error: null };
  } catch {
    return { value: null, error: 'Saved match could not be read (corrupt JSON in browser storage).' };
  }
}

export function writeSave(env: SavedMatchEnvelope): string | null {
  try {
    if (env.state.winner !== null) {
      window.localStorage.removeItem(SAVE_KEY);
      return null;
    }
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(env));
    return null;
  } catch {
    return 'Browser storage refused to save match progress (private mode or quota full).';
  }
}

export function clearSave(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export function readCup(): CupState | null {
  try {
    const raw = window.localStorage.getItem(CUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CupState;
    return parsed && parsed.version === 1 && Array.isArray(parsed.rounds) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeCup(cup: CupState | null): void {
  try {
    if (!cup) window.localStorage.removeItem(CUP_KEY);
    else window.localStorage.setItem(CUP_KEY, JSON.stringify(cup));
  } catch {
    // ignore
  }
}

export function readCustomDecks(): CustomDeck[] {
  try {
    const raw = window.localStorage.getItem(DECKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomDeck[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeCustomDecks(decks: CustomDeck[]): void {
  try {
    window.localStorage.setItem(DECKS_KEY, JSON.stringify(decks));
  } catch {
    // ignore
  }
}

export function readPrefs(): UserPrefs {
  const defaults: UserPrefs = {
    muted: false,
    speed: 'full',
    autoPassActionSteps: true,
    bgmMode: 'blend',
    bgmTrackId: 'just-communication',
  };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    const p = JSON.parse(raw) as Partial<UserPrefs>;
    return {
      muted: Boolean(p.muted),
      speed: p.speed === 'quick' || p.speed === 'instant' ? p.speed : 'full',
      autoPassActionSteps: p.autoPassActionSteps !== false,
      bgmMode: p.bgmMode === 'loop' || p.bgmMode === 'classic' ? p.bgmMode : 'blend',
      bgmTrackId: typeof p.bgmTrackId === 'string' && p.bgmTrackId.length > 0 ? p.bgmTrackId : 'just-communication',
    };
  } catch {
    return defaults;
  }
}

export function writePrefs(prefs: UserPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

/** Ids of finished Tutorial Dojo lessons. Kept apart from `gf-save`, so a lesson never touches a real match. */
export function readTutorialProgress(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(TUTORIAL_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function writeTutorialProgress(done: string[]): void {
  try {
    window.localStorage.setItem(TUTORIAL_KEY, JSON.stringify(done));
  } catch {
    // Private mode: checkmarks last until the page closes
  }
}
