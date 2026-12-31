import { CARDS } from '../data/cards.ts';
import {
  apply,
  getActingSeat,
  getCardOrTokenMeta,
  getEffectivePlayCost,
  getEffectiveStats,
  legalActions,
  nextRand,
  otherSeat,
  whyNotAttack,
  type Action,
  type AiDifficulty,
  type GameState,
  type Seat,
  type UnitInPlay,
} from '../engine/index.ts';

export type { AiDifficulty };

// High-impact engine/boss cards whose continued presence snowballs the board
const HIGH_PRIORITY_THREAT_IDS = new Set<string>([
  'GD03-035', // burns every enemy Unit
  'GD04-006', // rests a target each turn, Breach 3
  'GD05-004', // bounce on link
  'GD05-060', // destroys a small Unit each attack
  'ST12-006', // First Strike / Suppression from trash
  'ST13-001', // funnels every turn
  'ST13-006', // 2 dmg on attack + action ping
  'GD01-002', // Unicorn Destroy Mode (rests blocker on attack)
  'GD01-024', // Wing Gundam Zero (board wipe)
  'GD01-029', // Shenlong (destroys blocker on attack)
  'GD02-001', // Psycho Gundam
  'GD02-002', // Gundam Epyon (untaps after battle KO!)
  'GD02-036', // Qubeley (pings on attack)
  'GD02-053', // Gundam X (Satellite Cannon suppression)
  'GD03-018', // Altron Gundam (5 dmg to Blocker on attack)
  'GD03-019', // Gundam AGE-2 Normal (taunt + pressure)
  'GD03-033', // Providence Gundam (DRAGOON suppression)
  'GD03-049', // Gundam Exia (Trans-Am) (shield KO trigger)
  'GD04-017', // Zeong (spawns tokens + Head on KO)
  'GD04-018', // Gundam Pharact (places EX Resource + sniper)
  'GD04-033', // Neo Zeong (Neo Zeon aura + massive stats)
  'GD04-049', // Gundam DX (Twin Satellite Cannon nuke)
  'GD04-050', // Destiny Gundam (recurs Minerva Squad from trash)
  'GD04-054', // Gundam Virtue (Trans-Am) (instant destroy)
  'GD04-065', // Banshee Norn (all enemies AP-1 + unrest)
  'GD04-066', // Unicorn Awakened (debuffs on every Command)
  'GD04-067', // Turn A Gundam (copies keywords from trash)
  'GD05-001', // V2 Gundam (Wings of Light multi-threat)
  'GD05-002', // Strike Freedom (bounces enemy units + draw)
  'GD05-017', // Nu Gundam (damage-only battle)
  'GD05-018', // Gundam Calibarn (EX Resource dmg shields)
  'GD05-033', // Master Gundam (5 dmg to shields)
  'GD05-049', // Sazabi
  'GD05-051', // Barbatos Lupus Rex (untaps every turn)
  'GD05-067', // Wing Gundam Zero (EW) (rests on attack)
  'GD05-068', // Shining Gundam Super Mode (Suppression)
  'GD06-002', // Infinite Justice (heals + bounces)
  'GD06-019', // Turn X (taunt + limb tokens)
  'GD06-033', // ZZ Gundam (AEUG +1 dmg aura + High Mega Cannon)
  'GD06-034', // Gundam Bael (Bael rush closer)
  'GD06-050', // Legend Gundam
  'ST03-001', // Sinanju (pings on shield break)
  'ST08-001', // Xi Gundam (cost-reduced atmospheric boss)
  'ST08-006', // Penelope (flight closer)
]);

// Commands that shine as defensive combat counters during the opponent's attack
const DEFENSIVE_COUNTER_IDS = new Set<string>([
  'ST01-014', // Unforeseen Incident (AP-3 during battle)
  'ST02-014', // Siege Ploy (rest enemy Unit HP<=5)
  'ST04-013', // Hawk of Endymion (bounce HP<=3 attacker)
  'GD01-117', // The Witch and the Bride (bounce enemy Unit Lv<=5)
  'GD05-110', // Darkness Finger (2 dmg to attacker)
  'ST03-013', // Close Combat (2 dmg to attacker)
  'GD01-099', // Intercept Orders (rest 1-2 enemy units)
  'ST09-009', // Giant Killing (destroy active enemy unit AP<=4)
  'GD06-110', // Familial Love (defensive counter)
  'GD04-109', // Overwhelming Pressure (4 dmg)
  'GD04-117', // Graceful Demeanor (bounce up to 2)
  'GD05-105', // bounce Lv<=3
  'GD05-120', // Shining Finger (rest HP<=4)
  'GD06-120', // Hoping for Peace (rest any enemy Unit)
]);

// Combat-trick AP buff Commands (also strong when defending with an active Blocker)
const COMBAT_TRICK_BUFF_IDS = new Set<string>([
  'ST03-012', // Indignation (+2 AP this turn)
  'ST05-013', // With Iron and Blood (+3 AP, 1 self dmg)
  'GD01-113', // The Desert Tiger (+3 AP ZAFT trick)
  'ST08-013', // Lady Luck (combat boost)
]);

function countReadyDefensiveCounters(state: GameState, seat: Seat): {
  count: number;
  bestValue: number;
  minCostNeeded: number;
} {
  const me = state.players[seat];
  const totalRes = me.resources.length;
  const activeRes = me.resources.filter(r => !r.rested).length;
  const hasActiveBlocker = me.units.some(u => !u.rested && getEffectiveStats(state, seat, u).keywords.blocker);

  let count = 0;
  let bestValue = 0;
  let minCostNeeded = 99;

  for (const c of me.hand) {
    const def = CARDS[c.cardId];
    if (!def || def.type !== 'COMMAND' || !def.timings.includes('Action')) continue;
    const isDefCounter = DEFENSIVE_COUNTER_IDS.has(def.id);
    const isTrickWithBlocker = COMBAT_TRICK_BUFF_IDS.has(def.id) && hasActiveBlocker;
    if (!isDefCounter && !isTrickWithBlocker) continue;

    const eff = getEffectivePlayCost(state, seat, def.id, 'hand');
    if (totalRes < eff.level) continue;
    if (eff.cost < minCostNeeded) minCostNeeded = eff.cost;

    if (activeRes >= eff.cost) {
      count++;
      // Rate impact: Unforeseen Incident, Hawk of Endymion, Darkness Finger, Close Combat, Intercept Orders, Giant Killing
      const impact =
        def.id === 'ST01-014' || def.id === 'ST04-013' || def.id === 'GD05-110'
          ? 125
          : def.id === 'ST03-013' || def.id === 'GD01-099' || def.id === 'ST09-009'
            ? 110
            : 75;
      if (impact > bestValue) bestValue = impact;
    }
  }
  return { count, bestValue, minCostNeeded };
}

function canUnitAttackNow(state: GameState, seat: Seat, u: UnitInPlay): boolean {
  return state.phase === 'main' && state.activeSeat === seat && whyNotAttack(state, seat, u.uid) === null;
}

function splitUnitAp(
  state: GameState,
  ownerSeat: Seat,
  u: UnitInPlay
): { effectiveAp: number; persistentAp: number; usableTempAp: number } {
  const s = getEffectiveStats(state, ownerSeat, u);
  const tempBuff = Math.max(0, u.tempApTurn + u.tempApBattle);
  const persistentAp = Math.max(
    0,
    s.ap + (u.tempApEnemyDebuffTurn ?? 0) + (u.tempApEnemyDebuffBattle ?? 0) - tempBuff
  );

  // Temporary AP expires at Cleanup Step! It only has value if this unit is currently in battle
  // OR can still legally declare an attack during this Main Phase (never on rested/summoning-sick units!).
  const inBattleNow =
    state.battle !== null &&
    (state.battle.attackerUid === u.uid ||
      (state.battle.target.kind === 'unit' && state.battle.target.unitUid === u.uid));
  const usableTempAp = inBattleNow || canUnitAttackNow(state, ownerSeat, u) ? tempBuff : 0;

  return { effectiveAp: s.ap, persistentAp, usableTempAp };
}

function unitThreatScore(
  state: GameState,
  ownerSeat: Seat,
  u: UnitInPlay,
  defenderShields: number,
  defenderHasBase: boolean
): number {
  const s = getEffectiveStats(state, ownerSeat, u);
  const { persistentAp, usableTempAp } = splitUnitAp(state, ownerSeat, u);
  // Persistent AP drives board control (a 5/2 threatens Bases & trades up every turn!).
  // Temporary turn AP is valued modestly and ONLY when the unit can actually attack this turn.
  let val = persistentAp * 52 + usableTempAp * 14 + s.currentHp * 22 + 44;

  // Paired/Linked units represent 2-for-1 card advantage & Link tempo
  if (s.isLinked) val += 58;
  else if (s.isPaired) val += 30;

  if (s.keywords.blocker) val += 32 + (!u.rested ? 20 : 0);
  if (s.keywords.firstStrike) val += 34;

  // Closers become exponentially scarier when defender shields are low
  const lowShieldMult = defenderShields <= 2 ? 1.8 : defenderShields <= 3 ? 1.35 : 1.0;
  if (s.keywords.highManeuver) val += Math.round(48 * lowShieldMult);
  if (s.keywords.suppression && defenderShields >= 2) val += Math.round(62 * lowShieldMult);
  val += Math.round(s.keywords.breach * 18 * lowShieldMult);
  val += s.keywords.repair * 16 + s.keywords.support * 14;

  // Snowballing high-value engine / boss threats
  if (HIGH_PRIORITY_THREAT_IDS.has(u.cardId)) {
    val += 65;
  } else if (s.level >= 5) {
    val += 24;
  }

  // High-AP board dominance (4+ AP units smash Bases & dominate trades on every turn)
  if (persistentAp >= 4) {
    const lowDefMult = !defenderHasBase || defenderShields <= 3 ? 1.2 : 1.0;
    val += Math.round((persistentAp - 3) * 26 * lowDefMult);
  }

  if (!u.rested) val += 10;
  return val;
}

/**
 * Estimate how many lethal/shield-breaking hits `attackerSeat`'s current board threatens
 * on its upcoming turn against `defenderSeat` (accounting for untapping, Base HP, Blockers,
 * High-Maneuver, Suppression, and held defensive Action counters).
 */
function assessIncomingLethalThreat(state: GameState, defenderSeat: Seat): {
  isLethalThreat: boolean;
  isDangerouslyExposed: boolean;
  unblockedSurplus: number;
  unblockableCount: number;
  activeBlockers: number;
  defenseLayers: number;
  counterShield: number;
} {
  const def = state.players[defenderSeat];
  const attSeat = otherSeat(defenderSeat);
  const att = state.players[attSeat];

  const baseHp = def.base ? Math.max(0, getCardOrTokenMeta(def.base.cardId).hp - def.base.damage) : 0;
  const defenseLayers = def.shields.length + (baseHp > 0 ? 1 : 0);
  const activeBlockers = def.units.filter(u => !u.rested && getEffectiveStats(state, defenderSeat, u).keywords.blocker).length;

  // Counters held with open resources effectively neutralize 1 incoming attack (or 2 if multiple)
  const counters = countReadyDefensiveCounters(state, defenderSeat);
  const counterShield = Math.min(2, counters.count);

  // Units on attacker's board that will be able to attack next turn (all units untap at Start Phase unless locked)
  let totalIncomingHits = 0;
  let unblockableHits = 0;
  let totalIncomingAp = 0;

  for (const u of att.units) {
    if (u.rested && u.cantUnrestNextStart) continue;
    const s = getEffectiveStats(state, attSeat, u);
    // Use base/persistent AP (ignore temporary turn debuffs that expire at Cleanup when evaluating next turn!)
    const nextTurnAp = Math.max(0, s.ap + (u.tempApEnemyDebuffTurn ?? 0) + (u.tempApEnemyDebuffBattle ?? 0) - u.tempApTurn - u.tempApBattle);
    if (nextTurnAp <= 0) continue;

    totalIncomingAp += nextTurnAp;
    const hitWeight = s.keywords.suppression && def.shields.length >= 2 ? 2 : 1;
    totalIncomingHits += hitWeight;
    if (s.keywords.highManeuver) {
      unblockableHits += hitWeight;
    }
  }

  // Approximate how many hits are absorbed by Base before Shields break
  const avgAp = att.units.length > 0 ? totalIncomingAp / att.units.length : 2;
  const hitsToBreakBase = baseHp > 0 ? Math.max(1, Math.ceil(baseHp / Math.max(1, avgAp))) : 0;
  const hitsNeededToKill = hitsToBreakBase + def.shields.length + 1;

  // Blockers can only intercept non-High-Maneuver hits; held counters can stop either
  const blockableHits = Math.max(0, totalIncomingHits - unblockableHits);
  const afterBlockers = Math.max(0, blockableHits - activeBlockers) + unblockableHits;
  const effectiveHits = Math.max(0, afterBlockers - counterShield);

  const unblockedSurplus = effectiveHits - hitsNeededToKill;
  const isLethalThreat = totalIncomingHits > 0 && effectiveHits >= hitsNeededToKill;
  const isDangerouslyExposed =
    totalIncomingHits > 0 &&
    !isLethalThreat &&
    defenseLayers <= 2 &&
    effectiveHits >= Math.max(1, hitsNeededToKill - 1);

  return {
    isLethalThreat,
    isDangerouslyExposed,
    unblockedSurplus,
    unblockableCount: unblockableHits,
    activeBlockers,
    defenseLayers,
    counterShield,
  };
}

function shieldCurveValue(shields: number): number {
  // Progressive shield value: early shields (4-6) allow profitable board-control value trades,
  // while keeping strong tempo pressure and making the last 1-2 shields top priority!
  let total = 0;
  for (let i = 1; i <= shields; i++) {
    total += i === 1 ? 440 : i === 2 ? 330 : i === 3 ? 245 : 205;
  }
  return total;
}

export function evaluateState(state: GameState, seat: Seat, tacticalHard = false): number {
  if (state.winner !== null) {
    return state.winner === seat ? 100_000 - state.turn * 10 : -100_000 + state.turn * 10;
  }

  const me = state.players[seat];
  const oppSeat = otherSeat(seat);
  const opp = state.players[oppSeat];
  let score = 0;

  // 1. Shields & Base (core life economy; Hard AI uses progressive shield curve so it controls high-value units before racing!)
  if (tacticalHard) {
    score += shieldCurveValue(me.shields.length) - shieldCurveValue(opp.shields.length);
  } else {
    score += me.shields.length * 240 - opp.shields.length * 245;
  }
  if (me.base) {
    const bHp = Math.max(0, getCardOrTokenMeta(me.base.cardId).hp - me.base.damage);
    const lowShieldBaseBonus = tacticalHard && me.shields.length <= 2 ? 220 : 0;
    score += 170 + bHp * 28 + lowShieldBaseBonus;
  }
  if (opp.base) {
    const bHp = Math.max(0, getCardOrTokenMeta(opp.base.cardId).hp - opp.base.damage);
    score -= 175 + bHp * 26;
  }
  if (opp.shields.length === 0 && !opp.base) score += 320;
  if (me.shields.length === 0 && !me.base) score -= tacticalHard ? 520 : 280;

  // 2. Battle Area Units
  if (tacticalHard) {
    for (const u of me.units) {
      score += unitThreatScore(state, seat, u, opp.shields.length, Boolean(opp.base));
    }
    for (const u of opp.units) {
      // Board-control emphasis: removing opponent's high-AP/high-value threats beats equal stats
      score -= Math.round(unitThreatScore(state, oppSeat, u, me.shields.length, Boolean(me.base)) * 1.1);
    }
    // Board presence advantage: owning more bodies compounds value trades and lethal pressure!
    score += (me.units.length - opp.units.length) * 32;

    // Rested-unit vulnerability: during our Main Phase, recognize if resting a unit exposes it
    // to a clean free kill on opponent's upcoming turn (encourages clean trades over reckless pokes!)
    if (state.activeSeat === seat && state.phase === 'main' && !state.battle && opp.units.length > 0) {
      const oppAttackers = opp.units
        .filter(eu => !(eu.rested && eu.cantUnrestNextStart))
        .map(eu => {
          const es = getEffectiveStats(state, oppSeat, eu);
          const { persistentAp } = splitUnitAp(state, oppSeat, eu);
          return { ap: persistentAp, hp: es.currentHp, fs: es.keywords.firstStrike };
        });
      let vulnerableCount = 0;
      for (const myU of me.units) {
        if (!myU.rested) continue;
        const ms = getEffectiveStats(state, seat, myU);
        const { persistentAp: myAp } = splitUnitAp(state, seat, myU);
        const getsCleanKilled = oppAttackers.some(
          ea => ea.ap >= ms.currentHp && (ea.fs || myAp < ea.hp)
        );
        if (getsCleanKilled) vulnerableCount++;
      }
      if (vulnerableCount > 0) {
        score -= Math.min(vulnerableCount, oppAttackers.length) * 26;
      }
    }
  } else {
    for (const u of me.units) {
      const s = getEffectiveStats(state, seat, u);
      const { persistentAp, usableTempAp } = splitUnitAp(state, seat, u);
      let val = persistentAp * 42 + usableTempAp * 14 + s.currentHp * 24 + 45;
      if (s.isLinked) val += 38;
      else if (s.isPaired) val += 20;
      if (s.keywords.blocker) val += 30 + (!u.rested ? 18 : 0);
      if (s.keywords.highManeuver) val += 28;
      if (s.keywords.suppression) val += 44;
      if (s.keywords.firstStrike) val += 26;
      val += s.keywords.breach * 14 + s.keywords.repair * 12 + s.keywords.support * 10;
      if (!u.rested) val += 10;
      score += val;
    }

    for (const u of opp.units) {
      const s = getEffectiveStats(state, oppSeat, u);
      const { persistentAp, usableTempAp } = splitUnitAp(state, oppSeat, u);
      let val = persistentAp * 50 + usableTempAp * 14 + s.currentHp * 24 + 48;
      if (persistentAp >= 4) val += (persistentAp - 3) * 28;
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
  }

  // 3. Hard AI Defensive Awareness: Crack-back Lethal Prevention, Blocker Holding & Counter Reservation!
  if (tacticalHard) {
    const threat = assessIncomingLethalThreat(state, seat);

    if (threat.isLethalThreat) {
      // Huge penalty for leaving yourself open to an opponent alpha strike next turn!
      score -= 1900 + Math.max(0, threat.unblockedSurplus) * 420;
    } else if (threat.isDangerouslyExposed) {
      score -= 620;
    }

    // Extra value for keeping upright Blockers when opponent has attackers and shields are low
    if (opp.units.length > 0 && threat.defenseLayers <= 3) {
      const neededBlockers = Math.min(threat.activeBlockers, Math.max(1, opp.units.length));
      score += neededBlockers * (threat.defenseLayers <= 1 ? 340 : threat.defenseLayers === 2 ? 210 : 110);
    }

    // Reward holding live defensive 【Action】 Commands WITH open Resources when enemy has threats
    const myCounters = countReadyDefensiveCounters(state, seat);
    if (myCounters.count > 0 && (opp.units.length > 0 || threat.defenseLayers <= 3)) {
      const urgency = threat.defenseLayers <= 2 ? 1.75 : threat.defenseLayers <= 3 ? 1.3 : 1.0;
      score += Math.round(myCounters.bestValue * urgency + (myCounters.count - 1) * 45);
    }

    // Also discount temporary turn-only enemy AP debuffs during our OWN turn when not in battle,
    // so AI doesn't burn Unforeseen Incident on Main Phase for fake static score!
    if (state.activeSeat === seat && state.phase === 'main' && !state.battle) {
      for (const eu of opp.units) {
        if ((eu.tempApEnemyDebuffTurn ?? 0) > 0) {
          score -= eu.tempApEnemyDebuffTurn * 38;
        }
      }
    }
  }

  // 4. Hand & Resources (capped hand value, deck-out protection)
  score += Math.min(me.hand.length, 8) * 26 - Math.min(opp.hand.length, 8) * 24;
  score += me.resources.length * 36 - opp.resources.length * 34;
  score += me.resources.filter(r => !r.rested).length * (tacticalHard ? 10 : 6);

  // Deck-out safety (KB gotcha: prevent self-deck-out)
  if (me.deck.length <= 5) score -= (6 - me.deck.length) * 160;
  if (opp.deck.length <= 4) score += (5 - opp.deck.length) * 80;

  // Purple trash synergy bonus
  if (me.trash.length >= 3) score += Math.min(me.trash.length, 10) * 3;

  return score;
}

/**
 * Fast-forward a combat state (`battle_block` / `battle_action`) through remaining passes
 * so Hard AI evaluates the ACTUAL post-Damage-Step board (exact KOs, Base/Shield breaks, Lethal!)
 * instead of stopping prematurely before combat damage resolves!
 */
function previewPostBattleState(state: GameState): GameState {
  let cur = state;
  let guard = 0;
  while (
    cur.winner === null &&
    cur.pending === null &&
    cur.phase === 'battle_action' &&
    guard < 4
  ) {
    cur = apply(cur, { type: 'PASS_ACTION_STEP' });
    guard++;
  }
  return cur;
}

function actionPrior(state: GameState, seat: Seat, act: Action, tacticalHard = false): number {
  const me = state.players[seat];
  const opp = state.players[otherSeat(seat)];

  switch (act.type) {
    case 'DEPLOY_UNIT': {
      if (act.scrapUnitUid) return -15;
      if (tacticalHard) {
        const c = me.hand.find(x => x.uid === act.cardUid);
        const def = c ? CARDS[c.cardId] : null;
        // Prioritize deploying Blockers when low on shields!
        if (def?.keywords.some(k => k.name === 'Blocker') && me.shields.length <= 2) {
          return 48;
        }
      }
      return 14;
    }
    case 'PAIR_PILOT':
      return 18;
    case 'PLAY_COMMAND': {
      const c = me.hand.find(x => x.uid === act.cardUid);
      const def = c ? CARDS[c.cardId] : null;
      // Gate draw commands when deck is low
      if (def?.id === 'GD01-100' && me.deck.length <= 7) return -180;
      if ((def?.id === 'GD01-118' || def?.id === 'GD05-111') && me.deck.length <= 7) return -180;
      if (def?.id === 'GD05-114' && !act.asPilotTargetUid) {
        // Clears both sides: only worth it when the enemy loses more
        const small = (s: Seat) => state.players[s].units.filter(u => getEffectiveStats(state, s, u).level <= 4).length;
        if (small(otherSeat(seat)) <= small(seat)) return -200;
      }

      if (tacticalHard && def && state.phase === 'main' && !act.asPilotTargetUid) {
        // Never waste Unforeseen Incident (AP-3 this turn) in Main Phase unless we are actively battling a rested enemy!
        if (def.id === 'ST01-014') {
          const hasRestedEnemy = opp.units.some(u => u.rested);
          const hasReadyAttacker = me.units.some(u => !u.rested);
          if (!hasRestedEnemy || !hasReadyAttacker) return -260;
          return -90; // Still strongly prefer holding for opponent's attack!
        }
        // Combat tricks (+AP this turn) should not be wasted when no ready attacker exists
        if (COMBAT_TRICK_BUFF_IDS.has(def.id)) {
          const hasReadyAttacker = me.units.some(u => !u.rested);
          if (!hasReadyAttacker) return -220;
        }
        // When low on shields and opponent has active threats, gently prefer holding Action counters for defense
        // unless Main Phase removal kills a lethal/high-value threat right now (evaluated by exact state delta!)
        if (DEFENSIVE_COUNTER_IDS.has(def.id) && me.shields.length <= 3) {
          return -18;
        }
      }
      return 10;
    }
    case 'DEPLOY_BASE':
      // Avoid replacing a healthy full-HP real Base unless current base is EX-BASE or damaged
      if (me.base && !me.base.isToken && me.base.damage === 0) return -60;
      if (tacticalHard && me.shields.length <= 2) return 55;
      return 12;
    case 'ACTIVATE_ABILITY': {
      // Prevent mutual <Support> / CGS Mobile Worker rest-locks that strand all attackers!
      if (act.abilityKey === 'SUPPORT' || act.abilityKey === 'ST05-003-PING') {
        const src = me.units.find(u => u.uid === act.sourceUid);
        if (!src) return -100;
        const srcStats = getEffectiveStats(state, seat, src);
        const buffAmt = act.abilityKey === 'SUPPORT' ? srcStats.keywords.support : 1;

        // Only consider resting to buff if ANOTHER friendly unit can actually attack THIS turn!
        const attackReadyAllies = me.units.filter(
          u => u.uid !== src.uid && canUnitAttackNow(state, seat, u)
        );
        if (attackReadyAllies.length === 0) {
          return -600;
        }

        const srcCanAttack = canUnitAttackNow(state, seat, src);
        // If supporter is summoning-sick (cannot attack this turn anyway), tapping it for <Support> is FREE value!
        if (!srcCanAttack) {
          return 28;
        }

        // If supporter CAN attack, only support when +buffAmt crosses a real kill or base-break threshold!
        const oppSeat = otherSeat(seat);
        const oppBaseHp = opp.base ? Math.max(0, getCardOrTokenMeta(opp.base.cardId).hp - opp.base.damage) : 0;
        let unlocksThreshold = false;
        for (const ally of attackReadyAllies) {
          const aStats = getEffectiveStats(state, seat, ally);
          for (const eu of opp.units) {
            if (!eu.rested) continue;
            const eStats = getEffectiveStats(state, oppSeat, eu);
            if (aStats.ap < eStats.currentHp && aStats.ap + buffAmt >= eStats.currentHp) {
              unlocksThreshold = true;
              break;
            }
          }
          if (unlocksThreshold) break;
          // Breaking Base in one swing is useful when we have Breach/High-Maneuver or extra attackers to follow up
          if (
            oppBaseHp > 0 &&
            aStats.ap < oppBaseHp &&
            aStats.ap + buffAmt >= oppBaseHp &&
            (attackReadyAllies.length >= 2 || aStats.keywords.breach > 0 || aStats.keywords.highManeuver)
          ) {
            unlocksThreshold = true;
            break;
          }
        }
        return unlocksThreshold ? 6 : -95;
      }
      return 8;
    }
    case 'DECLARE_ATTACK': {
      const attacker = me.units.find(u => u.uid === act.attackerUid);
      const aStats = attacker ? getEffectiveStats(state, seat, attacker) : null;
      const oppSeat = otherSeat(seat);

      // Immediate lethal on empty shields & no base always takes top priority!
      if (act.target.kind === 'player' && !opp.base && opp.shields.length === 0) {
        return 220;
      }

      if (tacticalHard) {
        // Do NOT give a blind attack bonus to an upright Blocker when we are defending low shields!
        if (aStats?.keywords.blocker && opp.units.length > 0 && me.shields.length <= 2) {
          return -35;
        }
        if (act.target.kind === 'unit' && attacker && aStats) {
          const targetUid = act.target.unitUid;
          const targetU = opp.units.find(u => u.uid === targetUid);
          if (targetU) {
            const tStats = getEffectiveStats(state, oppSeat, targetU);
            const killsTarget = aStats.ap >= tStats.currentHp;
            const attackerSurvives =
              (aStats.keywords.firstStrike && killsTarget) || tStats.ap < aStats.currentHp;
            const myVal = unitThreatScore(state, seat, attacker, opp.shields.length, Boolean(opp.base));
            const targetVal = unitThreatScore(state, oppSeat, targetU, me.shields.length, Boolean(me.base));

            if (killsTarget && attackerSurvives) {
              // Clean 2-for-1 kill: eliminate enemy threat while keeping our unit alive!
              return 36;
            }
            if (killsTarget && targetVal > myVal * 1.25) {
              // Value trade-up (e.g. 2/1 destroying a rested 5/2 or boss unit!)
              return 38;
            }
            if (killsTarget) {
              return 18;
            }
            if (!attackerSurvives) {
              // Avoid chump-suiciding without killing unless 2-ply follow-up finishes a huge boss
              return -22;
            }
            return 10;
          }
        }
      } else if (act.target.kind === 'unit' && attacker && aStats) {
        const targetUid = act.target.unitUid;
        const targetU = opp.units.find(u => u.uid === targetUid);
        if (targetU) {
          const tStats = getEffectiveStats(state, oppSeat, targetU);
          const killsTarget = aStats.ap >= tStats.currentHp;
          const survives = (aStats.keywords.firstStrike && killsTarget) || tStats.ap < aStats.currentHp;
          if (killsTarget && (survives || tStats.ap >= aStats.ap + 2)) {
            return 44;
          }
        }
      }
      // Encourage attacking over staring at a full board (KB gotcha: annals-of-scrivenearth idle-board fix)
      return 22;
    }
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

function onePlyBestScore(
  state: GameState,
  seat: Seat,
  maxCandidates = 12,
  tacticalHard = false
): number {
  if (state.winner !== null) return evaluateState(state, seat, tacticalHard);
  const acting = getActingSeat(state);
  const acts = sampleEvenStride(legalActions(state), maxCandidates);
  if (acts.length === 0) return evaluateState(state, seat, tacticalHard);

  const maximize = acting === seat;
  let best = maximize ? -Infinity : Infinity;
  for (const a of acts) {
    let val: number;
    if (tacticalHard && maximize) {
      const res = scoreHardImmediate(state, seat, a);
      val = res.score;
    } else {
      let next = apply(state, a);
      if (tacticalHard && (state.phase === 'battle_block' || state.phase === 'battle_action')) {
        next = previewPostBattleState(next);
      }
      val =
        evaluateState(next, seat, tacticalHard) + (maximize ? actionPrior(state, seat, a, tacticalHard) * 0.4 : 0);
    }
    if (maximize ? val > best : val < best) best = val;
  }
  return best;
}

/**
 * Evaluate a Hard AI candidate after resolving its immediate pending choice (if owned by `seat`)
 * and previewing post-Damage-Step combat outcomes when in Block/Battle-Action windows.
 */
function scoreHardImmediate(state: GameState, seat: Seat, act: Action): { next: GameState; score: number } {
  const rawNext = apply(state, act);
  if (rawNext.winner === seat) {
    return { next: rawNext, score: 100_000 - rawNext.turn * 10 };
  }

  // If this move opened a pending choice for us (e.g. Command target pick during battle_action or main),
  // find our best target choice and evaluate the post-battle outcome!
  if (rawNext.pending && rawNext.pending.seat === seat) {
    const choiceActs = sampleEvenStride(legalActions(rawNext), 14);
    let bestScore = -Infinity;
    let bestResolved = rawNext;
    for (const ca of choiceActs) {
      let afterChoice = apply(rawNext, ca);
      if (afterChoice.phase === 'battle_block') {
        afterChoice = worstDefenderBlockOutcome(afterChoice, seat);
      } else if (afterChoice.phase === 'battle_action') {
        afterChoice = previewPostBattleState(afterChoice);
      }
      const sc = evaluateState(afterChoice, seat, true);
      if (sc > bestScore) {
        bestScore = sc;
        bestResolved = afterChoice;
      }
    }
    return { next: bestResolved, score: bestScore + actionPrior(state, seat, act, true) };
  }

  // If our attack entered defender's Block Step, simulate defender's best Blocker response!
  if (act.type === 'DECLARE_ATTACK' && rawNext.phase === 'battle_block') {
    const worst = worstDefenderBlockOutcome(rawNext, seat);
    return { next: worst, score: evaluateState(worst, seat, true) + actionPrior(state, seat, act, true) };
  }

  // In Block Step or Battle Action Step, preview straight through the Damage Step so we see exact survival/KO!
  if (state.phase === 'battle_block' || state.phase === 'battle_action') {
    const postBattle = previewPostBattleState(rawNext);
    return { next: postBattle, score: evaluateState(postBattle, seat, true) + actionPrior(state, seat, act, true) };
  }

  // When attacking in Main Phase, if it entered battle_action with no pending blocker, preview Damage Step
  if (act.type === 'DECLARE_ATTACK' && rawNext.phase === 'battle_action') {
    const postBattle = previewPostBattleState(rawNext);
    return { next: postBattle, score: evaluateState(postBattle, seat, true) + actionPrior(state, seat, act, true) };
  }

  return {
    next: rawNext,
    score: evaluateState(rawNext, seat, true) + actionPrior(state, seat, act, true),
  };
}

function worstDefenderBlockOutcome(blockState: GameState, attackerSeat: Seat): GameState {
  const blockActs = sampleEvenStride(legalActions(blockState), 6);
  let worstState = blockState;
  let worstScore = Infinity;
  for (const ba of blockActs) {
    const afterBlock = previewPostBattleState(apply(blockState, ba));
    const sc = evaluateState(afterBlock, attackerSeat, true);
    if (sc < worstScore) {
      worstScore = sc;
      worstState = afterBlock;
    }
  }
  return worstState;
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
      const val = evaluateState(next, seat, false) + (r.value - 0.5) * 900;
      if (val > bestScore) {
        bestScore = val;
        bestAct = act;
      }
    }
    return bestAct;
  }

  // Normal AI: clean 1-ply exact state-delta simulation scored against do-nothing baseline
  if (difficulty === 'normal') {
    const candidates = sampleEvenStride(acts, 32);
    let bestAct = candidates[0];
    let bestScore = -Infinity;
    for (const act of candidates) {
      let next = apply(state, act);
      if (act.type === 'DECLARE_ATTACK' && next.phase === 'battle_action') {
        next = previewPostBattleState(next);
      }
      let val = evaluateState(next, seat, false) + actionPrior(state, seat, act, false);
      if (next.pending && next.pending.seat === seat) {
        val = onePlyBestScore(next, seat, 10, false) + actionPrior(state, seat, act, false);
      }
      if (val > bestScore) {
        bestScore = val;
        bestAct = act;
      }
    }
    return bestAct;
  }

  // Hard AI: tactical 2-ply rollout with crack-back lethal defense, blocker preservation,
  // board-control value trading, Support discipline, defensive Action counter holding, and post-Damage-Step combat preview!
  const candidates = sampleEvenStride(acts, 48);
  const scored1: { act: Action; next: GameState; score1: number }[] = [];
  for (const act of candidates) {
    const { next, score } = scoreHardImmediate(state, seat, act);
    if (next.winner === seat) return act;
    scored1.push({ act, next, score1: score });
  }
  scored1.sort((a, b) => b.score1 - a.score1);

  // Always keep END_MAIN_PHASE / PASS_ACTION_STEP in the top lines so holding blockers/counters is never pruned!
  const topLines = scored1.slice(0, 14);
  const holdAction = scored1.find(x => x.act.type === 'END_MAIN_PHASE' || x.act.type === 'PASS_ACTION_STEP');
  if (holdAction && !topLines.includes(holdAction)) {
    topLines.push(holdAction);
  }

  let bestAct = topLines[0].act;
  let bestScore = -Infinity;

  for (const item of topLines) {
    let val = item.score1;
    if (item.next.winner === null) {
      const sameSeat = getActingSeat(item.next) === seat;
      if (sameSeat && item.next.phase === 'main') {
        // Explore own combo follow-up (Deploy + Pair Link + Attack, or Remove Threat + Hold Blocker!)
        const ply2 = onePlyBestScore(item.next, seat, 22, true);
        val = Math.max(item.score1, item.score1 * 0.25 + ply2 * 0.75);
      } else if (item.next.phase === 'battle_block' || item.next.phase === 'battle_action') {
        // Evaluate defender's sharpest Block / Action counter response!
        val = onePlyBestScore(item.next, seat, 12, true);
      } else {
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
