import { CARDS } from '../data/cards.ts';
import {
  apply,
  getActingSeat,
  getCardOrTokenMeta,
  getEffectiveStats,
  legalActions,
  nextRand,
  otherSeat,
  type Action,
  type AiDifficulty,
  type GameState,
  type Seat,
} from '../engine/index.ts';

export type { AiDifficulty };

export function evaluateState(state: GameState, seat: Seat): number {
  if (state.winner !== null) {
    return state.winner === seat ? 100_000 - state.turn * 10 : -100_000 + state.turn * 10;
  }

  const me = state.players[seat];
  const opp = state.players[otherSeat(seat)];
  let score = 0;

  // 1. Shields & Base (core life economy)
  score += me.shields.length * 360 - opp.shields.length * 380;
  if (me.base) {
    const bHp = Math.max(0, getCardOrTokenMeta(me.base.cardId).hp - me.base.damage);
    score += 170 + bHp * 26;
  }
  if (opp.base) {
    const bHp = Math.max(0, getCardOrTokenMeta(opp.base.cardId).hp - opp.base.damage);
    score -= 180 + bHp * 28;
  }
  // Extra urgency when opponent is at 0-1 shields (lethal window)
  if (opp.shields.length === 0 && !opp.base) score += 240;
  if (me.shields.length === 0 && !me.base) score -= 280;

  // 2. Battle Area Units
  for (const u of me.units) {
    const s = getEffectiveStats(state, seat, u);
    let val = s.ap * 38 + s.currentHp * 26 + 45;
    if (s.isLinked) val += 38;
    else if (s.isPaired) val += 20;
    if (s.keywords.blocker) val += 30 + (!u.rested ? 18 : 0);
    if (s.keywords.highManeuver) val += 28;
    if (s.keywords.suppression) val += 44;
    if (s.keywords.firstStrike) val += 26;
    val += s.keywords.breach * 14 + s.keywords.repair * 12 + s.keywords.support * 10;
    if (!u.rested) val += 12;
    score += val;
  }

  for (const u of opp.units) {
    const s = getEffectiveStats(state, otherSeat(seat), u);
    let val = s.ap * 40 + s.currentHp * 27 + 48;
    if (s.isLinked) val += 40;
    else if (s.isPaired) val += 20;
    if (s.keywords.blocker) val += 32 + (!u.rested ? 18 : 0);
    if (s.keywords.highManeuver) val += 30;
    if (s.keywords.suppression) val += 46;
    if (s.keywords.firstStrike) val += 26;
    val += s.keywords.breach * 14 + s.keywords.repair * 12 + s.keywords.support * 10;
    if (!u.rested) val += 10;
    score -= val;
  }

  // 3. Hand & Resources (capped hand value, deck-out protection)
  score += Math.min(me.hand.length, 8) * 26 - Math.min(opp.hand.length, 8) * 24;
  score += me.resources.length * 36 - opp.resources.length * 34;
  score += me.resources.filter(r => !r.rested).length * 6;

  // Deck-out safety (KB gotcha: prevent self-deck-out)
  if (me.deck.length <= 5) score -= (6 - me.deck.length) * 160;
  if (opp.deck.length <= 4) score += (5 - opp.deck.length) * 80;

  // Purple trash synergy bonus (CB / Zeon / Tekkadan / Minerva Squad)
  if (me.trash.length >= 3) score += Math.min(me.trash.length, 10) * 3;

  return score;
}

function actionPrior(state: GameState, seat: Seat, act: Action): number {
  const me = state.players[seat];
  switch (act.type) {
    case 'DEPLOY_UNIT':
    case 'DEPLOY_FROM_TRASH': {
      // Slightly prefer deploying over idling; penalize scrapping own healthy unit unless needed
      return act.scrapUnitUid ? -15 : 14;
    }
    case 'PAIR_PILOT':
      return 18;
    case 'PLAY_COMMAND': {
      const c = me.hand.find(x => x.uid === act.cardUid);
      const def = c ? CARDS[c.cardId] : null;
      // Gate draw commands when deck is low
      if (def?.id === 'GD01-100' && me.deck.length <= 7) return -180;
      return 10;
    }
    case 'DEPLOY_BASE':
      // Avoid replacing a healthy full-HP real Base unless current base is EX-BASE or damaged
      if (me.base && !me.base.isToken && me.base.damage === 0) return -60;
      return 12;
    case 'DECLARE_ATTACK':
      // Encourage attacking over staring at a full board (KB gotcha: annals-of-scrivenearth idle-board fix)
      return 22;
    case 'END_MAIN_PHASE':
      // Do-nothing baseline: never given a bonus
      return 0;
    default:
      return 0;
  }
}

function chooseMulligan(state: GameState, seat: Seat): Action {
  const hand = state.players[seat].hand;
  const earlyPlayables = hand.filter(c => {
    const d = CARDS[c.cardId];
    return d && d.type === 'UNIT' && d.level <= 3;
  }).length;
  const keep = earlyPlayables >= 2 || (earlyPlayables >= 1 && hand.some(c => CARDS[c.cardId]?.level <= 4));
  return { type: 'MULLIGAN', keep };
}

function sampleEvenStride<T>(items: T[], maxCount: number): T[] {
  if (items.length <= maxCount) return items;
  const out: T[] = [];
  const step = items.length / maxCount;
  for (let i = 0; i < maxCount; i++) {
    out.push(items[Math.floor(i * step)]);
  }
  return out;
}

function onePlyBestScore(state: GameState, seat: Seat, maxCandidates = 12): number {
  if (state.winner !== null) return evaluateState(state, seat);
  const acting = getActingSeat(state);
  const acts = sampleEvenStride(legalActions(state), maxCandidates);
  if (acts.length === 0) return evaluateState(state, seat);

  const maximize = acting === seat;
  let best = maximize ? -Infinity : Infinity;
  for (const a of acts) {
    const next = apply(state, a);
    const val = evaluateState(next, seat) + (maximize ? actionPrior(state, seat, a) * 0.4 : 0);
    if (maximize ? val > best : val < best) best = val;
  }
  return best;
}

export function chooseAiAction(
  state: GameState,
  difficulty: AiDifficulty,
  rngSeed = state.rngSeed ^ (state.turn * 2654435761)
): Action {
  const acts = legalActions(state);
  if (acts.length === 0) throw new Error('chooseAiAction called with no legalActions');
  if (acts.length === 1) return acts[0];

  const seat = getActingSeat(state);

  if (state.phase === 'mulligan') {
    if (difficulty === 'easy') return { type: 'MULLIGAN', keep: true };
    return chooseMulligan(state, seat);
  }

  // Easy AI: approachable beginner opponent with shallow play and human-like mistakes
  if (difficulty === 'easy') {
    let s = rngSeed | 0;
    const r0 = nextRand(s);
    s = r0.nextSeed;
    // 32% of decisions pick a random legal action (non-end preferred) for beginner-friendly play
    if (r0.value < 0.32) {
      const nonEnd = acts.filter(a => a.type !== 'END_MAIN_PHASE');
      const pool = nonEnd.length > 0 ? nonEnd : acts;
      const rPick = nextRand(s);
      return pool[Math.floor(rPick.value * pool.length)];
    }
    const candidates = sampleEvenStride(acts, 10);
    let bestAct = candidates[0];
    let bestScore = -Infinity;
    for (const act of candidates) {
      const r = nextRand(s);
      s = r.nextSeed;
      const next = apply(state, act);
      const val = evaluateState(next, seat) + (r.value - 0.5) * 900;
      if (val > bestScore) {
        bestScore = val;
        bestAct = act;
      }
    }
    return bestAct;
  }

  // Normal AI: clean 1-ply exact state-delta simulation scored against do-nothing baseline
  if (difficulty === 'normal') {
    const candidates = sampleEvenStride(acts, 28);
    let bestAct = candidates[0];
    let bestScore = -Infinity;
    for (const act of candidates) {
      const next = apply(state, act);
      let val = evaluateState(next, seat) + actionPrior(state, seat, act);
      if (next.pending && next.pending.seat === seat) {
        val = onePlyBestScore(next, seat, 10) + actionPrior(state, seat, act);
      }
      if (val > bestScore) {
        bestScore = val;
        bestAct = act;
      }
    }
    return bestAct;
  }

  // Hard AI: tactical 2-ply rollout with Link/combat combo discovery and immediate lethal detection
  const candidates = sampleEvenStride(acts, 32);
  // Check immediate win first
  const scored1: { act: Action; next: GameState; score1: number }[] = [];
  for (const act of candidates) {
    const next = apply(state, act);
    if (next.winner === seat) return act;
    const s1 =
      next.pending && next.pending.seat === seat
        ? onePlyBestScore(next, seat, 12) + actionPrior(state, seat, act)
        : evaluateState(next, seat) + actionPrior(state, seat, act);
    scored1.push({ act, next, score1: s1 });
  }
  scored1.sort((a, b) => b.score1 - a.score1);
  const topLines = scored1.slice(0, 10);

  let bestAct = topLines[0].act;
  let bestScore = -Infinity;

  for (const item of topLines) {
    let val = item.score1;
    if (item.next.winner === null) {
      const sameSeat = getActingSeat(item.next) === seat;
      if (sameSeat) {
        // Explore own combo follow-up (e.g. Deploy + Pair Link + Immediate Attack!)
        const ply2 = onePlyBestScore(item.next, seat, 12);
        val = Math.max(item.score1, item.score1 * 0.25 + ply2 * 0.75);
      } else if (item.next.phase === 'battle_block' || item.next.phase === 'battle_action') {
        // Evaluate defender's best Block / Action response to our attack!
        val = onePlyBestScore(item.next, seat, 10);
      } else {
        // Passing turn: evaluate static end-of-turn board cleanly without artificial turn-draw bias
        val = item.score1;
      }
    }
    if (val > bestScore) {
      bestScore = val;
      bestAct = item.act;
    }
  }
  return bestAct;
}
