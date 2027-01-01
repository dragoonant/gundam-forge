import { CARDS } from '../data/cards.ts';
import {
  dealDamageToShieldArea,
  dealDamageToUnit,
  destroyUnit,
  drawCards,
  logEvent,
  mintUid,
  pushTrigger,
  refreshHiddenUid,
} from './combat.ts';
import {
  deployBaseInstance,
  deployUnitInstance,
  executeActivateAbility,
  getLegalActivates,
  onAttackerDestroyedEnemyUnit,
  processTriggerQueue,
  resolveCommandEffect,
  resolvePendingChoice,
  setPending,
  triggerEndStepEffects,
} from './effects.ts';
import {
  canAttackTarget,
  canCommandTargetExist,
  getCardOrTokenMeta,
  getEffectivePlayCost,
  getEffectiveStats,
  isUnitLinked,
  otherSeat,
} from './query.ts';
import {
  canPayCost,
  countExResources,
  payResourceCost,
  payResourceCostDetailed,
  placeExResource,
  placeResourceFromDeck,
} from './resources.ts';
import { shuffleDeterministic } from './rng.ts';
import type {
  Action,
  CardInstance,
  GameState,
  MatchConfig,
  PlayerState,
  PlayerView,
  ReplayTrace,
  Seat,
} from './types.ts';

export const ENGINE_VERSION = 1;

function makeInitialPlayer(
  seat: Seat,
  deckIds: string[],
  deckId: string,
  deckName: string,
  startUid: number,
  seed: number
): { player: PlayerState; nextUid: number; nextSeed: number } {
  let uid = startUid;
  const instances: CardInstance[] = deckIds.map(cardId => ({
    uid: `c-${uid++}`,
    cardId,
    owner: seat,
  }));
  const shuf = shuffleDeterministic(instances, seed);
  const deck = shuf.items;
  const hand = deck.splice(0, 5); // Starting hand of 5 cards (Q10)

  const player: PlayerState = {
    seat,
    deckId,
    deckName,
    deck,
    hand,
    shields: [], // Placed after both players finish Mulligan (Q8, Q10)
    base: {
      uid: `exb-${uid++}`,
      cardId: 'EX-BASE',
      isToken: true,
      owner: seat,
      rested: false,
      damage: 0,
      usedAbilitiesThisTurn: [],
    },
    units: [],
    resources: [],
    resourceDeckCount: 10, // Q5: 10-card Resource Deck
    trash: [],
    exile: [],
    mulliganDone: false,
    drewWithEffectThisTurn: false,
    activatedSpecialMoveThisTurn: false,
    usedGlobalOncePerTurn: [],
  };
  return { player, nextUid: uid, nextSeed: shuf.nextSeed };
}

export function createMatch(config: MatchConfig): GameState {
  const firstSeat: Seat = config.firstSeat ?? ((Math.abs(config.seed) % 2) as Seat);
  const p0Res = makeInitialPlayer(0, config.decks[0], config.deckIds[0], config.deckNames[0], 1, config.seed ^ 0x13579bdf);
  const p1Res = makeInitialPlayer(
    1,
    config.decks[1],
    config.deckIds[1],
    config.deckNames[1],
    p0Res.nextUid,
    p0Res.nextSeed ^ 0x2468ace0
  );

  const state: GameState = {
    version: ENGINE_VERSION,
    seed: config.seed,
    rngSeed: p1Res.nextSeed,
    nextUid: p1Res.nextUid,
    turn: 1,
    activeSeat: firstSeat,
    firstSeat,
    phase: 'mulligan',
    players: [p0Res.player, p1Res.player],
    battle: null,
    endActionPrioritySeat: otherSeat(firstSeat),
    endActionConsecutivePasses: 0,
    pending: null,
    triggerQueue: [],
    autoPassActionSteps: config.autoPassActionSteps ?? true,
    winner: null,
    winReason: null,
    log: [],
    actionHistory: [],
  };

  logEvent(
    state,
    'MATCH_START',
    firstSeat,
    `Match started: ${config.deckNames[0]} vs ${config.deckNames[1]}. Player ${firstSeat + 1} goes first.`
  );
  return state;
}

function finishSetupAndStartGame(state: GameState): void {
  // Q8: Top 6 cards of deck placed face-down into Shield Section so top card of deck becomes bottom Shield
  for (const seat of [0, 1] as Seat[]) {
    const p = state.players[seat];
    for (let i = 0; i < 6; i++) {
      if (p.deck.length > 0) {
        p.shields.unshift(p.deck.shift()!);
      }
    }
  }
  // Q12: Player Two begins with 1 EX Resource in their Resource Area
  const secondSeat = otherSeat(state.firstSeat);
  placeExResource(state, secondSeat, false);
  logEvent(
    state,
    'RESOURCE_ADD',
    secondSeat,
    `Player ${secondSeat + 1} placed 1 starting EX Resource and both players deployed 6 Shields & EX Base (0/3).`
  );

  state.activeSeat = state.firstSeat;
  state.turn = 1;
  beginTurn(state, state.firstSeat);
}

function beginTurn(state: GameState, seat: Seat): void {
  if (state.winner !== null) return;
  const p = state.players[seat];
  state.activeSeat = seat;
  p.drewWithEffectThisTurn = false;
  p.activatedSpecialMoveThisTurn = false;
  p.usedGlobalOncePerTurn = [];

  // 1. Start Phase: Set all rested friendly cards active (Q13)
  for (const r of p.resources) r.rested = false;
  if (p.base) {
    p.base.rested = false;
    p.base.usedAbilitiesThisTurn = [];
  }
  for (const u of p.units) {
    if (u.cantUnrestNextStart) {
      u.cantUnrestNextStart = false;
    } else {
      u.rested = false;
    }
    u.usedAbilitiesThisTurn = [];
  }

  logEvent(state, 'PHASE_CHANGE', seat, `--- Turn ${state.turn}: Player ${seat + 1}'s Turn ---`);

  // 2. Draw Phase: Mandatory draw 1 (including Player 1 Turn 1, Q14-Q15)
  drawCards(state, seat, 1, false);
  if (state.winner !== null) return;

  // 3. Resource Phase: Mandatory place 1 Resource from Resource Deck (Q18-Q20)
  if (placeResourceFromDeck(state, seat, false)) {
    logEvent(
      state,
      'RESOURCE_ADD',
      seat,
      `Player ${seat + 1} placed 1 Resource (${p.resources.length} total, ${p.resourceDeckCount} left in Resource Deck).`
    );
  }

  // 4. Main Phase
  state.phase = 'main';
}

function hasPlayableActionCommand(state: GameState, seat: Seat): boolean {
  const p = state.players[seat];
  for (const c of p.hand) {
    const def = CARDS[c.cardId];
    if (!def || def.type !== 'COMMAND' || !def.timings.includes('Action')) continue;
    const { level, cost } = getEffectivePlayCost(state, seat, def.id, 'hand');
    if (canPayCost(state, seat, level, cost) && canCommandTargetExist(state, seat, def.id)) {
      return true;
    }
  }
  if (getLegalActivates(state, seat).length > 0) {
    return true;
  }
  return false;
}

function advanceBattleSteps(state: GameState): void {
  while (state.winner === null && state.pending === null) {
    processTriggerQueue(state);
    if (state.winner !== null || state.pending !== null) return;
    if (!state.battle) return;

    const b = state.battle;
    const attPlayer = state.players[b.attackerSeat];
    const defPlayer = state.players[b.defenderSeat];
    const attacker = attPlayer.units.find(u => u.uid === b.attackerUid);
    const targetUid = b.target.kind === 'unit' ? b.target.unitUid : null;
    const targetGone = targetUid !== null && !defPlayer.units.some(u => u.uid === targetUid);

    // Q33: If attacker or target Unit left play, skip directly to Battle End Step
    if (!attacker || targetGone) {
      finishBattleEndStep(state);
      return;
    }

    if (state.phase === 'main') {
      // Transition from Attack Step -> Block Step
      const aStats = getEffectiveStats(state, b.attackerSeat, attacker);
      const canBeBlocked =
        !aStats.keywords.highManeuver &&
        defPlayer.units.some(
          u =>
            !u.rested &&
            getEffectiveStats(state, b.defenderSeat, u).keywords.blocker &&
            targetUid !== u.uid &&
            !(attacker.damagedEnemiesCantBlockThisTurn && u.damage > 0)
        );
      if (canBeBlocked) {
        state.phase = 'battle_block';
        return;
      }
      // Skip directly to Battle Action Step
      enterBattleActionStep(state);
      return;
    } else if (state.phase === 'battle_action') {
      // Wait for action step input unless auto-passed
      if (!tryAutoPassBattleAction(state)) return;
    } else {
      return;
    }
  }
}

function enterBattleActionStep(state: GameState): void {
  if (!state.battle) return;
  state.phase = 'battle_action';
  state.battle.actionPrioritySeat = state.battle.defenderSeat; // Non-active player goes first!
  state.battle.consecutivePasses = 0;
  tryAutoPassBattleAction(state);
}

function isBattleParticipantGone(state: GameState): boolean {
  const b = state.battle;
  if (!b) return true;
  const attacker = state.players[b.attackerSeat].units.find(u => u.uid === b.attackerUid);
  if (!attacker) return true;
  if (b.target.kind === 'unit') {
    const tUid = b.target.unitUid;
    if (!state.players[b.defenderSeat].units.some(u => u.uid === tUid)) return true;
  }
  return false;
}

function tryAutoPassBattleAction(state: GameState): boolean {
  if (!state.battle || state.phase !== 'battle_action') return false;
  if (isBattleParticipantGone(state)) {
    finishBattleEndStep(state);
    return true;
  }
  if (!state.autoPassActionSteps) return false;

  while (state.battle && state.phase === 'battle_action' && state.pending === null && state.winner === null) {
    if (isBattleParticipantGone(state)) {
      finishBattleEndStep(state);
      return true;
    }
    const prio = state.battle.actionPrioritySeat;
    if (hasPlayableActionCommand(state, prio)) return false;
    state.battle.consecutivePasses += 1;
    if (state.battle.consecutivePasses >= 2) {
      resolveBattleDamageStep(state);
      return true;
    }
    state.battle.actionPrioritySeat = otherSeat(prio);
  }
  return false;
}

function resolveBattleDamageStep(state: GameState): void {
  const b = state.battle;
  if (!b || b.damageResolved) return;
  b.damageResolved = true; // Critical audit fix #1: never execute Damage Step twice!
  const attSeat = b.attackerSeat;
  const defSeat = b.defenderSeat;
  const attacker = state.players[attSeat].units.find(u => u.uid === b.attackerUid);
  if (!attacker) {
    finishBattleEndStep(state);
    return;
  }
  const aStats = getEffectiveStats(state, attSeat, attacker);
  const attackerSnap = {
    uid: attacker.uid,
    cardId: attacker.cardId,
    isToken: attacker.isToken,
    level: aStats.level,
    traits: aStats.traits,
    pilotCardId: attacker.pilot?.cardId ?? null,
    drawOnDestroyThisTurn: attacker.drawOnDestroyThisTurn,
    usedAbilitiesThisTurn: attacker.usedAbilitiesThisTurn,
  };

  if (b.target.kind === 'unit') {
    const bTarget = b.target;
    const defender = state.players[defSeat].units.find(u => u.uid === bTarget.unitUid);
    if (!defender) {
      finishBattleEndStep(state);
      return;
    }
    const dStats = getEffectiveStats(state, defSeat, defender);
    const attackerPreRef = attacker;
    let defenderDestroyed = false;
    let attackerDestroyed = false;

    if (aStats.keywords.firstStrike) {
      // Q39, Q61-Q62: Attacker deals damage first; if defender survives, recompute its AP before counter-damage (audit #9)!
      const rDef = dealDamageToUnit(state, defSeat, defender.uid, aStats.ap, {
        isBattle: true,
        sourceSeat: attSeat,
        sourceUnitUid: attacker.uid,
        sourceCardId: attacker.cardId,
        sourceLevel: aStats.level,
        sourceAp: aStats.ap,
        via: 'First Strike',
        deferDestroy: true,
      });
      defenderDestroyed = rDef.destroyed;
      if (defenderDestroyed) {
        // Resolve Breach & attacker's active-seat triggers BEFORE defender's 【Destroyed】 (Q56 & Q108)!
        if (aStats.keywords.breach > 0 && state.activeSeat === attSeat) {
          logEvent(state, 'BREACH_DAMAGE', attSeat, `${aStats.name} triggered <Breach ${aStats.keywords.breach}>!`, {
            cardId: attackerPreRef.cardId,
            slotIndex: attackerPreRef.slotIndex,
            targetSeat: defSeat,
            targetZone: state.players[defSeat].base ? 'base' : 'shield',
            detail: `<Breach ${aStats.keywords.breach}>`,
            amount: aStats.keywords.breach,
          });
          dealDamageToShieldArea(state, defSeat, aStats.keywords.breach, {
            isBattle: false,
            sourceSeat: attSeat,
            sourceUnitUid: attackerPreRef.uid,
            sourceUnitSnapshot: attackerSnap,
            via: 'Breach',
          });
        }
        onAttackerDestroyedEnemyUnit(state, attSeat, attackerPreRef, true);
        destroyUnit(state, defSeat, defender.uid, 'battle', attSeat);
      } else if (state.winner === null) {
        const dStatsAfter = getEffectiveStats(state, defSeat, defender);
        dealDamageToUnit(state, attSeat, attacker.uid, dStatsAfter.ap, {
          isBattle: true,
          sourceSeat: defSeat,
          sourceUnitUid: defender.uid,
          sourceCardId: defender.cardId,
          sourceLevel: dStatsAfter.level,
          sourceAp: dStatsAfter.ap,
          via: 'Battle',
        });
      }
    } else {
      // Simultaneous battle damage (audit #6): compute BOTH hits before splicing lethal units!
      const rDef = dealDamageToUnit(state, defSeat, defender.uid, aStats.ap, {
        isBattle: true,
        sourceSeat: attSeat,
        sourceUnitUid: attacker.uid,
        sourceCardId: attacker.cardId,
        sourceLevel: aStats.level,
        sourceAp: aStats.ap,
        via: 'Battle',
        deferDestroy: true,
      });
      const rAtt = dealDamageToUnit(state, attSeat, attacker.uid, dStats.ap, {
        isBattle: true,
        sourceSeat: defSeat,
        sourceUnitUid: defender.uid,
        sourceCardId: defender.cardId,
        sourceLevel: dStats.level,
        sourceAp: dStats.ap,
        via: 'Battle',
        deferDestroy: true,
      });
      defenderDestroyed = rDef.destroyed;
      attackerDestroyed = rAtt.destroyed;

      // Q55, Q56, Q108: Active player's Breach & destroy-enemy triggers + active Destroyed queue ahead of standby Destroyed!
      if (defenderDestroyed && state.winner === null) {
        if (aStats.keywords.breach > 0 && state.activeSeat === attSeat) {
          logEvent(state, 'BREACH_DAMAGE', attSeat, `${aStats.name} triggered <Breach ${aStats.keywords.breach}>!`, {
            cardId: attackerPreRef.cardId,
            slotIndex: attackerPreRef.slotIndex,
            targetSeat: defSeat,
            targetZone: state.players[defSeat].base ? 'base' : 'shield',
            detail: `<Breach ${aStats.keywords.breach}>`,
            amount: aStats.keywords.breach,
          });
          dealDamageToShieldArea(state, defSeat, aStats.keywords.breach, {
            isBattle: false,
            sourceSeat: attSeat,
            sourceUnitUid: attackerPreRef.uid,
            sourceUnitSnapshot: attackerSnap,
            via: 'Breach',
          });
        }
        onAttackerDestroyedEnemyUnit(state, attSeat, attackerPreRef, true);
      }
      if (attackerDestroyed) destroyUnit(state, attSeat, attacker.uid, 'battle', defSeat);
      if (defenderDestroyed) destroyUnit(state, defSeat, defender.uid, 'battle', attSeat);
    }
  } else {
    // Attacking opposing player directly (Base -> Shields -> Win)
    dealDamageToShieldArea(state, defSeat, aStats.ap, {
      isBattle: true,
      isSuppression: aStats.keywords.suppression,
      sourceSeat: attSeat,
      sourceUnitUid: attacker.uid,
      sourceUnitSnapshot: attackerSnap,
      via: 'Attack',
    });
  }

  // Drain Burst / Destroyed triggers before ending battle
  processTriggerQueue(state);
  if (state.winner === null && state.pending === null) {
    finishBattleEndStep(state);
  }
}

function finishBattleEndStep(state: GameState): void {
  for (const s of [0, 1] as Seat[]) {
    for (const u of state.players[s].units) {
      u.tempApBattle = 0;
      u.tempApEnemyDebuffBattle = 0;
      u.tempKeywordsBattle = [];
      u.damageReductionBattle = 0;
      u.redirectBattleDmgTo = null;
    }
  }
  state.battle = null;
  if (state.winner === null) {
    state.phase = 'main';
  }
}

function enterEndPhase(state: GameState): void {
  state.phase = 'end_action';
  state.endActionPrioritySeat = otherSeat(state.activeSeat);
  state.endActionConsecutivePasses = 0;
  tryAutoPassEndAction(state);
}

function tryAutoPassEndAction(state: GameState): void {
  if (state.phase !== 'end_action') return;
  if (!state.autoPassActionSteps) return;
  while (state.phase === 'end_action' && state.pending === null && state.winner === null) {
    const prio = state.endActionPrioritySeat;
    if (hasPlayableActionCommand(state, prio)) return;
    state.endActionConsecutivePasses += 1;
    if (state.endActionConsecutivePasses >= 2) {
      runEndStepAndCleanup(state);
      return;
    }
    state.endActionPrioritySeat = otherSeat(prio);
  }
}

function runEndStepAndCleanup(state: GameState): void {
  if (state.winner !== null) return;
  const seat = state.activeSeat;
  triggerEndStepEffects(state, seat);
  processTriggerQueue(state);
  if (state.winner !== null || state.pending !== null) return;

  checkHandLimitAndAdvanceTurn(state);
}

function checkHandLimitAndAdvanceTurn(state: GameState): void {
  if (state.winner !== null || state.pending !== null) return;
  const seat = state.activeSeat;
  const p = state.players[seat];

  // Hand Step (Q16): If >10 cards in hand, discard down to 10
  if (p.hand.length > 10) {
    const excess = p.hand.length - 10;
    setPending(state, {
      seat,
      kind: 'DISCARD_CARDS',
      prompt: `Hand limit is 10 cards. Choose ${excess} card${excess > 1 ? 's' : ''} to discard.`,
      min: excess,
      max: excess,
      options: p.hand.map(c => ({ id: c.uid, label: CARDS[c.cardId].name, cardId: c.cardId })),
      continuation: { handler: 'DISCARD_SELECTED', data: {} },
    });
    return;
  }

  // Cleanup Step: expire "during this turn" effects & reset Once per Turn flags for BOTH players (audit #5!)
  for (const s of [0, 1] as Seat[]) {
    state.players[s].penelopeRestOnKillThisTurn = false;
    state.players[s].neoZeonSacrificeThisTurn = false;
    state.players[s].madeEnemyDiscardThisTurn = false;
    if (state.players[s].base) {
      state.players[s].base!.usedAbilitiesThisTurn = [];
    }
    for (const u of state.players[s].units) {
      u.tempApTurn = 0;
      u.tempApBattle = 0;
      u.tempApEnemyDebuffTurn = 0;
      u.tempApEnemyDebuffBattle = 0;
      u.tempKeywordsTurn = [];
      u.tempKeywordsBattle = [];
      u.usedAbilitiesThisTurn = [];
      u.cantAttackThisTurn = false;
      u.cantAttackPlayerThisTurn = false;
      u.canAttackActiveThisTurn = null;
      u.damageReductionNextTurn = 0;
      u.damageReductionTurn = 0;
      u.damageReductionBattle = 0;
      u.nextBattleDamageReductionTurn = 0;
      u.nextDamageIncreaseTurn = 0;
      u.damagedEnemiesCantBlockThisTurn = false;
      u.cherudimShieldKillThisTurn = false;
      u.tempAttackPingThisTurn = 0;
      u.redirectBattleDmgTo = null;
      u.drawOnDestroyThisTurn = false;
    }
  }

  state.turn += 1;
  beginTurn(state, otherSeat(seat));
}

// ============================================================
// LEGAL ACTIONS GENERATOR
// ============================================================

export function getActingSeat(state: GameState): Seat {
  if (state.pending) return state.pending.seat;
  if (state.phase === 'mulligan') {
    const p1 = state.firstSeat;
    return state.players[p1].mulliganDone ? otherSeat(p1) : p1;
  }
  if (state.phase === 'battle_block' && state.battle) return state.battle.defenderSeat;
  if (state.phase === 'battle_action' && state.battle) return state.battle.actionPrioritySeat;
  if (state.phase === 'end_action') return state.endActionPrioritySeat;
  return state.activeSeat;
}

function generateCombinations(ids: string[], min: number, max: number, cap = 24): string[][] {
  const results: string[][] = [];
  if (min === 0) results.push([]);
  if (max === 0 || ids.length === 0) return results;

  const backtrack = (start: number, cur: string[]) => {
    if (results.length >= cap) return;
    if (cur.length >= min && cur.length > 0) {
      results.push([...cur]);
    }
    if (cur.length === max) return;
    for (let i = start; i < ids.length; i++) {
      cur.push(ids[i]);
      backtrack(i + 1, cur);
      cur.pop();
      if (results.length >= cap) return;
    }
  };
  backtrack(0, []);
  return results;
}

export function legalActions(state: GameState): Action[] {
  if (state.winner !== null) return [];

  // 1. Pending Choice
  if (state.pending) {
    const ids = state.pending.options.map(o => o.id);
    const allowed = state.pending.allowedCounts ? new Set(state.pending.allowedCounts) : null;
    const rawCombos = generateCombinations(ids, state.pending.min, state.pending.max, 40);
    const combos = allowed ? rawCombos.filter(c => allowed.has(c.length)) : rawCombos;
    if (combos.length === 0) return [{ type: 'ANSWER_CHOICE', choiceIds: [] }];
    return combos.map(choiceIds => ({ type: 'ANSWER_CHOICE', choiceIds }));
  }

  // 2. Mulligan Phase
  if (state.phase === 'mulligan') {
    return [
      { type: 'MULLIGAN', keep: true },
      { type: 'MULLIGAN', keep: false },
    ];
  }

  // 3. Battle Block Step
  if (state.phase === 'battle_block' && state.battle) {
    const defSeat = state.battle.defenderSeat;
    const attUnit = state.players[state.battle.attackerSeat].units.find(x => x.uid === state.battle!.attackerUid);
    const targetUnitUid = state.battle.target.kind === 'unit' ? state.battle.target.unitUid : null;
    const actions: Action[] = [{ type: 'DECLARE_BLOCK', blockerUid: null }];
    for (const u of state.players[defSeat].units) {
      if (u.rested || u.uid === targetUnitUid) continue;
      if (attUnit?.damagedEnemiesCantBlockThisTurn && u.damage > 0) continue;
      if (getEffectiveStats(state, defSeat, u).keywords.blocker) {
        actions.push({ type: 'DECLARE_BLOCK', blockerUid: u.uid });
      }
    }
    return actions;
  }

  // 4. Battle Action Step or End Action Step
  if (state.phase === 'battle_action' || state.phase === 'end_action') {
    const prio = state.phase === 'battle_action' ? state.battle!.actionPrioritySeat : state.endActionPrioritySeat;
    const actions: Action[] = [{ type: 'PASS_ACTION_STEP' }];
    const p = state.players[prio];
    for (const c of p.hand) {
      const def = CARDS[c.cardId];
      if (!def || def.type !== 'COMMAND' || !def.timings.includes('Action')) continue;
      const { level, cost } = getEffectivePlayCost(state, prio, def.id, 'hand');
      if (canPayCost(state, prio, level, cost) && canCommandTargetExist(state, prio, def.id)) {
        actions.push({ type: 'PLAY_COMMAND', cardUid: c.uid });
      }
    }
    for (const act of getLegalActivates(state, prio)) {
      actions.push({ type: 'ACTIVATE_ABILITY', sourceUid: act.sourceUid, abilityKey: act.abilityKey });
    }
    return actions;
  }

  // 5. Main Phase
  const seat = state.activeSeat;
  const p = state.players[seat];
  const opp = state.players[otherSeat(seat)];
  const actions: Action[] = [];

  for (const c of p.hand) {
    const def = CARDS[c.cardId];
    if (!def) continue;
    const { level, cost } = getEffectivePlayCost(state, seat, def.id, 'hand');
    const affordable = canPayCost(state, seat, level, cost);

    if (def.type === 'UNIT') {
      if (affordable) {
        if (p.units.length < 6) {
          actions.push({ type: 'DEPLOY_UNIT', cardUid: c.uid });
        } else {
          // Q27: May scrap 1 existing friendly Unit to make room
          for (const existing of p.units) {
            actions.push({ type: 'DEPLOY_UNIT', cardUid: c.uid, scrapUnitUid: existing.uid });
          }
        }
      }
      // GD01-002 Unicorn Gundam (Destroy Mode) alt deploy cost: destroy 1 Lv.5 Link Unit with "Unicorn Mode" in name
      if (def.id === 'GD01-002') {
        for (const u of p.units) {
          const uMeta = getCardOrTokenMeta(u.cardId);
          if (isUnitLinked(u) && uMeta.name.includes('Unicorn Mode') && uMeta.level === 5) {
            actions.push({ type: 'DEPLOY_UNIT', cardUid: c.uid, altSacrificeUid: u.uid });
          }
        }
      }
    } else if (def.type === 'BASE') {
      if (affordable) {
        actions.push({ type: 'DEPLOY_BASE', cardUid: c.uid });
      }
    } else if (def.type === 'PILOT') {
      for (const u of p.units) {
        if (u.pilot !== null || u.cantPairPilot) continue;
        const freeChristina = def.id === 'GD03-085' && getCardOrTokenMeta(u.cardId).name.includes('Gundam NT-1');
        if (affordable || (freeChristina && canPayCost(state, seat, level, 0))) {
          actions.push({ type: 'PAIR_PILOT', cardUid: c.uid, targetUnitUid: u.uid });
        }
      }
    } else if (def.type === 'COMMAND') {
      if (affordable) {
        if (def.timings.includes('Main') && canCommandTargetExist(state, seat, def.id)) {
          actions.push({ type: 'PLAY_COMMAND', cardUid: c.uid });
        }
        // Q23: Command with 【Pilot】 can be paired onto an unpaired Unit during Main Phase
        if (def.commandPilotName) {
          for (const u of p.units) {
            if (u.pilot === null && !u.cantPairPilot) {
              actions.push({ type: 'PLAY_COMMAND', cardUid: c.uid, asPilotTargetUid: u.uid });
            }
          }
        }
      }
    }
  }

  // Activated abilities
  for (const act of getLegalActivates(state, seat)) {
    actions.push({ type: 'ACTIVATE_ABILITY', sourceUid: act.sourceUid, abilityKey: act.abilityKey });
  }

  // Attacks
  for (const u of p.units) {
    if (canAttackTarget(state, seat, u, { kind: 'player' }).ok) {
      actions.push({ type: 'DECLARE_ATTACK', attackerUid: u.uid, target: { kind: 'player' } });
    }
    for (const eu of opp.units) {
      if (canAttackTarget(state, seat, u, { kind: 'unit', unitUid: eu.uid }).ok) {
        actions.push({ type: 'DECLARE_ATTACK', attackerUid: u.uid, target: { kind: 'unit', unitUid: eu.uid } });
      }
    }
  }

  actions.push({ type: 'END_MAIN_PHASE' });
  return actions;
}

// ============================================================
// APPLY ACTION
// ============================================================

export function apply(prevState: GameState, action: Action): GameState {
  const state: GameState = structuredClone(prevState);
  if (state.winner !== null) return state;
  state.actionHistory.push(action);

  // 1. Answer Pending Choice
  if (action.type === 'ANSWER_CHOICE') {
    if (!state.pending) throw new Error('Illegal ANSWER_CHOICE: no pending choice.');
    const validIds = new Set(state.pending.options.map(o => o.id));
    const allowedSet = state.pending.allowedCounts ? new Set(state.pending.allowedCounts) : null;
    if (
      action.choiceIds.length < state.pending.min ||
      action.choiceIds.length > state.pending.max ||
      (allowedSet && !allowedSet.has(action.choiceIds.length)) ||
      action.choiceIds.some(id => !validIds.has(id)) ||
      new Set(action.choiceIds).size !== action.choiceIds.length
    ) {
      throw new Error(`Illegal ANSWER_CHOICE selection: ${JSON.stringify(action.choiceIds)}`);
    }
    resolvePendingChoice(state, action.choiceIds);
    processTriggerQueue(state);
    if (state.winner === null && state.pending === null) {
      if (state.battle) {
        if (state.battle.damageResolved || isBattleParticipantGone(state)) {
          // Audit #1 & #2: Post-damage prompts or Q33 removed unit finish battle immediately!
          finishBattleEndStep(state);
        } else if (state.phase === 'main') {
          advanceBattleSteps(state);
        } else if (state.phase === 'battle_action') {
          tryAutoPassBattleAction(state);
        } else {
          finishBattleEndStep(state);
        }
      } else if (state.phase === 'end_action') {
        if (state.endActionConsecutivePasses >= 2) {
          checkHandLimitAndAdvanceTurn(state);
        } else {
          tryAutoPassEndAction(state);
        }
      }
    }
    return state;
  }

  if (state.pending) {
    throw new Error(`Must resolve pending choice before ${action.type}`);
  }

  // 2. Mulligan (Q10)
  if (action.type === 'MULLIGAN') {
    if (state.phase !== 'mulligan') throw new Error('Illegal MULLIGAN outside mulligan phase.');
    const seat = getActingSeat(state);
    const p = state.players[seat];
    if (!action.keep) {
      // Return original hand to bottom of deck, draw 5 new cards from top, then shuffle deck
      const oldHand = p.hand.splice(0, p.hand.length).map(c => refreshHiddenUid(state, c));
      p.deck.push(...oldHand);
      p.hand = p.deck.splice(0, 5);
      const sh = shuffleDeterministic(p.deck, state.rngSeed);
      state.rngSeed = sh.nextSeed;
      p.deck = sh.items;
      logEvent(state, 'MULLIGAN', seat, `Player ${seat + 1} redrew their starting hand.`);
    } else {
      logEvent(state, 'MULLIGAN', seat, `Player ${seat + 1} kept their starting hand.`);
    }
    p.mulliganDone = true;
    if (state.players[0].mulliganDone && state.players[1].mulliganDone) {
      finishSetupAndStartGame(state);
    }
    return state;
  }

  // 3. Battle Block Step
  if (action.type === 'DECLARE_BLOCK') {
    if (state.phase !== 'battle_block' || !state.battle) throw new Error('Illegal DECLARE_BLOCK.');
    const defSeat = state.battle.defenderSeat;
    if (action.blockerUid) {
      const targetUnitUid = state.battle.target.kind === 'unit' ? state.battle.target.unitUid : null;
      const attUnit = state.players[state.battle.attackerSeat].units.find(x => x.uid === state.battle!.attackerUid);
      const blocker = state.players[defSeat].units.find(u => u.uid === action.blockerUid);
      if (
        !blocker ||
        blocker.rested ||
        blocker.uid === targetUnitUid ||
        (attUnit?.damagedEnemiesCantBlockThisTurn && blocker.damage > 0) ||
        !getEffectiveStats(state, defSeat, blocker).keywords.blocker
      ) {
        throw new Error('Illegal blocker chosen.');
      }
      blocker.rested = true;
      state.battle.blockedByUid = blocker.uid;
      state.battle.target = { kind: 'unit', unitUid: blocker.uid };
      logEvent(
        state,
        'BLOCK_DECLARE',
        defSeat,
        `${getCardOrTokenMeta(blocker.cardId).name} intercepted the attack with <Blocker>!`,
        {
          cardId: blocker.cardId,
          targetCardId: blocker.cardId,
          unitUid: blocker.uid,
          slotIndex: blocker.slotIndex,
          targetSlotIndex: blocker.slotIndex,
          targetSeat: defSeat,
          targetZone: 'unit',
          detail: 'Intercepted attack with <Blocker>',
        }
      );
      // GD06-097 Harry Ord: 【Once per Turn】When this Unit activates <Blocker>, set it as active.
      if (blocker.pilot?.cardId === 'GD06-097' && !blocker.usedAbilitiesThisTurn.includes('GD06-097-unrest')) {
        blocker.usedAbilitiesThisTurn.push('GD06-097-unrest');
        blocker.rested = false;
        logEvent(state, 'ACTIVE_UNIT', defSeat, `Harry Ord set ${getCardOrTokenMeta(blocker.cardId).name} back to active!`, {
          cardId: blocker.cardId,
          unitUid: blocker.uid,
        });
      }
    }
    enterBattleActionStep(state);
    return state;
  }

  // 4. Pass Action Step
  if (action.type === 'PASS_ACTION_STEP') {
    if (state.phase === 'battle_action' && state.battle) {
      state.battle.consecutivePasses += 1;
      if (state.battle.consecutivePasses >= 2) {
        resolveBattleDamageStep(state);
      } else {
        state.battle.actionPrioritySeat = otherSeat(state.battle.actionPrioritySeat);
        tryAutoPassBattleAction(state);
      }
      return state;
    }
    if (state.phase === 'end_action') {
      state.endActionConsecutivePasses += 1;
      if (state.endActionConsecutivePasses >= 2) {
        runEndStepAndCleanup(state);
      } else {
        state.endActionPrioritySeat = otherSeat(state.endActionPrioritySeat);
        tryAutoPassEndAction(state);
      }
      return state;
    }
    throw new Error('Illegal PASS_ACTION_STEP outside action step.');
  }

  // 5. Play Command (Main or Action Step)
  if (action.type === 'PLAY_COMMAND') {
    const seat = getActingSeat(state);
    const p = state.players[seat];
    const idx = p.hand.findIndex(c => c.uid === action.cardUid);
    if (idx < 0) throw new Error('Command card not in hand.');
    const card = p.hand[idx];
    const def = CARDS[card.cardId];
    if (!def || def.type !== 'COMMAND') throw new Error('Not a Command card.');
    const { level, cost } = getEffectivePlayCost(state, seat, def.id, 'hand');
    if (!canPayCost(state, seat, level, cost)) throw new Error('Cannot pay Command cost.');

    // Playing as Pilot (Main Phase only, Q23 & Q38)
    if (action.asPilotTargetUid) {
      if (state.phase !== 'main' || state.activeSeat !== seat || !def.commandPilotName) {
        throw new Error('Cannot pair Command as Pilot now.');
      }
      const targetU = p.units.find(u => u.uid === action.asPilotTargetUid);
      if (!targetU || targetU.pilot !== null) throw new Error('Invalid Pilot target Unit.');
      payResourceCost(state, seat, cost);
      p.hand.splice(idx, 1);
      targetU.pilot = card;
      const linked = isUnitLinked(targetU);
      logEvent(
        state,
        linked ? 'LINK_ACTIVATE' : 'PILOT_PAIR',
        seat,
        `Paired ${def.commandPilotName} (${def.name}) with ${getCardOrTokenMeta(targetU.cardId).name}${linked ? ' — LINK UNIT!' : ''}.`,
        {
          cardId: def.id,
          sourceCardId: def.id,
          targetCardId: targetU.cardId,
          unitUid: targetU.uid,
          slotIndex: targetU.slotIndex,
          targetSlotIndex: targetU.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
          detail: linked ? `Linked with ${getCardOrTokenMeta(targetU.cardId).name}` : `Paired with ${getCardOrTokenMeta(targetU.cardId).name}`,
        }
      );
      pushTrigger(state, seat, 'ON_UNIT_PAIRED', { unitUid: targetU.uid, pilotCardId: def.id });
      processTriggerQueue(state);
      return state;
    }

    // Playing as Command effect
    const isActionStep = state.phase === 'battle_action' || state.phase === 'end_action';
    if (isActionStep && !def.timings.includes('Action')) throw new Error('Command lacks 【Action】 timing.');
    if (!isActionStep && (state.phase !== 'main' || !def.timings.includes('Main'))) {
      throw new Error('Command cannot be played now.');
    }
    if (!canCommandTargetExist(state, seat, def.id)) throw new Error('No legal target for Command.');

    const { exSpent } = payResourceCostDetailed(state, seat, cost);
    p.hand.splice(idx, 1);
    p.trash.push(card);
    // GD04-085 Suletta Mercury (Green): 【During Link】【Once per Turn】When playing (Academy) Command using an EX Resource and 0 EX left, place 1 rested EX Resource.
    if (exSpent > 0 && def.traits.includes('Academy') && countExResources(state, seat) === 0) {
      for (const u of p.units) {
        if (u.pilot?.cardId === 'GD04-085' && isUnitLinked(u) && !u.usedAbilitiesThisTurn.includes('GD04-085-ex')) {
          u.usedAbilitiesThisTurn.push('GD04-085-ex');
          placeExResource(state, seat, true);
          logEvent(state, 'RESOURCE_ADD', seat, 'Suletta Mercury placed 1 rested EX Resource!', { cardId: 'GD04-085' });
          break;
        }
      }
    }
    logEvent(state, 'COMMAND_PLAY', seat, `Player ${seat + 1} played Command ${def.name}.`, {
      cardId: def.id,
      sourceCardId: def.id,
      detail: def.summary,
    });
    resolveCommandEffect(state, seat, def.id, false);
    processTriggerQueue(state);

    if (isActionStep && state.winner === null) {
      if (state.phase === 'battle_action' && state.battle) {
        if (state.pending === null && isBattleParticipantGone(state)) {
          finishBattleEndStep(state);
        } else {
          state.battle.consecutivePasses = 0;
          state.battle.actionPrioritySeat = otherSeat(seat);
          if (state.pending === null) tryAutoPassBattleAction(state);
        }
      } else if (state.phase === 'end_action') {
        state.endActionConsecutivePasses = 0;
        state.endActionPrioritySeat = otherSeat(seat);
        if (state.pending === null) tryAutoPassEndAction(state);
      }
    }
    return state;
  }

  // Allow 【Activate･Action】 abilities during battle_action step too!
  if (action.type === 'ACTIVATE_ABILITY' && state.phase === 'battle_action' && state.battle) {
    const prio = state.battle.actionPrioritySeat;
    executeActivateAbility(state, prio, action.sourceUid, action.abilityKey);
    processTriggerQueue(state);
    if (state.winner === null && state.battle) {
      if (state.pending === null && isBattleParticipantGone(state)) {
        finishBattleEndStep(state);
      } else {
        state.battle.consecutivePasses = 0;
        state.battle.actionPrioritySeat = otherSeat(prio);
        if (state.pending === null) tryAutoPassBattleAction(state);
      }
    }
    return state;
  }

  if (action.type === 'ACTIVATE_ABILITY' && state.phase === 'end_action') {
    const prio = state.endActionPrioritySeat;
    executeActivateAbility(state, prio, action.sourceUid, action.abilityKey);
    processTriggerQueue(state);
    if (state.winner === null) {
      state.endActionConsecutivePasses = 0;
      state.endActionPrioritySeat = otherSeat(prio);
      if (state.pending === null) tryAutoPassEndAction(state);
    }
    return state;
  }

  // Everything below is Main Phase only
  if (state.phase !== 'main') throw new Error(`Illegal ${action.type} during ${state.phase}.`);
  const seat = state.activeSeat;
  const p = state.players[seat];

  if (action.type === 'DEPLOY_UNIT') {
    const idx = p.hand.findIndex(c => c.uid === action.cardUid);
    if (idx < 0) throw new Error('Unit not in hand.');
    const card = p.hand[idx];
    const def = CARDS[card.cardId];
    if (!def || def.type !== 'UNIT') throw new Error('Not a Unit.');

    if (action.altSacrificeUid) {
      if (def.id !== 'GD01-002') throw new Error('Alt sacrifice only applies to GD01-002.');
      const sacU = p.units.find(u => u.uid === action.altSacrificeUid);
      const sacMeta = sacU ? getCardOrTokenMeta(sacU.cardId) : null;
      if (!sacU || !sacMeta || !isUnitLinked(sacU) || !sacMeta.name.includes('Unicorn Mode') || sacMeta.level !== 5) {
        throw new Error('Invalid Lv.5 Unicorn Mode Link Unit to sacrifice.');
      }
      destroyUnit(state, seat, sacU.uid, 'effect', seat);
      p.hand.splice(idx, 1);
      deployUnitInstance(state, seat, card, 'hand', action.slotIndex);
      processTriggerQueue(state);
      return state;
    }

    const { level, cost } = getEffectivePlayCost(state, seat, def.id, 'hand');
    if (!canPayCost(state, seat, level, cost)) throw new Error('Cannot pay Unit cost.');
    let slotIdx = action.slotIndex;
    if (p.units.length >= 6) {
      if (!action.scrapUnitUid) throw new Error('Battle Area is full; must choose a Unit to scrap.');
      const scrap = p.units.find(u => u.uid === action.scrapUnitUid);
      if (!scrap) throw new Error('Scrap Unit not found.');
      slotIdx = scrap.slotIndex;
      destroyUnit(state, seat, scrap.uid, 'scrap'); // Q27: not destroyed
    }
    // GD07-073 Unicorn Gundam 02 Banshee Norn (Awakened): exile minimum needed Commands (1..5) from trash for Lv/cost discount
    if (def.id === 'GD07-073') {
      const totalRes = p.resources.length;
      const activeRes = p.resources.filter(r => !r.rested).length;
      const neededForLv = Math.max(0, def.level - totalRes);
      const neededForCost = Math.max(0, def.cost - activeRes);
      const exileNeeded = Math.min(5, Math.max(neededForLv, neededForCost));
      let exiled = 0;
      if (exileNeeded > 0) {
        const kept: CardInstance[] = [];
        for (const tc of p.trash) {
          if (exiled < exileNeeded && CARDS[tc.cardId]?.type === 'COMMAND') {
            p.exile.push(tc);
            exiled++;
            logEvent(state, 'EXILE', seat, `Banshee Norn (Awakened) exiled ${CARDS[tc.cardId].name} from trash for -1 Lv/cost.`, {
              cardId: tc.cardId,
              sourceCardId: def.id,
            });
          } else {
            kept.push(tc);
          }
        }
        p.trash = kept;
      }
      const actualCost = Math.max(0, def.cost - exiled);
      payResourceCost(state, seat, actualCost);
    } else {
      payResourceCost(state, seat, cost);
    }
    p.hand.splice(idx, 1);
    deployUnitInstance(state, seat, card, 'hand', slotIdx);
    processTriggerQueue(state);
    return state;
  }

  if (action.type === 'DEPLOY_BASE') {
    const idx = p.hand.findIndex(c => c.uid === action.cardUid);
    if (idx < 0) throw new Error('Base not in hand.');
    const card = p.hand[idx];
    const def = CARDS[card.cardId];
    if (!def || def.type !== 'BASE') throw new Error('Not a Base.');
    const { level, cost } = getEffectivePlayCost(state, seat, def.id, 'hand');
    if (!canPayCost(state, seat, level, cost)) throw new Error('Cannot pay Base cost.');
    payResourceCost(state, seat, cost);
    p.hand.splice(idx, 1);
    deployBaseInstance(state, seat, card);
    processTriggerQueue(state);
    return state;
  }

  if (action.type === 'PAIR_PILOT') {
    const idx = p.hand.findIndex(c => c.uid === action.cardUid);
    if (idx < 0) throw new Error('Pilot not in hand.');
    const card = p.hand[idx];
    const def = CARDS[card.cardId];
    if (!def || def.type !== 'PILOT') throw new Error('Not a Pilot.');
    const targetU = p.units.find(u => u.uid === action.targetUnitUid);
    if (!targetU || targetU.pilot !== null || targetU.cantPairPilot) throw new Error('Invalid Pilot target Unit.');
    const { level, cost } = getEffectivePlayCost(state, seat, def.id, 'hand');
    const effCost =
      def.id === 'GD03-085' && getCardOrTokenMeta(targetU.cardId).name.includes('Gundam NT-1') ? 0 : cost;
    if (!canPayCost(state, seat, level, effCost)) throw new Error('Cannot pay Pilot cost.');
    payResourceCost(state, seat, effCost);
    p.hand.splice(idx, 1);
    targetU.pilot = card;
    const linked = isUnitLinked(targetU);
    logEvent(
      state,
      linked ? 'LINK_ACTIVATE' : 'PILOT_PAIR',
      seat,
      `Paired ${def.name} with ${getCardOrTokenMeta(targetU.cardId).name}${linked ? ' — LINK UNIT ACTIVATED!' : ''}.`,
      {
        cardId: def.id,
        sourceCardId: def.id,
        targetCardId: targetU.cardId,
        unitUid: targetU.uid,
        slotIndex: targetU.slotIndex,
        targetSlotIndex: targetU.slotIndex,
        targetSeat: seat,
        targetZone: 'unit',
        detail: linked
          ? `Linked with ${getCardOrTokenMeta(targetU.cardId).name} (+${def.ap}/+${def.hp})`
          : `Paired with ${getCardOrTokenMeta(targetU.cardId).name} (+${def.ap}/+${def.hp})`,
      }
    );
    pushTrigger(state, seat, 'ON_UNIT_PAIRED', { unitUid: targetU.uid, pilotCardId: def.id });
    processTriggerQueue(state);
    return state;
  }

  if (action.type === 'ACTIVATE_ABILITY') {
    executeActivateAbility(state, seat, action.sourceUid, action.abilityKey);
    processTriggerQueue(state);
    return state;
  }

  if (action.type === 'DECLARE_ATTACK') {
    const attacker = p.units.find(u => u.uid === action.attackerUid);
    if (!attacker) throw new Error('Attacker not found.');
    const check = canAttackTarget(state, seat, attacker, action.target);
    if (!check.ok) throw new Error(`Illegal attack: ${check.reason}`);
    attacker.rested = true;
    const defSeat = otherSeat(seat);
    const aMeta = getCardOrTokenMeta(attacker.cardId);
    const defPlayer = state.players[defSeat];
    const targetUnit =
      action.target.kind === 'unit'
        ? defPlayer.units.find(u => u.uid === (action.target as { kind: 'unit'; unitUid: string }).unitUid)
        : undefined;
    const targetLabel =
      action.target.kind === 'player'
        ? defPlayer.base
          ? `${getCardOrTokenMeta(defPlayer.base.cardId).name} (Player ${defSeat + 1})`
          : `Player ${defSeat + 1} (${defPlayer.shields.length} Shields)`
        : getCardOrTokenMeta(targetUnit!.cardId).name;

    state.battle = {
      attackerSeat: seat,
      attackerUid: attacker.uid,
      defenderSeat: defSeat,
      target: action.target,
      blockedByUid: null,
      actionPrioritySeat: defSeat,
      consecutivePasses: 0,
      damageOnly: false,
    };

    logEvent(state, 'ATTACK_DECLARE', seat, `${aMeta.name} attacked ${targetLabel}!`, {
      cardId: attacker.cardId,
      sourceCardId: attacker.cardId,
      targetCardId: targetUnit ? targetUnit.cardId : defPlayer.base?.cardId,
      unitUid: attacker.uid,
      targetUid: targetUnit?.uid,
      slotIndex: attacker.slotIndex,
      targetSlotIndex: targetUnit?.slotIndex,
      targetSeat: defSeat,
      targetZone: targetUnit ? 'unit' : defPlayer.base ? 'base' : 'shield',
      detail: `Target: ${targetLabel}`,
    });

    pushTrigger(state, seat, 'ON_ATTACK_DECLARED', { attackerUid: attacker.uid });
    advanceBattleSteps(state);
    return state;
  }

  if (action.type === 'END_MAIN_PHASE') {
    enterEndPhase(state);
    return state;
  }

  throw new Error(`Unhandled action: ${JSON.stringify(action)}`);
}

// ============================================================
// HIDDEN-INFO PROJECTION (Rule 8 & Hidden-Info Leak Gate)
// ============================================================

export function view(state: GameState, seat: Seat): PlayerView {
  const meRaw = state.players[seat];
  const oppRaw = state.players[otherSeat(seat)];

  // Sort remaining deck cardIds so player sees what's left without learning draw order (Rule 30)
  const meDeckRemainingSorted = meRaw.deck.map(c => c.cardId).sort();
  // Strip private shield identities & exact deck order from `me`
  const meSafe: PlayerState = {
    ...structuredClone(meRaw),
    deck: meRaw.deck.map((_, idx) => ({ uid: `deck-${seat}-${idx}`, cardId: 'HIDDEN', owner: seat })),
    shields: meRaw.shields.map((_, idx) => ({ uid: `shield-${seat}-${idx}`, cardId: 'HIDDEN', owner: seat })),
  };

  const oppPublic = {
    seat: oppRaw.seat,
    deckId: oppRaw.deckId,
    deckName: oppRaw.deckName,
    deckCount: oppRaw.deck.length,
    handCount: oppRaw.hand.length,
    shieldCount: oppRaw.shields.length,
    base: structuredClone(oppRaw.base),
    units: structuredClone(oppRaw.units),
    resources: structuredClone(oppRaw.resources),
    resourceDeckCount: oppRaw.resourceDeckCount,
    trash: structuredClone(oppRaw.trash),
    exile: structuredClone(oppRaw.exile),
    mulliganDone: oppRaw.mulliganDone,
    drewWithEffectThisTurn: oppRaw.drewWithEffectThisTurn,
    activatedSpecialMoveThisTurn: oppRaw.activatedSpecialMoveThisTurn,
    usedGlobalOncePerTurn: [...oppRaw.usedGlobalOncePerTurn],
  };

  return {
    viewerSeat: seat,
    turn: state.turn,
    activeSeat: state.activeSeat,
    firstSeat: state.firstSeat,
    phase: state.phase,
    me: meSafe,
    meDeckRemainingSorted,
    opponent: oppPublic,
    battle: structuredClone(state.battle),
    pending: state.pending && state.pending.seat === seat ? structuredClone(state.pending) : null,
    winner: state.winner,
    winReason: state.winReason,
    log: state.log.slice(-80),
  };
}

// ============================================================
// DETERMINISTIC REPLAY TRACE
// ============================================================

export function makeTrace(config: MatchConfig, state: GameState): ReplayTrace {
  return {
    version: ENGINE_VERSION,
    config,
    actions: structuredClone(state.actionHistory),
  };
}

export function replayTrace(trace: ReplayTrace): GameState {
  let s = createMatch(trace.config);
  for (const act of trace.actions) {
    s = apply(s, act);
  }
  return s;
}

export { mintUid };
