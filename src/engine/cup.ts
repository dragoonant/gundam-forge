// 3-Round Orbital Cup Bracket (plain-JSON state wired from day one, PLAN D7)
import { DECKS } from '../data/decks.ts';
import { shuffleDeterministic } from './rng.ts';

export type AiDifficulty = 'easy' | 'normal' | 'hard';

export interface CupRound {
  roundIndex: number; // 0 = Quarterfinal, 1 = Semifinal, 2 = Final
  title: string;
  opponentDeckId: string;
  opponentName: string;
  difficulty: AiDifficulty;
  status: 'locked' | 'ready' | 'won' | 'lost';
}

export interface CupState {
  version: number;
  seed: number;
  playerDeckId: string;
  playerDeckCards?: string[];
  playerDeckName: string;
  currentRound: number;
  rounds: CupRound[];
  champion: boolean;
  eliminated: boolean;
  startedAt: string;
}

const ROUND_TITLES = ['Orbital Quarterfinal', 'Colony Semifinal', 'Grand Colony Final'];
const ROUND_DIFFS: AiDifficulty[] = ['easy', 'normal', 'hard'];

export function createCup(
  playerDeckId: string,
  playerDeckName: string,
  seed: number,
  playerDeckCards?: string[]
): CupState {
  const pool = DECKS.filter(d => d.id !== playerDeckId);
  const { items } = shuffleDeterministic(pool, seed);
  const picks = items.slice(0, 3);
  const rounds: CupRound[] = picks.map((deck, idx) => ({
    roundIndex: idx,
    title: ROUND_TITLES[idx],
    opponentDeckId: deck.id,
    opponentName: deck.name,
    difficulty: ROUND_DIFFS[idx],
    status: idx === 0 ? 'ready' : 'locked',
  }));
  return {
    version: 1,
    seed,
    playerDeckId,
    playerDeckCards,
    playerDeckName,
    currentRound: 0,
    rounds,
    champion: false,
    eliminated: false,
    startedAt: new Date().toISOString(),
  };
}

export function recordCupResult(cup: CupState, playerWon: boolean): CupState {
  const next: CupState = JSON.parse(JSON.stringify(cup));
  const r = next.rounds[next.currentRound];
  if (!r || r.status !== 'ready') return next;
  if (playerWon) {
    r.status = 'won';
    if (next.currentRound + 1 < next.rounds.length) {
      next.currentRound += 1;
      next.rounds[next.currentRound].status = 'ready';
    } else {
      next.champion = true;
    }
  } else {
    r.status = 'lost';
    next.eliminated = true;
  }
  return next;
}
