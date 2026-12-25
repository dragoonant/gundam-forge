import { chooseAiAction, type AiDifficulty } from '../src/ai/decider.ts';
import { DECKS, expandDeck } from '../src/data/decks.ts';
import {
  apply,
  createMatch,
  getActingSeat,
  legalActions,
  nextRand,
  type Seat,
} from '../src/engine/index.ts';

type BotKind = AiDifficulty | 'random';

function pickAction(state: ReturnType<typeof createMatch>, bot: BotKind, rSeedRef: { s: number }) {
  const acts = legalActions(state);
  if (bot === 'random') {
    const r = nextRand(rSeedRef.s);
    rSeedRef.s = r.nextSeed;
    return acts[Math.floor(r.value * acts.length)];
  }
  return chooseAiAction(state, bot);
}

/**
 * Mirrored-pair benchmark (KB gotcha: pairIdx = Math.floor(g / 2), seatA = g % 2)
 * so both bots play both seats on every deck pairing!
 */
function runMatchup(botA: BotKind, botB: BotKind, numGames = 16) {
  let winsA = 0;
  let winsB = 0;
  let capped = 0;
  let totalBlocks = 0;
  let totalLinks = 0;
  let totalCommands = 0;

  for (let g = 0; g < numGames; g++) {
    const pairIdx = Math.floor(g / 2);
    const seatA = (g % 2) as Seat;
    const d0 = DECKS[pairIdx % DECKS.length];
    const d1 = DECKS[(pairIdx + 5) % DECKS.length];

    let state = createMatch({
      seed: 5000 + pairIdx * 97 + seatA,
      decks: [expandDeck(d0.entries), expandDeck(d1.entries)],
      deckIds: [d0.id, d1.id],
      deckNames: [d0.name, d1.name],
      firstSeat: (pairIdx % 2) as Seat,
    });

    const rSeedRef = { s: 12345 + g * 31 };
    let steps = 0;
    const MAX_STEPS = 500;
    while (state.winner === null && steps < MAX_STEPS) {
      const acting = getActingSeat(state);
      const bot = acting === seatA ? botA : botB;
      const act = pickAction(state, bot, rSeedRef);
      state = apply(state, act);
      steps++;
    }

    let actionCounters = 0;
    for (const e of state.log) {
      if (e.type === 'BLOCK_DECLARE') totalBlocks++;
      if (e.type === 'LINK_ACTIVATE') totalLinks++;
      if (e.type === 'COMMAND_PLAY') actionCounters++;
    }

    if (state.winner === null) capped++;
    else if (state.winner === seatA) winsA++;
    else winsB++;
    totalCommands += actionCounters;
  }

  const dec = winsA + winsB;
  const pct = dec > 0 ? ((winsA / dec) * 100).toFixed(1) : '0.0';
  console.log(
    `${botA.toUpperCase()} vs ${botB.toUpperCase()} (${numGames} mirrored games): ${winsA}W-${winsB}L (${pct}%), capped=${capped}, blocks=${totalBlocks}, links=${totalLinks}, cmds=${totalCommands}`
  );
  return { winsA, winsB, capped, pct: Number(pct) };
}

console.log('Running mirrored GCG AI Ladder Benchmark...');
const r1 = runMatchup('normal', 'random', 16);
const r2 = runMatchup('hard', 'easy', 16);
const r3 = runMatchup('hard', 'normal', 16);
if (r1.pct < 85 || r2.pct < 75 || r3.pct < 55 || r1.capped > 1 || r2.capped > 1 || r3.capped > 1) {
  console.error('AI benchmark below target thresholds!');
  process.exit(1);
}
console.log('ai-bench OK: Normal vs Random, Hard vs Easy, and Hard vs Normal targets passed!');
