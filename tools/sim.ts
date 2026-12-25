import { DECKS, expandDeck } from '../src/data/decks.ts';
import {
  apply,
  createMatch,
  getEffectiveStats,
  legalActions,
  makeTrace,
  nextRand,
  replayTrace,
  view,
  type GameState,
  type Seat,
} from '../src/engine/index.ts';

const args = process.argv.slice(2);
const gamesIdx = args.indexOf('--games');
const numGames = gamesIdx >= 0 ? Number(args[gamesIdx + 1]) : 20;
const quiet = args.includes('--quiet');

function countOwnedCards(state: GameState, seat: Seat): number {
  const p = state.players[seat];
  let n = p.deck.length + p.hand.length + p.shields.length + p.trash.length + p.exile.length;
  if (p.base && !p.base.isToken) n += 1;
  for (const u of p.units) {
    if (!u.isToken) n += 1;
    if (u.pilot) n += 1;
  }
  // Account for cards temporarily held in pending continuation or trigger queue (KB gotcha: poke-forge)
  if (state.pending) {
    const d = state.pending.continuation.data;
    if (Array.isArray(d.lookedCards)) {
      n += (d.lookedCards as Array<{ owner: Seat }>).filter(c => c.owner === seat).length;
    }
    if (Array.isArray(d.top2)) {
      n += (d.top2 as Array<{ owner: Seat }>).filter(c => c.owner === seat).length;
    }
    if (
      (state.pending.continuation.handler === 'RESOLVE_BURST' ||
        state.pending.continuation.handler === 'MASTER_ASIA_BURST_MODE') &&
      d.owner === seat
    ) {
      n += 1;
    }
  }
  for (const trg of state.triggerQueue) {
    if (trg.handler === 'CHECK_BURST' && trg.data.owner === seat) n += 1;
  }
  return n;
}

function checkInvariants(state: GameState, step: number): void {
  for (const s of [0, 1] as Seat[]) {
    const p = state.players[s];
    const total = countOwnedCards(state, s);
    if (total !== 50) {
      throw new Error(`Step ${step}: Seat ${s} card conservation failed (got ${total}, expected 50)`);
    }
    if (p.units.length > 6) {
      throw new Error(`Step ${step}: Seat ${s} exceeded 6 Units (${p.units.length})`);
    }
    const regRes = p.resources.filter(r => !r.isEx).length;
    const exRes = p.resources.filter(r => r.isEx).length;
    if (regRes > 10 || exRes > 5) {
      throw new Error(`Step ${step}: Seat ${s} exceeded Resource cap (${regRes} reg, ${exRes} EX)`);
    }
    for (const u of p.units) {
      const st = getEffectiveStats(state, s, u);
      if (Number.isNaN(st.ap) || Number.isNaN(st.maxHp) || st.ap < 0 || u.damage < 0) {
        throw new Error(`Step ${step}: Seat ${s} invalid unit stats on ${u.cardId}`);
      }
    }
  }

  // Hidden-info leak check for both seats
  for (const viewer of [0, 1] as Seat[]) {
    const opp: Seat = viewer === 0 ? 1 : 0;
    const v = view(state, viewer);
    const vJson = JSON.stringify(v);
    for (const h of state.players[opp].hand) {
      if (vJson.includes(`"${h.uid}"`)) {
        throw new Error(`Step ${step}: Hidden-info leak! Opp hand uid ${h.uid} appeared in seat ${viewer} view`);
      }
    }
    for (const sh of state.players[opp].shields) {
      if (vJson.includes(`"${sh.uid}"`)) {
        throw new Error(`Step ${step}: Hidden-info leak! Opp shield uid ${sh.uid} appeared in seat ${viewer} view`);
      }
    }
  }
}

let finished = 0;
let capped = 0;
let totalAttacks = 0;
let totalBlocks = 0;
let totalBursts = 0;
let totalLinks = 0;

for (let g = 0; g < numGames; g++) {
  const d0 = DECKS[g % DECKS.length];
  const d1 = DECKS[(g + 3) % DECKS.length];
  const config = {
    seed: 1000 + g * 37,
    decks: [expandDeck(d0.entries), expandDeck(d1.entries)] as [string[], string[]],
    deckIds: [d0.id, d1.id] as [string, string],
    deckNames: [d0.name, d1.name] as [string, string],
    firstSeat: (g % 2) as Seat,
  };
  let state = createMatch(config);
  let rSeed = 9001 + g * 131;
  let steps = 0;
  const MAX_STEPS = 700;

  while (state.winner === null && steps < MAX_STEPS) {
    checkInvariants(state, steps);
    const acts = legalActions(state);
    if (acts.length === 0) {
      throw new Error(`Game ${g} step ${steps}: empty legalActions with no winner (phase=${state.phase})`);
    }
    // Prefer non-END_MAIN_PHASE actions 75% of the time so random sim exercises rich combat & abilities
    const nonEnd = acts.filter(a => a.type !== 'END_MAIN_PHASE');
    const r1 = nextRand(rSeed);
    rSeed = r1.nextSeed;
    const pool = nonEnd.length > 0 && r1.value < 0.8 ? nonEnd : acts;
    const r2 = nextRand(rSeed);
    rSeed = r2.nextSeed;
    const picked = pool[Math.floor(r2.value * pool.length)];
    state = apply(state, picked);
    steps += 1;

    // Verify JSON round-trip autosave snapshot mid-game
    if (steps === 25) {
      const roundTripped = JSON.parse(JSON.stringify(state)) as GameState;
      checkInvariants(roundTripped, steps);
    }
  }

  checkInvariants(state, steps);
  for (const e of state.log) {
    if (e.type === 'ATTACK_DECLARE') totalAttacks++;
    if (e.type === 'BLOCK_DECLARE') totalBlocks++;
    if (e.type === 'BURST_TRIGGER') totalBursts++;
    if (e.type === 'LINK_ACTIVATE') totalLinks++;
  }

  // Deterministic replay check on first 4 games
  if (g < 4) {
    const trace = makeTrace(config, state);
    const replayed = replayTrace(trace);
    if (
      replayed.winner !== state.winner ||
      replayed.turn !== state.turn ||
      replayed.log.length !== state.log.length
    ) {
      throw new Error(`Game ${g}: deterministic replay diverged!`);
    }
  }

  if (state.winner !== null) finished++;
  else capped++;
}

if (!quiet) {
  console.log(
    `Simulated ${numGames} games: finished=${finished}, capped=${capped}, attacks=${totalAttacks}, blocks=${totalBlocks}, bursts=${totalBursts}, links=${totalLinks}`
  );
}
if (totalAttacks === 0 || totalLinks === 0) {
  throw new Error(`Sim sanity failed: attacks=${totalAttacks}, links=${totalLinks}`);
}
console.log(
  `sim OK: ${numGames} games (${finished} finished, ${capped} capped), 0 conservation errors, 0 hidden-info leaks, replay verified.`
);
