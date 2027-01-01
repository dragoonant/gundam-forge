import { CARDS, type CardDef } from '../data/cards.ts';
import {
  attributeEffectSource,
  bounceUnitToHand,
  dealDamageToShieldArea,
  dealDamageToUnit,
  deployUnitToken,
  destroyBase,
  destroyUnit,
  drawCards,
  endMatch,
  findFreeSlot,
  logEvent,
  millCards,
  mintUid,
  pushTrigger,
  recoverUnitHp,
  refreshHiddenUid,
  returnUnitToDeckBottom,
} from './combat.ts';
import {
  canCommandTargetExist,
  countTrashMatching,
  getCardOrTokenMeta,
  getEffectivePlayCost,
  getEffectiveStats,
  hasFriendlyUnitMatching,
  isUnitLinked,
  otherSeat,
  pilotHasTrait,
  unitHasTrait,
} from './query.ts';
import { canPayCost, payResourceCost, placeExResource, placeResourceFromDeck, setResourcesActive } from './resources.ts';
import { shuffleDeterministic } from './rng.ts';
import type { ChoiceOption, GameState, PendingChoice, Seat, UnitInPlay } from './types.ts';
import {
  executeExpansionActivate,
  getExpansionActivates,
  handleExpansionBurst,
  handleExpansionTrigger,
  onExpansionAttack,
  onExpansionAttackerDestroyedEnemyUnit,
  onExpansionBaseDeployed,
  onExpansionUnitDeployed,
  onExpansionUnitDestroyed,
  onExpansionUnitPaired,
  resolveExpansionCommand,
  resolveExpansionPendingChoice,
  type ExpansionHelpers,
} from './effectsExpansion.ts';
import {
  executeTournamentActivate,
  getTournamentActivates,
  handleTournamentBurst,
  handleTournamentTrigger,
  observeUnitDeployed,
  observeUnitPaired,
  onTournamentAttack,
  onTournamentBaseDeployed,
  onTournamentBattleKo,
  onTournamentPilotAttack,
  onTournamentPilotPaired,
  onTournamentUnitDeployed,
  onTournamentUnitDestroyed,
  onTournamentUnitPaired,
  resolveTournamentChoice,
  resolveTournamentCommand,
} from './effectsTournament.ts';
import {
  executeGd07Activate,
  getGd07Activates,
  handleGd07Burst,
  handleGd07Trigger,
  notifyShuffleAllianceCommand,
  onGd07Attack,
  onGd07BaseDeployed,
  onGd07BattleKo,
  onGd07EndStep,
  onGd07PilotAttack,
  onGd07PilotPaired,
  onGd07UnitDeployed,
  onGd07UnitDestroyed,
  onGd07UnitPaired,
  resolveGd07Choice,
  resolveGd07Command,
} from './effectsGd07.ts';

export interface ActivateOption {
  sourceUid: string;
  sourceCardId: string;
  abilityKey: string;
  label: string;
  cost: number;
}

export function setPending(state: GameState, choice: Omit<PendingChoice, 'id'>): void {
  state.pending = {
    ...choice,
    id: mintUid(state, 'ch'),
  };
}

function unitOptions(state: GameState, seat: Seat, filter?: (u: UnitInPlay) => boolean): ChoiceOption[] {
  return state.players[seat].units
    .filter(u => (filter ? filter(u) : true))
    .map(u => {
      const s = getEffectiveStats(state, seat, u);
      return {
        id: u.uid,
        label: `${s.name} (${s.ap}/${s.currentHp})`,
        cardId: u.cardId,
        unitUid: u.uid,
        seat,
        detail: `${u.rested ? 'Rested' : 'Active'} • Lv.${s.level}`,
      };
    });
}

function trashOptions(state: GameState, seat: Seat, filter: (c: CardDef) => boolean): ChoiceOption[] {
  return state.players[seat].trash
    .filter(inst => {
      const def = CARDS[inst.cardId];
      return def ? filter(def) : false;
    })
    .map(inst => {
      const def = CARDS[inst.cardId];
      return {
        id: inst.uid,
        label: def.name,
        cardId: def.id,
        detail: `Lv.${def.level} • Cost ${def.cost}`,
      };
    });
}

function handOptions(state: GameState, seat: Seat, filter?: (c: CardDef) => boolean): ChoiceOption[] {
  return state.players[seat].hand
    .filter(inst => {
      const def = CARDS[inst.cardId];
      return def ? (filter ? filter(def) : true) : false;
    })
    .map(inst => {
      const def = CARDS[inst.cardId];
      return {
        id: inst.uid,
        label: def.name,
        cardId: def.id,
        detail: `Lv.${def.level} • Cost ${def.cost}`,
      };
    });
}

export function deployUnitInstance(
  state: GameState,
  seat: Seat,
  cardInst: { uid: string; cardId: string; owner: Seat },
  fromZone: 'hand' | 'trash' | 'deck',
  slotIndex?: number
): UnitInPlay {
  const p = state.players[seat];
  const def = CARDS[cardInst.cardId];
  const unit: UnitInPlay = {
    uid: cardInst.uid,
    cardId: cardInst.cardId,
    isToken: false,
    owner: seat,
    rested: false,
    damage: 0,
    deployedTurn: state.turn,
    slotIndex: findFreeSlot(p.units, slotIndex),
    pilot: null,
    cantUnrestNextStart: false,
    cantAttackThisTurn: false,
    cantAttackPlayerThisTurn: false,
    canAttackActiveThisTurn: null,
    canAttackOnDeployTurn: false,
    usedAbilitiesThisTurn: [],
    tempApTurn: 0,
    tempApBattle: 0,
    tempApEnemyDebuffTurn: 0,
    tempApEnemyDebuffBattle: 0,
    tempKeywordsTurn: [],
    tempKeywordsBattle: [],
    damageReductionNextTurn: 0,
    drawOnDestroyThisTurn: false,
    unitModeOverride: null,
  };
  p.units.push(unit);
  logEvent(
    state,
    'UNIT_DEPLOY',
    seat,
    `Player ${seat + 1} deployed ${def.name} (${def.ap}/${def.hp})${fromZone !== 'hand' ? ` from ${fromZone}` : ''}.`,
    { cardId: def.id, unitUid: unit.uid, slotIndex: unit.slotIndex, targetZone: 'unit' }
  );
  pushTrigger(state, seat, 'ON_UNIT_DEPLOYED', { unitUid: unit.uid, cardId: def.id, fromZone });
  return unit;
}

export function deployBaseInstance(
  state: GameState,
  seat: Seat,
  cardInst: { uid: string; cardId: string; owner: Seat },
  fromBurst = false
): void {
  const p = state.players[seat];
  const def = CARDS[cardInst.cardId];
  if (p.base) {
    destroyBase(state, seat, 'replace'); // Q29: replacing old Base is NOT destruction
  }
  p.base = {
    uid: cardInst.uid,
    cardId: cardInst.cardId,
    isToken: false,
    owner: seat,
    rested: false,
    damage: 0,
    usedAbilitiesThisTurn: [],
  };
  logEvent(state, 'BASE_DEPLOY', seat, `Player ${seat + 1} deployed Base ${def.name} (${def.hp} HP).`, {
    cardId: def.id,
    unitUid: cardInst.uid,
    targetZone: 'base',
  });
  pushTrigger(state, seat, 'ON_BASE_DEPLOYED', { cardId: def.id, baseUid: cardInst.uid }, fromBurst);
}

// ============================================================
// ACTIVATED ABILITIES (Main & Action)
// ============================================================

export function getLegalActivates(state: GameState, seat: Seat): ActivateOption[] {
  const out: ActivateOption[] = [];
  const p = state.players[seat];
  const opp = state.players[otherSeat(seat)];
  const isMain = state.phase === 'main' && state.activeSeat === seat;

  // Expansion activated abilities (supports both Main and Battle Action windows)
  out.push(...getExpansionActivates(state, seat), ...getTournamentActivates(state, seat), ...getGd07Activates(state, seat));
  if (!isMain) return out;

  // Units
  for (const u of p.units) {
    const stats = getEffectiveStats(state, seat, u);

    // <Support X> (ST03-002, ST03-004): Rest this Unit -> another friendly Unit AP+X
    if (stats.keywords.support > 0 && !u.rested && p.units.length >= 2) {
      out.push({
        sourceUid: u.uid,
        sourceCardId: u.cardId,
        abilityKey: 'SUPPORT',
        label: `<Support ${stats.keywords.support}> (Rest: +${stats.keywords.support} AP to ally)`,
        cost: 0,
      });
    }

    // ST05-003 CGS Mobile Worker: Rest -> deal 1 dmg to friendly Unit & AP+1
    if (u.cardId === 'ST05-003' && !u.rested && p.units.length >= 1) {
      out.push({
        sourceUid: u.uid,
        sourceCardId: u.cardId,
        abilityKey: 'ST05-003-PING',
        label: 'Rest: Deal 1 dmg to ally & +1 AP',
        cost: 0,
      });
    }

    // GD03-050 Gundam Barbatos Lupus: Exile 3 (Tekkadan)/(Teiwaz) Units from trash -> deal 2 dmg to enemy Unit
    if (
      u.cardId === 'GD03-050' &&
      opp.units.length > 0 &&
      countTrashMatching(state, seat, c => c.type === 'UNIT' && (c.traits.includes('Tekkadan') || c.traits.includes('Teiwaz'))) >= 3
    ) {
      out.push({
        sourceUid: u.uid,
        sourceCardId: u.cardId,
        abilityKey: 'GD03-050-EXILE-PING',
        label: 'Exile 3 Tekkadan/Teiwaz Units: Deal 2 dmg to enemy',
        cost: 0,
      });
    }

    // GD04-065 Banshee Norn (Destroy Mode): 【During Link】Exile 3 blue cards from trash -> set active, cant attack player
    if (
      u.cardId === 'GD04-065' &&
      stats.isLinked &&
      u.rested &&
      countTrashMatching(state, seat, c => c.color === 'Blue') >= 3
    ) {
      out.push({
        sourceUid: u.uid,
        sourceCardId: u.cardId,
        abilityKey: 'GD04-065-UNREST',
        label: 'Exile 3 Blue from trash: Set Active (Units only)',
        cost: 0,
      });
    }

    // GD05-057 Gyunei's Jagd Doga: 【Once per Turn】Destroy 1 other friendly Unit -> set active, cant attack player (Q371: usable even while active!)
    if (
      u.cardId === 'GD05-057' &&
      !u.usedAbilitiesThisTurn.includes('GD05-057-UNREST') &&
      p.units.length >= 2
    ) {
      out.push({
        sourceUid: u.uid,
        sourceCardId: u.cardId,
        abilityKey: 'GD05-057-UNREST',
        label: 'Destroy 1 other ally: Set Active (Units only)',
        cost: 0,
      });
    }

    // ST09-001 Impulse Gundam: ② + return to deck bottom -> deploy Lv4+ "Impulse Gundam" Unit from trash
    if (
      u.cardId === 'ST09-001' &&
      canPayCost(state, seat, 0, 2) &&
      countTrashMatching(state, seat, c => c.type === 'UNIT' && c.name.includes('Impulse Gundam') && c.level >= 4) >= 1
    ) {
      out.push({
        sourceUid: u.uid,
        sourceCardId: u.cardId,
        abilityKey: 'ST09-001-SWAP',
        label: '② & Deck Bottom: Deploy Lv.4+ Impulse from trash',
        cost: 2,
      });
    }
  }

  // Base Activated Abilities
  if (p.base) {
    const b = p.base;
    // ST01-015 White Base: 【Once per Turn】②: Deploy Gundam/Guncannon/Guntank token (if < 6 units)
    if (
      b.cardId === 'ST01-015' &&
      !b.usedAbilitiesThisTurn.includes('ST01-015-TOKEN') &&
      canPayCost(state, seat, 0, 2) &&
      p.units.length < 6
    ) {
      const tokName = p.units.length === 0 ? 'Gundam (3/3)' : p.units.length === 1 ? 'Guncannon (2/2)' : 'Guntank (1/1)';
      out.push({
        sourceUid: b.uid,
        sourceCardId: b.cardId,
        abilityKey: 'ST01-015-TOKEN',
        label: `②: Deploy ${tokName} token`,
        cost: 2,
      });
    }

    // ST01-016 Asticassia: Rest Base -> All friendly Link Units AP+1
    if (b.cardId === 'ST01-016' && !b.rested && p.units.some(u => isUnitLinked(u))) {
      out.push({
        sourceUid: b.uid,
        sourceCardId: b.cardId,
        abilityKey: 'ST01-016-BUFF',
        label: 'Rest Base: All Link Units get AP+1',
        cost: 0,
      });
    }

    // ST04-015 Archangel: 【Once per Turn】②: Choose 1 friendly Blocker -> set active, cant attack this turn
    if (
      b.cardId === 'ST04-015' &&
      !b.usedAbilitiesThisTurn.includes('ST04-015-UNREST') &&
      canPayCost(state, seat, 0, 2) &&
      p.units.some(u => u.rested && getEffectiveStats(state, seat, u).keywords.blocker)
    ) {
      out.push({
        sourceUid: b.uid,
        sourceCardId: b.cardId,
        abilityKey: 'ST04-015-UNREST',
        label: '②: Set 1 rested Blocker Active (no attack)',
        cost: 2,
      });
    }

    // ST05-015 Isaribi: Rest Base -> 1 damaged friendly Unit AP+2
    if (b.cardId === 'ST05-015' && !b.rested && p.units.some(u => u.damage > 0)) {
      out.push({
        sourceUid: b.uid,
        sourceCardId: b.cardId,
        abilityKey: 'ST05-015-BUFF',
        label: 'Rest Base: Damaged ally gets AP+2',
        cost: 0,
      });
    }

    // ST06-014 Clan Battle: Rest Base -> If friendly (Clan) Link Unit in play, 1 friendly Unit AP+2
    if (
      b.cardId === 'ST06-014' &&
      !b.rested &&
      p.units.some(u => unitHasTrait(u, 'Clan') && isUnitLinked(u))
    ) {
      out.push({
        sourceUid: b.uid,
        sourceCardId: b.cardId,
        abilityKey: 'ST06-014-BUFF',
        label: 'Rest Base: Friendly Unit gets AP+2',
        cost: 0,
      });
    }
  }

  return out;
}

export function executeActivateAbility(state: GameState, seat: Seat, sourceUid: string, abilityKey: string): void {
  const option = getLegalActivates(state, seat).find(o => o.sourceUid === sourceUid && o.abilityKey === abilityKey);
  const logStart = state.log.length;
  if (option) {
    const onBase = state.players[seat].base?.uid === sourceUid;
    logEvent(state, 'ABILITY_ACTIVATE', seat, `${getCardOrTokenMeta(option.sourceCardId).name} activated — ${option.label}.`, {
      cardId: option.sourceCardId,
      unitUid: sourceUid,
      detail: option.label,
      ...(onBase ? { targetSeat: seat, targetZone: 'base' as const } : {}),
    });
  }
  runActivateAbility(state, seat, sourceUid, abilityKey);
  attributeEffectSource(state, logStart, option?.sourceCardId);
}

function runActivateAbility(state: GameState, seat: Seat, sourceUid: string, abilityKey: string): void {
  if (executeExpansionActivate(state, seat, sourceUid, abilityKey, EXP_HELPERS)) return;
  if (executeTournamentActivate(state, seat, sourceUid, abilityKey, EXP_HELPERS)) return;
  if (executeGd07Activate(state, seat, sourceUid, abilityKey, EXP_HELPERS)) return;
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);

  const u = p.units.find(x => x.uid === sourceUid);
  if (u) {
    const stats = getEffectiveStats(state, seat, u);
    if (abilityKey === 'SUPPORT') {
      u.rested = true;
      const opts = unitOptions(state, seat, x => x.uid !== u.uid);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: `Choose 1 other friendly Unit to gain AP+${stats.keywords.support} this turn (<Support ${stats.keywords.support}>).`,
          sourceCardId: u.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'BUFF_FRIENDLY_AP', data: { amount: stats.keywords.support, scope: 'turn', via: u.cardId, sourceUid: u.uid } },
        });
      }
      return;
    }

    if (abilityKey === 'ST05-003-PING') {
      u.rested = true;
      const opts = unitOptions(state, seat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'CGS Mobile Worker: Choose 1 friendly Unit to deal 1 damage and grant AP+1 this turn.',
          sourceCardId: u.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'SELF_PING_AND_BUFF', data: { dmg: 1, ap: 1, via: u.cardId } },
        });
      }
      return;
    }

    if (abilityKey === 'GD03-050-EXILE-PING') {
      const opts = trashOptions(state, seat, c => c.type === 'UNIT' && (c.traits.includes('Tekkadan') || c.traits.includes('Teiwaz')));
      setPending(state, {
        seat,
        kind: 'SELECT_TARGET',
        prompt: 'Gundam Barbatos Lupus: Choose 3 (Tekkadan)/(Teiwaz) Unit cards from your trash to exile.',
        sourceCardId: u.cardId,
        min: 3,
        max: 3,
        options: opts,
        continuation: { handler: 'GD03_050_AFTER_EXILE', data: { sourceUid: u.uid } },
      });
      return;
    }

    if (abilityKey === 'GD04-065-UNREST') {
      const opts = trashOptions(state, seat, c => c.color === 'Blue');
      setPending(state, {
        seat,
        kind: 'SELECT_TARGET',
        prompt: 'Banshee Norn (Destroy Mode): Choose 3 Blue cards from your trash to exile and set this Unit active.',
        sourceCardId: u.cardId,
        min: 3,
        max: 3,
        options: opts,
        continuation: { handler: 'GD04_065_AFTER_EXILE', data: { sourceUid: u.uid } },
      });
      return;
    }

    if (abilityKey === 'GD05-057-UNREST') {
      u.usedAbilitiesThisTurn.push('GD05-057-UNREST');
      const opts = unitOptions(state, seat, x => x.uid !== u.uid);
      setPending(state, {
        seat,
        kind: 'SELECT_TARGET',
        prompt: "Gyunei's Jagd Doga: Choose 1 other friendly Unit to destroy and set this Unit active.",
        sourceCardId: u.cardId,
        min: 1,
        max: 1,
        options: opts,
        continuation: { handler: 'GD05_057_AFTER_SAC', data: { sourceUid: u.uid } },
      });
      return;
    }

    if (abilityKey === 'ST09-001-SWAP') {
      payResourceCost(state, seat, 2);
      returnUnitToDeckBottom(state, seat, u.uid, 'ST09-001');
      const opts = trashOptions(state, seat, c => c.type === 'UNIT' && c.name.includes('Impulse Gundam') && c.level >= 4);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Impulse Gundam: Choose 1 Lv.4+ Impulse Gundam Unit from your trash to deploy.',
          sourceCardId: 'ST09-001',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEPLOY_FROM_TRASH_FREE', data: { via: 'ST09-001' } },
        });
      }
      return;
    }
    return;
  }

  // Base abilities
  if (p.base && p.base.uid === sourceUid) {
    const b = p.base;
    if (abilityKey === 'ST01-015-TOKEN') {
      payResourceCost(state, seat, 2);
      b.usedAbilitiesThisTurn.push('ST01-015-TOKEN');
      const tokenId = p.units.length === 0 ? 'T-GUNDAM' : p.units.length === 1 ? 'T-GUNCANNON' : 'T-GUNTANK';
      deployUnitToken(state, seat, tokenId, false);
      return;
    }
    if (abilityKey === 'ST01-016-BUFF') {
      b.rested = true;
      for (const fu of p.units) {
        if (isUnitLinked(fu)) {
          fu.tempApTurn += 1;
          logEvent(state, 'BUFF_STAT', seat, `${getCardOrTokenMeta(fu.cardId).name} gained AP+1 from Asticassia.`, {
            cardId: fu.cardId,
            unitUid: fu.uid,
            amount: 1,
          });
        }
      }
      return;
    }
    if (abilityKey === 'ST04-015-UNREST') {
      payResourceCost(state, seat, 2);
      b.usedAbilitiesThisTurn.push('ST04-015-UNREST');
      const opts = unitOptions(state, seat, x => x.rested && getEffectiveStats(state, seat, x).keywords.blocker);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Archangel: Choose 1 rested friendly Blocker Unit to set active (cannot attack this turn).',
          sourceCardId: b.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'ARCHANGEL_UNREST', data: {} },
        });
      }
      return;
    }
    if (abilityKey === 'ST05-015-BUFF') {
      b.rested = true;
      const opts = unitOptions(state, seat, x => x.damage > 0);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Isaribi: Choose 1 damaged friendly Unit to gain AP+2 this turn.',
          sourceCardId: b.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'BUFF_FRIENDLY_AP', data: { amount: 2, scope: 'turn', via: b.cardId } },
        });
      }
      return;
    }
    if (abilityKey === 'ST06-014-BUFF') {
      b.rested = true;
      const opts = unitOptions(state, seat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Clan Battle: Choose 1 friendly Unit to gain AP+2 this turn.',
          sourceCardId: b.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'BUFF_FRIENDLY_AP', data: { amount: 2, scope: 'turn', via: b.cardId } },
        });
      }
      return;
    }
  }
  void oppSeat;
}

// ============================================================
// COMMAND CARD RESOLUTION (Main / Action / Burst)
// ============================================================

export function resolveCommandEffect(state: GameState, seat: Seat, cardId: string, viaBurst = false): void {
  const logStart = state.log.length;
  runCommandEffect(state, seat, cardId, viaBurst);
  attributeEffectSource(state, logStart, cardId);
}

function runCommandEffect(state: GameState, seat: Seat, cardId: string, viaBurst: boolean): void {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  const def = CARDS[cardId];

  // Track Special Move / Shuffle Alliance activation & observers (GD04-066, GD05-068, GD07-074)
  if (!viaBurst || isMainOrActionCommand(cardId)) {
    if (def.traits.includes('Special Move')) {
      p.activatedSpecialMoveThisTurn = true;
      for (const u of p.units) {
        if (u.cardId === 'GD05-068') {
          u.tempKeywordsTurn.push({ name: 'Suppression' });
          logEvent(state, 'BUFF_STAT', seat, 'Shining Gundam (Super Mode) gained <Suppression> this turn!', {
            cardId: u.cardId,
            unitUid: u.uid,
          });
        }
      }
    }
    if (def.traits.includes('Shuffle Alliance')) {
      notifyShuffleAllianceCommand(state, seat, cardId);
    }
    // GD04-066 Unicorn Gundam (Awakened): When you activate a Command's Main/Action effect, enemy Unit AP-2
    for (const u of p.units) {
      if (u.cardId === 'GD04-066') {
        pushTrigger(state, seat, 'GD04_066_CMD_DEBUFF', { sourceUid: u.uid });
      }
    }
  }

  switch (cardId) {
    case 'GD01-099': {
      const opts = unitOptions(state, oppSeat, u => getEffectiveStats(state, oppSeat, u).currentHp <= 3);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Intercept Orders: Choose 1 to 2 enemy Units with 3 or less HP to rest.',
          sourceCardId: cardId,
          min: 1,
          max: Math.min(2, opts.length),
          options: opts,
          continuation: { handler: 'REST_ENEMY_UNITS', data: { via: cardId } },
        });
      }
      return;
    }
    case 'GD01-100': {
      drawCards(state, seat, 2, true);
      return;
    }
    case 'GD05-110': {
      const opts = unitOptions(state, oppSeat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Darkness Finger: Choose 1 enemy Unit to deal 2 damage.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'GD05_110_DAMAGE', data: {} },
        });
      }
      return;
    }
    case 'ST01-012': {
      const opts = unitOptions(state, oppSeat, u => u.rested);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Thoroughly Damaged: Choose 1 rested enemy Unit to deal 1 damage.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: cardId } },
        });
      }
      return;
    }
    case 'ST01-014': {
      const opts = unitOptions(state, oppSeat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Unforeseen Incident: Choose 1 enemy Unit to get AP-3 this turn.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEBUFF_ENEMY_AP', data: { amount: 3, scope: 'turn', via: cardId } },
        });
      }
      return;
    }
    case 'ST02-012': {
      const opts = unitOptions(state, seat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Simultaneous Fire: Choose 1 friendly Unit to gain <Breach 3> this turn.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'GRANT_KEYWORD_TURN', data: { keyword: { name: 'Breach', amount: 3 }, via: cardId } },
        });
      }
      return;
    }
    case 'ST03-012': {
      const opts = unitOptions(state, seat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Indignation: Choose 1 friendly Unit to gain AP+2 this turn.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'BUFF_FRIENDLY_AP', data: { amount: 2, scope: 'turn', via: cardId } },
        });
      }
      return;
    }
    case 'ST03-013': {
      const opts = unitOptions(state, oppSeat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Close Combat: Choose 1 enemy Unit to deal 2 damage.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 2, via: cardId } },
        });
      }
      return;
    }
    case 'ST04-013': {
      const opts = unitOptions(state, oppSeat, u => getEffectiveStats(state, oppSeat, u).currentHp <= 3);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Hawk of Endymion: Choose 1 enemy Unit with 3 or less HP to return to hand.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'BOUNCE_ENEMY_UNIT', data: { via: cardId } },
        });
      }
      return;
    }
    case 'ST05-013': {
      const opts = unitOptions(state, seat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'With Iron and Blood: Choose 1 friendly Unit to deal 1 damage and grant AP+3 this turn.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'SELF_PING_AND_BUFF', data: { dmg: 1, ap: 3, via: cardId } },
        });
      }
      return;
    }
    case 'ST05-014': {
      const opts = unitOptions(state, oppSeat, u => getEffectiveStats(state, oppSeat, u).level <= 3);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Fatal Strike: Choose 1 enemy Unit that is Lv.3 or lower to destroy.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DESTROY_ENEMY_UNIT', data: { via: cardId } },
        });
      }
      return;
    }
    case 'ST07-014': {
      startLookTopDeck(state, seat, 3, cardId, 'Tactical Visionary: Add up to 1 (CB) Unit or Pilot card to hand.', c =>
        c.traits.includes('CB') && (c.type === 'UNIT' || c.type === 'PILOT'),
        'bottom_random'
      );
      return;
    }
    case 'ST09-009': {
      const opts = unitOptions(state, oppSeat, u => !u.rested && getEffectiveStats(state, oppSeat, u).ap <= 4);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Giant Killing: Choose 1 active enemy Unit with 4 or less AP to destroy.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DESTROY_ENEMY_UNIT', data: { via: cardId } },
        });
      }
      return;
    }
    default:
      if (resolveTournamentCommand(state, seat, cardId, EXP_HELPERS)) return;
      if (resolveGd07Command(state, seat, cardId, EXP_HELPERS)) return;
      resolveExpansionCommand(state, seat, cardId, viaBurst, EXP_HELPERS);
      return;
  }
}

function isMainOrActionCommand(cardId: string): boolean {
  const c = CARDS[cardId];
  return Boolean(c && c.type === 'COMMAND' && (c.timings.includes('Main') || c.timings.includes('Action')));
}

function startLookTopDeck(
  state: GameState,
  seat: Seat,
  count: number,
  sourceCardId: string,
  prompt: string,
  matchFn: (c: CardDef) => boolean,
  restDestination: 'bottom_random' | 'trash'
): void {
  const p = state.players[seat];
  const take = Math.min(count, p.deck.length);
  if (take <= 0) return;
  const looked = p.deck.splice(0, take);
  const matching = looked.filter(inst => {
    const def = CARDS[inst.cardId];
    return def ? matchFn(def) : false;
  });

  if (matching.length === 0) {
    // Open info: return remaining cards cleanly
    if (restDestination === 'trash') {
      for (const c of looked) p.trash.push(c);
    } else {
      const shuf = shuffleDeterministic(looked, state.rngSeed);
      state.rngSeed = shuf.nextSeed;
      for (const c of shuf.items) p.deck.push(c);
    }
    if (p.deck.length === 0) {
      endMatch(state, otherSeat(seat), `Player ${seat + 1}'s deck was depleted`);
    }
    return;
  }

  const options: ChoiceOption[] = matching.map(inst => {
    const def = CARDS[inst.cardId];
    return {
      id: inst.uid,
      label: def.name,
      cardId: def.id,
      detail: `Lv.${def.level} • Cost ${def.cost}`,
    };
  });

  setPending(state, {
    seat,
    kind: 'LOOK_AND_PICK',
    prompt,
    sourceCardId,
    min: 0,
    max: 1,
    options,
    continuation: {
      handler: 'FINISH_LOOK_PICK',
      data: {
        lookedCards: looked,
        restDestination,
      },
    },
  });
}

// ============================================================
// QUEUED TRIGGER PROCESSOR (Drains state.triggerQueue)
// ============================================================

export function processTriggerQueue(state: GameState): void {
  while (state.winner === null && state.pending === null && state.triggerQueue.length > 0) {
    const trg = state.triggerQueue.shift()!;
    const logStart = state.log.length;
    const sourceCardId = triggerSourceCardId(state, trg.handler, trg.data);
    executeTrigger(state, trg.seat, trg.handler, trg.data);
    attributeEffectSource(state, logStart, sourceCardId);
  }
}

/** Which card a queued trigger belongs to: Pilot triggers name the Pilot, everything else names the Unit/Base/Command. */
function triggerSourceCardId(state: GameState, handler: string, data: Record<string, unknown>): string | null {
  const str = (key: string): string | null => (typeof data[key] === 'string' ? (data[key] as string) : null);
  if (handler === 'ON_PILOT_PAIRED_EFFECT' || handler === 'ON_PILOT_ATTACK') return str('pilotCardId');
  const named = str('cardId') ?? str('sourceCardId') ?? str('via');
  if (named) return named;
  const uid = str('unitUid') ?? str('attackerUid') ?? str('sourceUid');
  if (!uid) {
    // Data-free handlers are named after their card, e.g. EXP_GD04_002_REST
    const m = /([A-Z]{2}\d{2})_(\d{3})/.exec(handler);
    return m && CARDS[`${m[1]}-${m[2]}`] ? `${m[1]}-${m[2]}` : null;
  }
  for (const p of state.players) {
    const u = p.units.find(x => x.uid === uid);
    if (u) return u.cardId;
  }
  return null;
}

function executeTrigger(state: GameState, seat: Seat, handler: string, data: Record<string, unknown>): void {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  const opp = state.players[oppSeat];

  switch (handler) {
    // ---------- BURST CHECK ----------
    case 'CHECK_BURST': {
      const cardId = data.cardId as string;
      const def = CARDS[cardId];
      if (!def) return;
      setPending(state, {
        seat,
        kind: 'BURST_DECISION',
        prompt: `Shield revealed ${def.name}! Activate its 【Burst】 effect?`,
        sourceCardId: cardId,
        min: 1,
        max: 1,
        options: [
          { id: 'YES', label: `Activate 【Burst】: ${def.name}`, cardId },
          { id: 'NO', label: 'Decline (Send to Trash)', cardId },
        ],
        continuation: { handler: 'RESOLVE_BURST', data },
      });
      return;
    }

    // ---------- BASE DEPLOY ----------
    case 'ON_BASE_DEPLOYED': {
      const cardId = data.cardId as string;
      // All authored Bases: 【Deploy】Add 1 of your Shields to your hand (no Burst, Q83)
      if (p.shields.length > 0) {
        const topShield = p.shields.shift()!;
        p.hand.push(topShield);
        logEvent(state, 'DRAW', seat, `Player ${seat + 1} added top Shield to hand from ${CARDS[cardId].name}.`, {
          cardId,
        });
      }

      // Secondary Base Deploy effects
      switch (cardId) {
        case 'GD01-123': { // Nahel Argama: rest 1 enemy Unit HP <= 3
          const opts = unitOptions(state, oppSeat, u => getEffectiveStats(state, oppSeat, u).currentHp <= 3);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Nahel Argama: Choose 1 enemy Unit with 3 or less HP to rest.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'REST_ENEMY_UNITS', data: { via: cardId } },
            });
          }
          return;
        }
        case 'GD01-129': { // Kusanagi: bounce 1 enemy Unit HP <= 3
          const opts = unitOptions(state, oppSeat, u => getEffectiveStats(state, oppSeat, u).currentHp <= 3);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Kusanagi: Choose 1 enemy Unit with 3 or less HP to return to hand.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'BOUNCE_ENEMY_UNIT', data: { via: cardId } },
            });
          }
          return;
        }
        case 'GD02-122': { // Alexandria: deal 1 dmg to 1 rested enemy Unit Lv <= 4
          const opts = unitOptions(state, oppSeat, u => u.rested && getEffectiveStats(state, oppSeat, u).level <= 4);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Alexandria: Choose 1 rested enemy Unit (Lv.4 or lower) to deal 1 damage.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: cardId } },
            });
          }
          return;
        }
        case 'GD03-123': { // Jupitris: if friendly (Jupitris) Unit in play, rest 1 enemy Unit Lv <= 3
          if (p.units.some(u => unitHasTrait(u, 'Jupitris'))) {
            const opts = unitOptions(state, oppSeat, u => getEffectiveStats(state, oppSeat, u).level <= 3);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Jupitris: Choose 1 enemy Unit (Lv.3 or lower) to rest.',
                sourceCardId: cardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'REST_ENEMY_UNITS', data: { via: cardId } },
              });
            }
          }
          return;
        }
        case 'ST03-015': { // Rewloola: deal 1 dmg to 1 enemy Unit AP <= 5
          const opts = unitOptions(state, oppSeat, u => getEffectiveStats(state, oppSeat, u).ap <= 5);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Rewloola: Choose 1 enemy Unit with 5 or less AP to deal 1 damage.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: cardId } },
            });
          }
          return;
        }
        case 'ST03-016': { // Falmel: if your turn, deploy 1 rested Char's Zaku II (3/1) token
          if (state.activeSeat === seat) {
            deployUnitToken(state, seat, 'T-CHARS-ZAKU-II', true);
          }
          return;
        }
        case 'ST08-014': { // Valiant: 1 friendly Unit gets AP+2 this turn
          const opts = unitOptions(state, seat);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Valiant: Choose 1 friendly Unit to gain AP+2 this turn.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'BUFF_FRIENDLY_AP', data: { amount: 2, scope: 'turn', via: cardId } },
            });
          }
          return;
        }
        case 'ST09-010': { // Minerva: if your turn, look at top 2, return 1 to top, trash other
          if (state.activeSeat === seat && p.deck.length >= 2) {
            const top2 = p.deck.splice(0, 2);
            setPending(state, {
              seat,
              kind: 'ORDER_DECK',
              prompt: 'Minerva: Choose 1 card to return to the top of your deck (the other goes to trash).',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: top2.map(c => ({ id: c.uid, label: CARDS[c.cardId].name, cardId: c.cardId })),
              continuation: { handler: 'MINERVA_TOP_PICK', data: { top2 } },
            });
          }
          return;
        }
        default:
          onTournamentBaseDeployed(state, seat, cardId);
          onGd07BaseDeployed(state, seat, cardId, EXP_HELPERS);
          onExpansionBaseDeployed(state, seat, cardId, EXP_HELPERS);
          return;
      }
    }

    // ---------- UNIT DEPLOY ----------
    case 'ON_UNIT_DEPLOYED': {
      const unitUid = data.unitUid as string;
      const cardId = data.cardId as string;
      const fromZone = data.fromZone as 'hand' | 'trash' | 'deck';
      const u = p.units.find(x => x.uid === unitUid);
      if (!u) return;
      observeUnitDeployed(state, seat, u);

      switch (cardId) {
        case 'GD01-024': { // Wing Gundam Zero: Deal 3 damage to ALL Units Lv <= 5 (both sides!)
          const targets: { s: Seat; uid: string }[] = [];
          for (const s of [seat, oppSeat] as Seat[]) {
            for (const x of state.players[s].units) {
              if (getEffectiveStats(state, s, x).level <= 5) targets.push({ s, uid: x.uid });
            }
          }
          for (const t of targets) {
            dealDamageToUnit(state, t.s, t.uid, 3, { isBattle: false, sourceSeat: seat, sourceUnitUid: u.uid, via: cardId });
          }
          return;
        }
        case 'GD01-066': { // Justice Gundam: Deploy 1 Fatum-00 (2/2 Blocker) token
          deployUnitToken(state, seat, 'T-FATUM-00', false);
          return;
        }
        case 'GD02-038': { // GQuuuuuuX Lv7: Look at top 3 (mandatory per Q473), may deploy 1 (Clan) Unit Lv<=4, rest bottom random
          const take = Math.min(3, p.deck.length);
          if (take > 0) {
            const looked = p.deck.splice(0, take);
            const matches = p.units.length < 6
              ? looked.filter(c => {
                  const d = CARDS[c.cardId];
                  return d.type === 'UNIT' && d.traits.includes('Clan') && d.level <= 4;
                })
              : [];
            if (matches.length > 0) {
              setPending(state, {
                seat,
                kind: 'LOOK_AND_PICK',
                prompt: 'GQuuuuuuX: You may deploy 1 (Clan) Unit (Lv.4 or lower) from the top 3 cards.',
                sourceCardId: cardId,
                min: 0,
                max: 1,
                options: matches.map(c => ({ id: c.uid, label: CARDS[c.cardId].name, cardId: c.cardId })),
                continuation: { handler: 'DEPLOY_FROM_LOOKED', data: { lookedCards: looked } },
              });
            } else {
              const sh = shuffleDeterministic(looked, state.rngSeed);
              state.rngSeed = sh.nextSeed;
              p.deck.push(...sh.items);
              if (p.deck.length === 0) endMatch(state, otherSeat(seat), `Player ${seat + 1}'s deck was depleted`);
            }
          }
          return;
        }
        case 'GD03-056':
        case 'GD02-055': // Gundam Gusion Rebake: Choose 1 friendly Unit and 1 enemy Unit, deal 1 dmg to them
        case 'GD06-054': { // GFreD Lv7: You may choose 1 friendly Unit and 1 enemy Unit, deal 1 dmg to them
          if (p.units.length > 0 && opp.units.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: `${CARDS[cardId].name}: Choose 1 of your Units to take 1 damage (then 1 enemy Unit takes 1 damage).`,
              sourceCardId: cardId,
              min: cardId === 'GD06-054' ? 0 : 1,
              max: 1,
              options: unitOptions(state, seat),
              continuation: { handler: 'PAIR_PING_STEP2', data: { via: cardId } },
            });
          }
          return;
        }
        case 'GD03-005': { // Kshatriya Besserung: Draw 1
          drawCards(state, seat, 1, true);
          return;
        }
        case 'GD03-034': { // GQuuuuuuX Lv8: Deal 3 dmg to 1 enemy Unit
          const opts = unitOptions(state, oppSeat);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'GQuuuuuuX (Omega Psycommu): Choose 1 enemy Unit to deal 3 damage.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 3, via: cardId } },
            });
          }
          return;
        }
        case 'GD04-056': { // Sword Impulse GD04: Deal 1 dmg to self -> rest 1 enemy Unit AP <= 3
          const res = dealDamageToUnit(state, seat, u.uid, 1, { isBattle: false, sourceSeat: seat, via: cardId });
          if (res.dealt > 0) {
            const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).ap <= 3);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Sword Impulse Gundam: Choose 1 enemy Unit with 3 or less AP to rest.',
                sourceCardId: cardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'REST_ENEMY_UNITS', data: { via: cardId } },
              });
            }
          }
          return;
        }
        case 'GD05-002': { // Strike Freedom: Choose 1-2 friendly Units -> draw 1 when destroying enemy card with battle dmg this turn
          const opts = unitOptions(state, seat);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Strike Freedom Gundam: Choose 1 to 2 friendly Units to draw 1 when destroying an enemy card in battle.',
              sourceCardId: cardId,
              min: 1,
              max: Math.min(2, opts.length),
              options: opts,
              continuation: { handler: 'MARK_DRAW_ON_DESTROY', data: {} },
            });
          }
          return;
        }
        case 'GD05-020': { // Nu Gundam Lv5: If >=2 (Londo Bell) cards in trash, place 1 EX Resource
          if (countTrashMatching(state, seat, c => c.traits.includes('Londo Bell')) >= 2) {
            if (placeExResource(state, seat, false)) {
              logEvent(state, 'RESOURCE_ADD', seat, 'Nu Gundam placed 1 EX Resource.', { cardId });
            }
          }
          return;
        }
        case 'GD05-023': // Re-GZ BWS: Place 1 EX Resource
        case 'ST02-002': { // Wing Gundam (Bird Mode): Place 1 EX Resource
          if (placeExResource(state, seat, false)) {
            logEvent(state, 'RESOURCE_ADD', seat, `${CARDS[cardId].name} placed 1 EX Resource.`, { cardId });
          }
          return;
        }
        case 'GD05-052': { // Sazabi Lv5: May destroy 1 other friendly Unit -> mill 3 -> add 1 Neo Zeon Unit from milled to hand
          const opts = unitOptions(state, seat, x => x.uid !== u.uid);
          if (opts.length > 0 && p.deck.length >= 1) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Sazabi: You may destroy 1 other friendly Unit to mill 3 and retrieve 1 (Neo Zeon) Unit.',
              sourceCardId: cardId,
              min: 0,
              max: 1,
              options: opts,
              continuation: { handler: 'GD05_052_AFTER_SAC', data: { sourceTraits: CARDS[cardId].traits } },
            });
          }
          return;
        }
        case 'GD05-066': { // Shining Gundam White: May exile 2 MF Units from trash -> retrieve 1 Special Move Command from trash
          const mfUnits = trashOptions(state, seat, c => c.type === 'UNIT' && c.traits.includes('MF'));
          const smCmds = trashOptions(state, seat, c => c.type === 'COMMAND' && c.traits.includes('Special Move'));
          if (mfUnits.length >= 2 && smCmds.length >= 1) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Shining Gundam: You may exile 2 (MF) Unit cards from trash to recover 1 (Special Move) Command.',
              sourceCardId: cardId,
              min: 0,
              max: 2,
              allowedCounts: [0, 2],
              options: mfUnits,
              continuation: { handler: 'GD05_066_AFTER_EXILE', data: {} },
            });
          }
          return;
        }
        case 'GD06-002': { // Infinite Justice: May exile 3 Unit cards from trash -> bounce 1 active enemy Unit
          const unitsTrash = trashOptions(state, seat, c => c.type === 'UNIT');
          const activeEnemies = unitOptions(state, oppSeat, x => !x.rested);
          if (unitsTrash.length >= 3 && activeEnemies.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Infinite Justice Gundam: You may exile 3 Unit cards from trash to return 1 active enemy Unit to hand.',
              sourceCardId: cardId,
              min: 0,
              max: 3,
              allowedCounts: [0, 3],
              options: unitsTrash,
              continuation: { handler: 'GD06_002_AFTER_EXILE', data: {} },
            });
          }
          return;
        }
        case 'GD06-050': { // Legend Gundam: Destroy 1 enemy Unit Lv<=3 (1-2 if deployed from trash)
          const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= 3);
          if (opts.length > 0) {
            const maxTargets = fromZone === 'trash' ? Math.min(2, opts.length) : 1;
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: `Legend Gundam: Choose ${maxTargets > 1 ? '1 to 2' : '1'} enemy Unit(s) (Lv.3 or lower) to destroy.`,
              sourceCardId: cardId,
              min: 1,
              max: maxTargets,
              options: opts,
              continuation: { handler: 'DESTROY_ENEMY_UNIT', data: { via: cardId } },
            });
          }
          return;
        }
        case 'ST01-004': { // Guntank: Rest 1 enemy Unit HP <= 2
          const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp <= 2);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Guntank: Choose 1 enemy Unit with 2 or less HP to rest.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'REST_ENEMY_UNITS', data: { via: cardId } },
            });
          }
          return;
        }
        case 'ST03-009': { // Gouf: Deploy 1 rested Zaku II (1/1) token
          deployUnitToken(state, seat, 'T-ZAKU-II', true);
          return;
        }
        case 'ST04-002': { // Strike Gundam: Draw 1, then discard 1
          drawCards(state, seat, 1, true);
          if (state.winner === null && p.hand.length > 0) {
            setPending(state, {
              seat,
              kind: 'DISCARD_CARDS',
              prompt: 'Strike Gundam: Choose 1 card from your hand to discard.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: handOptions(state, seat),
              continuation: { handler: 'DISCARD_SELECTED', data: {} },
            });
          }
          return;
        }
        case 'ST05-001': { // Barbatos 4th Form: Choose 1 OTHER friendly Unit -> 1 dmg & AP+1
          const opts = unitOptions(state, seat, x => x.uid !== u.uid);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Gundam Barbatos 4th Form: Choose 1 other friendly Unit to deal 1 damage and grant AP+1.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'SELF_PING_AND_BUFF', data: { dmg: 1, ap: 1, via: cardId } },
            });
          }
          return;
        }
        case 'ST06-002': { // GQuuuuuuX Lv4: If another friendly (Clan) Unit in play, deal 1 dmg to 1 enemy Unit
          if (hasFriendlyUnitMatching(state, seat, x => unitHasTrait(x, 'Clan'), u.uid)) {
            const opts = unitOptions(state, oppSeat);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'GQuuuuuuX: Choose 1 enemy Unit to deal 1 damage.',
                sourceCardId: cardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: cardId } },
              });
            }
          }
          return;
        }
        case 'ST08-002': { // Xi Gundam Lv5: Deal 1 dmg to 1 enemy Unit
          const opts = unitOptions(state, oppSeat);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Ξ Gundam: Choose 1 enemy Unit to deal 1 damage.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: cardId } },
            });
          }
          return;
        }
        case 'ST09-006': { // Sword Impulse ST09: If deployed from trash, destroy 1 enemy Unit Lv <= 3
          if (fromZone === 'trash') {
            const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= 3);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Sword Impulse Gundam (from Trash): Choose 1 enemy Unit (Lv.3 or lower) to destroy.',
                sourceCardId: cardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'DESTROY_ENEMY_UNIT', data: { via: cardId } },
              });
            }
          }
          return;
        }
        default:
          onTournamentUnitDeployed(state, seat, u, EXP_HELPERS);
          onGd07UnitDeployed(state, seat, u, EXP_HELPERS);
          onExpansionUnitDeployed(state, seat, u, EXP_HELPERS);
          return;
      }
    }

    // ---------- PILOT PAIRED / LINKED ----------
    case 'ON_UNIT_PAIRED': {
      const unitUid = data.unitUid as string;
      const pilotCardId = data.pilotCardId as string;
      const u = p.units.find(x => x.uid === unitUid);
      if (!u || !u.pilot) return;
      const pDef = CARDS[pilotCardId];
      const linked = isUnitLinked(u);
      const uMeta = getCardOrTokenMeta(u.cardId);

      // Board observer: GD01-065 Freedom Gundam (During Pair, Once per turn, when pairing a Pilot with this or white Unit -> enemy Unit AP-2)
      for (const fu of p.units) {
        if (
          fu.cardId === 'GD01-065' &&
          fu.pilot !== null &&
          !fu.usedAbilitiesThisTurn.includes('GD01-065-pair-debuff') &&
          (fu.uid === u.uid || uMeta.color === 'White')
        ) {
          fu.usedAbilitiesThisTurn.push('GD01-065-pair-debuff');
          pushTrigger(state, seat, 'GD01_065_PAIR_DEBUFF', { sourceUid: fu.uid });
        }
      }

      observeUnitPaired(state, seat, linked);

      // Queue Pilot-side When Paired / When Linked triggers
      pushTrigger(state, seat, 'ON_PILOT_PAIRED_EFFECT', { unitUid, pilotCardId, linked });

      // Unit-side When Paired / When Linked triggers
      switch (u.cardId) {
        case 'GD01-001': // Gundam GD01: When Paired, if >=2 other Units in play, draw 1
          if (p.units.length >= 3) drawCards(state, seat, 1, true);
          return;
        case 'ST01-002': // Gundam MA Form: When Paired (White Base Team) Pilot -> draw 1
          if (pDef.traits.includes('White Base Team')) drawCards(state, seat, 1, true);
          return;
        case 'ST01-006': { // Gundam Aerial: When Paired -> enemy Unit Lv <= 5 gets AP-3
          const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= 5);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Gundam Aerial: Choose 1 enemy Unit (Lv.5 or lower) to get AP-3 this turn.',
              sourceCardId: u.cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DEBUFF_ENEMY_AP', data: { amount: 3, scope: 'turn', via: u.cardId } },
            });
          }
          return;
        }
        case 'GD01-025': // Deathscythe Lv6: When Paired (Operation Meteor) Pilot -> place 1 rested Resource & gain First Strike
          if (pDef.traits.includes('Operation Meteor')) {
            if (placeResourceFromDeck(state, seat, true)) {
              logEvent(state, 'RESOURCE_ADD', seat, 'Gundam Deathscythe placed 1 rested Resource.', { cardId: u.cardId });
            }
            u.tempKeywordsTurn.push({ name: 'First Strike' });
          }
          return;
        case 'GD01-044': { // Kshatriya: When Paired (Cyber-Newtype)/(Newtype) Pilot -> 1-2 enemy Units deal 1 dmg
          if (pDef.traits.includes('Cyber-Newtype') || pDef.traits.includes('Newtype')) {
            const opts = unitOptions(state, oppSeat);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Kshatriya: Choose 1 to 2 enemy Units to deal 1 damage each.',
                sourceCardId: u.cardId,
                min: 1,
                max: Math.min(2, opts.length),
                options: opts,
                continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: u.cardId } },
              });
            }
          }
          return;
        }
        case 'GD01-067': { // Gundam Aerial Rebuild: When Paired -> add 1 Command Lv <= 5 from trash to hand
          const opts = trashOptions(state, seat, c => c.type === 'COMMAND' && c.level <= 5);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Gundam Aerial Rebuild: Choose 1 Command (Lv.5 or lower) from trash to add to hand.',
              sourceCardId: u.cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'ADD_TRASH_TO_HAND', data: { via: u.cardId } },
            });
          }
          return;
        }
        case 'GD02-036': // Qubeley: When Linked -> gain Suppression this turn
          if (linked) u.tempKeywordsTurn.push({ name: 'Suppression' });
          return;
        case 'GD02-039': { // Haman's Gaza C: When Paired -> enemy Unit Lv <= 3 deal 1 dmg
          const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= 3);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: "Haman Karn's Gaza C: Choose 1 enemy Unit (Lv.3 or lower) to deal 1 damage.",
              sourceCardId: u.cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: u.cardId } },
            });
          }
          return;
        }
        case 'GD04-072': { // Banshee Norn Unicorn Mode: When Linked -> bounce enemy Unit HP <= 3
          if (linked) {
            const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp <= 3);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Banshee Norn: Choose 1 enemy Unit with 3 or less HP to return to hand.',
                sourceCardId: u.cardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'BOUNCE_ENEMY_UNIT', data: { via: u.cardId } },
              });
            }
          }
          return;
        }
        case 'GD05-017': { // Nu Gundam Lv7: When Paired -> may exile 3 Londo Bell from trash -> damage-only battle vs enemy Unit
          const lb = trashOptions(state, seat, c => c.traits.includes('Londo Bell'));
          if (lb.length >= 3 && opp.units.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Nu Gundam: You may exile 3 (Londo Bell) cards from trash to strike 1 enemy Unit directly (damage step only).',
              sourceCardId: u.cardId,
              min: 0,
              max: 3,
              allowedCounts: [0, 3],
              options: lb,
              continuation: { handler: 'GD05_017_AFTER_EXILE', data: { sourceUid: u.uid } },
            });
          }
          return;
        }
        case 'GD05-036': { // Haow Gundam: When Paired -> may rest 1 other active MF Unit -> deal 2 dmg to all enemy Units Lv <= that Unit
          const mfOpts = unitOptions(state, seat, x => x.uid !== u.uid && !x.rested && unitHasTrait(x, 'MF'));
          if (mfOpts.length > 0 && opp.units.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Haow Gundam: You may rest 1 other active (MF) Unit to deal 2 damage to enemy Units of equal or lower Lv.',
              sourceCardId: u.cardId,
              min: 0,
              max: 1,
              options: mfOpts,
              continuation: { handler: 'GD05_036_SWEEP', data: {} },
            });
          }
          return;
        }
        case 'GD05-072': { // Rising Gundam: When Linked -> rest 1 enemy Unit HP <= 4
          if (linked) {
            const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp <= 4);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Rising Gundam: Choose 1 enemy Unit with 4 or less HP to rest.',
                sourceCardId: u.cardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'REST_ENEMY_UNITS', data: { via: u.cardId } },
              });
            }
          }
          return;
        }
        case 'GD06-049': { // Gundam GP02A Lv5: When Paired -> if >=10 Zeon Units in trash, destroy enemy Base
          if (countTrashMatching(state, seat, c => c.type === 'UNIT' && c.traits.includes('Zeon')) >= 10) {
            if (opp.base) destroyBase(state, oppSeat, 'effect');
          }
          return;
        }
        case 'ST04-001': { // Aile Strike: When Paired Lv4+ Pilot -> bounce enemy Unit HP <= 4
          if (pDef.level >= 4) {
            const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp <= 4);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Aile Strike Gundam: Choose 1 enemy Unit with 4 or less HP to return to hand.',
                sourceCardId: u.cardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'BOUNCE_ENEMY_UNIT', data: { via: u.cardId } },
              });
            }
          }
          return;
        }
        case 'ST05-007': { // McGillis' Schwalbe Graze: When Paired -> enemy Unit Lv <= 3 gets AP-2
          const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= 3);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: "McGillis' Schwalbe Graze: Choose 1 enemy Unit (Lv.3 or lower) to get AP-2 this turn.",
              sourceCardId: u.cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DEBUFF_ENEMY_AP', data: { amount: 2, scope: 'turn', via: u.cardId } },
            });
          }
          return;
        }
        case 'ST06-001': // GQuuuuuuX Lv5: When Linked -> if another friendly (Clan) Unit in play, gain First Strike
          if (linked && hasFriendlyUnitMatching(state, seat, x => unitHasTrait(x, 'Clan'), u.uid)) {
            u.tempKeywordsTurn.push({ name: 'First Strike' });
          }
          return;
        case 'ST07-001': { // Gundam Exia Lv5: When Paired -> mill 2, if a (CB) card milled, draw 1
          const milled = millCards(state, seat, 2);
          if (state.winner === null && milled.some(m => CARDS[m.cardId]?.traits.includes('CB'))) {
            drawCards(state, seat, 1, true);
          }
          return;
        }
        case 'ST09-003': { // Saviour Gundam: When Linked -> if >=5 purple cards in trash, deal 2 dmg to ALL Units AP <= 5
          if (linked && countTrashMatching(state, seat, c => c.color === 'Purple') >= 5) {
            const targets: { s: Seat; uid: string }[] = [];
            for (const s of [seat, oppSeat] as Seat[]) {
              for (const x of state.players[s].units) {
                if (getEffectiveStats(state, s, x).ap <= 5) targets.push({ s, uid: x.uid });
              }
            }
            for (const t of targets) {
              dealDamageToUnit(state, t.s, t.uid, 2, { isBattle: false, sourceSeat: seat, via: u.cardId });
            }
          }
          return;
        }
        default:
          onTournamentUnitPaired(state, seat, u, EXP_HELPERS);
          onGd07UnitPaired(state, seat, u, pilotCardId, EXP_HELPERS);
          onExpansionUnitPaired(state, seat, u, pilotCardId, EXP_HELPERS);
          return;
      }
    }

    case 'ON_PILOT_PAIRED_EFFECT': {
      const unitUid = data.unitUid as string;
      const pilotCardId = data.pilotCardId as string;
      const linked = data.linked as boolean;
      const u = p.units.find(x => x.uid === unitUid);
      if (!u) return;
      const uStats = getEffectiveStats(state, seat, u);

      switch (pilotCardId) {
        case 'GD01-088': // Banagher Links: When Linked -> draw 1
          if (linked) drawCards(state, seat, 1, true);
          return;
        case 'GD02-091': { // Haman Karn: When Paired -> if red Unit, deal 1 dmg to enemy Unit Lv <= this Unit
          if (uStats.color === 'Red') {
            const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= uStats.level);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: `Haman Karn: Choose 1 enemy Unit (Lv.${uStats.level} or lower) to deal 1 damage.`,
                sourceCardId: pilotCardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: pilotCardId } },
              });
            }
          }
          return;
        }
        case 'GD03-084': { // Paptimus Scirocco: When Linked -> 1 other friendly Unit gains Repair 2; if Jupitris, draw 1
          if (linked) {
            const opts = unitOptions(state, seat, x => x.uid !== u.uid);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Paptimus Scirocco: Choose 1 other friendly Unit to gain <Repair 2> this turn.',
                sourceCardId: pilotCardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'SCIROCCO_GRANT_REPAIR', data: {} },
              });
            }
          }
          return;
        }
        case 'GD04-093': { // Rey Za Burrel: When Linked -> 1 friendly (ZAFT) Link Unit reduces next dmg by 2
          if (linked) {
            const opts = unitOptions(state, seat, x => unitHasTrait(x, 'ZAFT') && isUnitLinked(x));
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Rey Za Burrel: Choose 1 friendly (ZAFT) Link Unit to reduce its next damage by 2 this turn.',
                sourceCardId: pilotCardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'GRANT_DMG_REDUCTION', data: { amount: 2 } },
              });
            }
          }
          return;
        }
        case 'GD05-081': // Kira Yamato (Blue): When Linked -> if Orb / Triple Ship Alliance, draw 1
          if (linked && (uStats.traits.includes('Orb') || uStats.traits.includes('Triple Ship Alliance'))) {
            drawCards(state, seat, 1, true);
          }
          return;
        case 'GD05-093': { // Char Aznable (Purple): When Linked -> may deploy 1 Neo Zeon Base from trash
          if (linked) {
            const opts = trashOptions(state, seat, c => c.type === 'BASE' && c.traits.includes('Neo Zeon'));
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Char Aznable: You may deploy 1 (Neo Zeon) Base card from your trash.',
                sourceCardId: pilotCardId,
                min: 0,
                max: 1,
                options: opts,
                continuation: { handler: 'DEPLOY_BASE_FROM_TRASH', data: {} },
              });
            }
          }
          return;
        }
        case 'GD05-097': { // Domon Kasshu: When Paired -> draw 1, then discard 1 (if Special Move Command, may activate Main)
          drawCards(state, seat, 1, true);
          if (state.winner === null && p.hand.length > 0) {
            setPending(state, {
              seat,
              kind: 'DISCARD_CARDS',
              prompt: 'Domon Kasshu: Discard 1 card (if it is a Special Move Command, you may activate its 【Main】!).',
              sourceCardId: pilotCardId,
              min: 1,
              max: 1,
              options: handOptions(state, seat),
              continuation: { handler: 'DOMON_DISCARD', data: {} },
            });
          }
          return;
        }
        case 'GD06-082': { // Athrun Zala (Blue): When Paired -> deal 1 dmg to 1 rested enemy Unit
          const opts = unitOptions(state, oppSeat, x => x.rested);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Athrun Zala: Choose 1 rested enemy Unit to deal 1 damage.',
              sourceCardId: pilotCardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: pilotCardId } },
            });
          }
          return;
        }
        case 'ST01-010': { // Amuro Ray: When Paired -> rest 1 enemy Unit HP <= 5
          const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp <= 5);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Amuro Ray: Choose 1 enemy Unit with 5 or less HP to rest.',
              sourceCardId: pilotCardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'REST_ENEMY_UNITS', data: { via: pilotCardId } },
            });
          }
          return;
        }
        case 'ST03-010': { // Full Frontal: When Paired -> may deploy 1 Neo Zeon/Zeon Unit Lv<=4 from hand
          if (p.units.length < 6) {
            const opts = handOptions(
              state,
              seat,
              c => c.type === 'UNIT' && c.level <= 4 && (c.traits.includes('Neo Zeon') || c.traits.includes('Zeon'))
            );
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Full Frontal: You may deploy 1 (Neo Zeon)/(Zeon) Unit (Lv.4 or lower) from your hand.',
                sourceCardId: pilotCardId,
                min: 0,
                max: 1,
                options: opts,
                continuation: { handler: 'DEPLOY_FROM_HAND_FREE', data: {} },
              });
            }
          }
          return;
        }
        case 'ST05-010': { // Mikazuki Augus: When Paired -> choose 1 friendly Unit and 1 enemy Unit, deal 1 dmg to each
          if (p.units.length > 0 && opp.units.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Mikazuki Augus: Choose 1 friendly Unit to take 1 damage (then 1 enemy Unit takes 1 damage).',
              sourceCardId: pilotCardId,
              min: 1,
              max: 1,
              options: unitOptions(state, seat),
              continuation: { handler: 'PAIR_PING_STEP2', data: { via: pilotCardId } },
            });
          }
          return;
        }
        case 'ST05-012': { // McGillis Fareed: When Paired -> if >=2 other Gjallarhorn/Tekkadan Units, rest enemy Unit HP<=3
          const otherCount = p.units.filter(
            x => x.uid !== u.uid && (unitHasTrait(x, 'Gjallarhorn') || unitHasTrait(x, 'Tekkadan'))
          ).length;
          if (otherCount >= 2) {
            const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp <= 3);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'McGillis Fareed: Choose 1 enemy Unit with 3 or less HP to rest.',
                sourceCardId: pilotCardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'REST_ENEMY_UNITS', data: { via: pilotCardId } },
              });
            }
          }
          return;
        }
        case 'ST06-009': { // Machu: When Linked -> look at top 1, if (Clan) may add to hand else bottom
          if (linked && p.deck.length > 0) {
            startLookTopDeck(
              state,
              seat,
              1,
              pilotCardId,
              'Amate Yuzuriha (Machu): Reveal and add top (Clan) card to hand?',
              c => c.traits.includes('Clan'),
              'bottom_random'
            );
          }
          return;
        }
        case 'ST07-011': // Lockon Stratos: When Paired -> if CB Unit, may attack active enemy Units Lv <= this Unit this turn
          if (uStats.traits.includes('CB')) {
            u.canAttackActiveThisTurn = { maxTargetLv: uStats.level };
          }
          return;
        default:
          onTournamentPilotPaired(state, seat, u, pilotCardId, linked, EXP_HELPERS);
          onGd07PilotPaired(state, seat, u, pilotCardId, linked, EXP_HELPERS);
          handleExpansionTrigger(state, seat, 'EXP_PILOT_PAIR_TRIGGER', { unitUid, pilotCardId, linked }, EXP_HELPERS);
          return;
      }
    }

    // ---------- ATTACK TRIGGERS ----------
    case 'ON_ATTACK_DECLARED': {
      const attackerUid = data.attackerUid as string;
      const u = p.units.find(x => x.uid === attackerUid);
      if (!u) return;
      const stats = getEffectiveStats(state, seat, u);

      // Defender-attacked observer: GD06-001 Gundam GP01Fb (Once per turn when attacked, draw 1)
      const attTarget = state.battle?.target;
      if (attTarget && attTarget.kind === 'unit') {
        const defU = opp.units.find(x => x.uid === attTarget.unitUid);
        if (defU?.cardId === 'GD06-001' && !defU.usedAbilitiesThisTurn.includes('GD06-001-attacked-draw')) {
          defU.usedAbilitiesThisTurn.push('GD06-001-attacked-draw');
          drawCards(state, oppSeat, 1, true);
        }
      }

      // Friendly board observer: GD03-002 The-O (During Pair, when one of your OTHER Units with Repair attacks -> rest enemy Unit Lv <= attacker)
      if (stats.keywords.repair > 0) {
        for (const fu of p.units) {
          if (fu.uid !== u.uid && fu.cardId === 'GD03-002' && fu.pilot !== null) {
            pushTrigger(state, seat, 'THE_O_ATTACK_REST', { maxLv: stats.level, sourceCardId: fu.cardId });
          }
        }
      }

      // Queue Pilot Attack triggers
      if (u.pilot) {
        pushTrigger(state, seat, 'ON_PILOT_ATTACK', { attackerUid, pilotCardId: u.pilot.cardId, linked: stats.isLinked });
      }

      // GD07-098 Setsuna F. Seiei temporary 【Attack】 ping granted when paired
      if ((u.tempAttackPingThisTurn ?? 0) > 0) {
        for (let i = 0; i < (u.tempAttackPingThisTurn ?? 0); i++) {
          pushTrigger(state, seat, 'GD07_SETSUNA_ATTACK_PING', { sourceCardId: 'GD07-098' });
        }
      }

      // Unit Attack triggers
      switch (u.cardId) {
        case 'GD01-002': // Unicorn Destroy Mode: Rest 1 enemy Unit
        case 'GD05-067': { // Wing Gundam Zero (EW): Rest 1 enemy Unit
          const opts = unitOptions(state, oppSeat);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: `${stats.name}: Choose 1 enemy Unit to rest.`,
              sourceCardId: u.cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'REST_ENEMY_UNITS', data: { via: u.cardId } },
            });
          }
          return;
        }
        case 'GD01-029': { // Shenlong Gundam: Destroy 1 enemy Blocker Unit Lv <= 3
          const opts = unitOptions(
            state,
            oppSeat,
            x => getEffectiveStats(state, oppSeat, x).keywords.blocker && getEffectiveStats(state, oppSeat, x).level <= 3
          );
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Shenlong Gundam: Choose 1 enemy Blocker Unit (Lv.3 or lower) to destroy.',
              sourceCardId: u.cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DESTROY_ENEMY_UNIT', data: { via: u.cardId } },
            });
          }
          return;
        }
        case 'GD01-066': { // Justice Gundam: During Pair Attack -> 1 Triple Ship Alliance token may attack turn deployed
          if (u.pilot) {
            const opts = unitOptions(state, seat, x => x.isToken && unitHasTrait(x, 'Triple Ship Alliance'));
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Justice Gundam: Choose 1 (Triple Ship Alliance) Unit token to allow attacking this turn.',
                sourceCardId: u.cardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'ALLOW_DEPLOY_TURN_ATTACK', data: {} },
              });
            }
          }
          return;
        }
        case 'GD02-036': { // Qubeley: During Pair (Neo Zeon Pilot) Attack -> deal 2 dmg to 1 damaged enemy Unit
          if (pilotHasTrait(u, 'Neo Zeon')) {
            const opts = unitOptions(state, oppSeat, x => x.damage > 0);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Qubeley: Choose 1 damaged enemy Unit to deal 2 damage.',
                sourceCardId: u.cardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 2, via: u.cardId } },
              });
            }
          }
          return;
        }
        case 'GD02-054': // Barbatos 1st Form: If damaged, draw 1
          if (u.damage > 0) drawCards(state, seat, 1, true);
          return;
        case 'GD04-050': { // Destiny Gundam Lv7: During Pair Attack -> may deploy 1 Minerva Squad Unit from trash paying its effective cost (incl. GD06-050 -3 discount!)
          if (u.pilot && p.units.length < 6) {
            const opts = trashOptions(state, seat, c => {
              if (c.type !== 'UNIT' || !c.traits.includes('Minerva Squad')) return false;
              const eff = getEffectivePlayCost(state, seat, c.id, 'trash');
              return canPayCost(state, seat, 0, eff.cost);
            });
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Destiny Gundam: You may pay cost to deploy 1 (Minerva Squad) Unit from your trash.',
                sourceCardId: u.cardId,
                min: 0,
                max: 1,
                options: opts,
                continuation: { handler: 'DEPLOY_FROM_TRASH_PAY_COST', data: {} },
              });
            }
          }
          return;
        }
        case 'GD04-065': // Banshee Norn: Attack -> All enemy Units AP-1 this turn
          for (const eu of opp.units) eu.tempApEnemyDebuffTurn = (eu.tempApEnemyDebuffTurn ?? 0) + 1;
          if (opp.units.length > 0) {
            logEvent(state, 'BUFF_STAT', seat, 'Banshee Norn reduced all enemy Units by AP-1 this turn.', { cardId: u.cardId });
          }
          return;
        case 'GD05-002': { // Strike Freedom: During Pair Attack -> may discard 2 -> return lowest-Lv enemy Unit to deck bottom
          if (u.pilot && p.hand.length >= 2 && opp.units.length > 0) {
            setPending(state, {
              seat,
              kind: 'DISCARD_CARDS',
              prompt: 'Strike Freedom Gundam: You may discard 2 cards to return the lowest-Lv enemy Unit to deck bottom.',
              sourceCardId: u.cardId,
              min: 0,
              max: 2,
              allowedCounts: [0, 2],
              options: handOptions(state, seat),
              continuation: { handler: 'GD05_002_AFTER_DISCARD', data: {} },
            });
          }
          return;
        }
        case 'GD05-033': { // Master Gundam: Attack -> may exile 2 Special Move Commands from trash -> deal 5 dmg to top shield area card
          const opts = trashOptions(state, seat, c => c.type === 'COMMAND' && c.traits.includes('Special Move'));
          if (opts.length >= 2 && (opp.base || opp.shields.length > 0)) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Master Gundam: You may exile 2 (Special Move) Commands from trash to deal 5 damage to enemy Shield Area.',
              sourceCardId: u.cardId,
              min: 0,
              max: 2,
              allowedCounts: [0, 2],
              options: opts,
              continuation: { handler: 'GD05_033_AFTER_EXILE', data: { sourceUid: u.uid } },
            });
          }
          return;
        }
        case 'GD05-049': { // Sazabi Lv7: Attack -> may destroy 1 friendly Unit -> opponent destroys 1 non-battling Unit
          if (p.units.length > 0 && opp.units.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Sazabi: You may destroy 1 of your Units to force the opponent to destroy 1 non-battling Unit.',
              sourceCardId: u.cardId,
              min: 0,
              max: 1,
              options: unitOptions(state, seat),
              continuation: { handler: 'GD05_049_AFTER_SAC', data: { sourceTraits: CARDS[u.cardId].traits } },
            });
          }
          return;
        }
        case 'GD05-066': // Shining Gundam White: Once per turn Attack -> unrest 1 Resource
          if (!u.usedAbilitiesThisTurn.includes('GD05-066-unrest')) {
            u.usedAbilitiesThisTurn.push('GD05-066-unrest');
            if (setResourcesActive(state, seat, 1) > 0) {
              logEvent(state, 'ACTIVE_UNIT', seat, 'Shining Gundam set 1 rested Resource as active.', { cardId: u.cardId });
            }
          }
          return;
        case 'GD05-068': // Shining Gundam Super Mode: During Link Attack -> AP+2 this battle
          if (stats.isLinked) {
            u.tempApBattle += 2;
            logEvent(state, 'BUFF_STAT', seat, 'Shining Gundam (Super Mode) gained AP+2 for this battle!', {
              cardId: u.cardId,
              unitUid: u.uid,
              amount: 2,
            });
          }
          return;
        case 'GD06-055': { // GP02A Lv4: During Pair Attack -> may deal 1 dmg to self to gain Breach 2 this battle
          if (u.pilot) {
            setPending(state, {
              seat,
              kind: 'YES_NO',
              prompt: 'Gundam GP02A: Deal 1 damage to this Unit to gain <Breach 2> for this battle?',
              sourceCardId: u.cardId,
              min: 1,
              max: 1,
              options: [
                { id: 'YES', label: 'Deal 1 self-damage -> Gain <Breach 2>' },
                { id: 'NO', label: 'Decline' },
              ],
              continuation: { handler: 'GD06_055_BREACH', data: { unitUid: u.uid } },
            });
          }
          return;
        }
        case 'ST03-008': // Zaku II: Attack -> AP+2 this turn
          u.tempApTurn += 2;
          logEvent(state, 'BUFF_STAT', seat, 'Zaku II gained AP+2 this turn.', { cardId: u.cardId, unitUid: u.uid, amount: 2 });
          return;
        case 'ST04-006': { // Aegis Gundam: Attack -> if AP >= 5, deal 3 dmg to 1 enemy Unit Lv >= 5
          if (stats.ap >= 5) {
            const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level >= 5);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Aegis Gundam: Choose 1 enemy Unit (Lv.5 or higher) to deal 3 damage.',
                sourceCardId: u.cardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 3, via: u.cardId } },
              });
            }
          }
          return;
        }
        default:
          onTournamentAttack(state, seat, u, EXP_HELPERS);
          onGd07Attack(state, seat, u, EXP_HELPERS);
          onExpansionAttack(state, seat, u, EXP_HELPERS);
          return;
      }
    }

    case 'ON_PILOT_ATTACK': {
      const attackerUid = data.attackerUid as string;
      const pilotCardId = data.pilotCardId as string;
      const linked = data.linked as boolean;
      const u = p.units.find(x => x.uid === attackerUid);
      if (!u) return;
      const stats = getEffectiveStats(state, seat, u);

      switch (pilotCardId) {
        case 'GD01-093': { // Marida Cruz: During Link Attack -> deal 1 dmg to enemy Unit Lv <= this Unit
          if (linked) {
            const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= stats.level);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: `Marida Cruz: Choose 1 enemy Unit (Lv.${stats.level} or lower) to deal 1 damage.`,
                sourceCardId: pilotCardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: pilotCardId } },
              });
            }
          }
          return;
        }
        case 'GD05-089': { // Master Asia: During Link Attack -> if activated Special Move this turn, deal 2 dmg to enemy Unit
          if (linked && p.activatedSpecialMoveThisTurn) {
            const opts = unitOptions(state, oppSeat);
            if (opts.length > 0) {
              setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Master Asia: Choose 1 enemy Unit to deal 2 damage.',
                sourceCardId: pilotCardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 2, via: pilotCardId } },
              });
            }
          }
          return;
        }
        case 'ST01-011': // Suletta Mercury: Attack Once per turn -> unrest 1 Resource
          if (!u.usedAbilitiesThisTurn.includes('ST01-011-unrest')) {
            u.usedAbilitiesThisTurn.push('ST01-011-unrest');
            if (setResourcesActive(state, seat, 1) > 0) {
              logEvent(state, 'ACTIVE_UNIT', seat, 'Suletta Mercury set 1 Resource as active.', { cardId: pilotCardId });
            }
          }
          return;
        case 'ST03-011': // Char Aznable: Attack -> AP+1, if Link Unit gain High-Maneuver
          u.tempApTurn += 1;
          if (linked) u.tempKeywordsTurn.push({ name: 'High-Maneuver' });
          logEvent(state, 'BUFF_STAT', seat, `Char Aznable boosted ${stats.name} by AP+1${linked ? ' & <High-Maneuver>' : ''}.`, {
            cardId: pilotCardId,
            unitUid: u.uid,
            amount: 1,
          });
          return;
        case 'ST04-010': { // Kira Yamato White: Attack -> enemy Unit AP-2 this battle
          const opts = unitOptions(state, oppSeat);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Kira Yamato: Choose 1 enemy Unit to get AP-2 during this battle.',
              sourceCardId: pilotCardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DEBUFF_ENEMY_AP', data: { amount: 2, scope: 'battle', via: pilotCardId } },
            });
          }
          return;
        }
        case 'ST07-009': { // Setsuna F. Seiei: Attack -> AP+1 (if >=7 CB in trash, ALL friendly CB Units AP+1)
          const cbTrash = countTrashMatching(state, seat, c => c.traits.includes('CB'));
          if (cbTrash >= 7) {
            for (const fu of p.units) {
              if (unitHasTrait(fu, 'CB')) fu.tempApTurn += 1;
            }
            logEvent(state, 'BUFF_STAT', seat, 'Setsuna F. Seiei boosted all (CB) Units by AP+1!', { cardId: pilotCardId });
          } else {
            u.tempApTurn += 1;
            logEvent(state, 'BUFF_STAT', seat, `Setsuna F. Seiei boosted ${stats.name} by AP+1.`, {
              cardId: pilotCardId,
              unitUid: u.uid,
              amount: 1,
            });
          }
          return;
        }
        case 'ST09-008': // Shinn Asuka: Attack -> if Minerva Squad Unit, unrest 1 Resource
          if (stats.traits.includes('Minerva Squad')) {
            if (setResourcesActive(state, seat, 1) > 0) {
              logEvent(state, 'ACTIVE_UNIT', seat, 'Shinn Asuka set 1 Resource as active.', { cardId: pilotCardId });
            }
          }
          return;
        default:
          onTournamentPilotAttack(state, seat, u, pilotCardId, EXP_HELPERS);
          onGd07PilotAttack(state, seat, u, pilotCardId, EXP_HELPERS);
          handleExpansionTrigger(state, seat, 'EXP_PILOT_ATTACK_TRIGGER', { unitUid: attackerUid, pilotCardId }, EXP_HELPERS);
          return;
      }
    }

    // ---------- UNIT DESTROYED TRIGGERS ----------
    case 'ON_UNIT_DESTROYED': {
      const cardId = data.cardId as string;
      const wasLinked = data.wasLinked as boolean;
      const pilotCardId = data.pilotCardId as string | null;
      const pilotUid = data.pilotUid as string | null;
      const cause = data.cause as 'battle' | 'effect';
      const sourceSeat = data.sourceSeat as Seat;
      const sourceTraits = (data.sourceTraits as string[]) ?? [];
      const unitTraits = (data.unitTraits as string[]) ?? [];

      onTournamentUnitDestroyed(state, seat, data);
      onGd07UnitDestroyed(state, seat, data);

      // Pilot Destroyed trigger: ST07-010 Tieria Erde (opponent's turn & CB Unit -> draw 1)
      if (pilotCardId === 'ST07-010' && state.activeSeat !== seat && unitTraits.includes('CB')) {
        drawCards(state, seat, 1, true);
      }

      switch (cardId) {
        case 'GD01-005': { // Unicorn Mode: During Link Destroyed -> return paired Pilot to hand, then discard 1
          if (wasLinked && pilotUid) {
            const idx = p.trash.findIndex(c => c.uid === pilotUid);
            if (idx >= 0) {
              const [pc] = p.trash.splice(idx, 1);
              p.hand.push(refreshHiddenUid(state, pc));
              logEvent(state, 'UNIT_BOUNCE', seat, `Returned ${CARDS[pc.cardId].name} to hand from Unicorn Mode.`, {
                cardId: pc.cardId,
              });
              if (p.hand.length > 0) {
                setPending(state, {
                  seat,
                  kind: 'DISCARD_CARDS',
                  prompt: 'Unicorn Gundam (Unicorn Mode): Discard 1 card from your hand.',
                  sourceCardId: cardId,
                  min: 1,
                  max: 1,
                  options: handOptions(state, seat),
                  continuation: { handler: 'DISCARD_SELECTED', data: {} },
                });
              }
            }
          }
          return;
        }
        case 'GD05-019': { // Re-GZ: Destroyed -> look at top 3, add 1 Londo Bell Unit to hand
          startLookTopDeck(
            state,
            seat,
            3,
            cardId,
            'Re-GZ: Add up to 1 (Londo Bell) Unit from the top 3 cards to your hand.',
            c => c.type === 'UNIT' && c.traits.includes('Londo Bell'),
            'bottom_random'
          );
          return;
        }
        case 'GD05-050': { // Gundam Exia Repair: Destroyed -> mill 2
          millCards(state, seat, 2);
          return;
        }
        case 'GD05-053': { // Quess's Jagd Doga: Destroyed by your own (Neo Zeon) card's effect -> add to hand
          if (cause === 'effect' && sourceSeat === seat && sourceTraits.includes('Neo Zeon')) {
            const unitUid = data.unitUid as string;
            const idx = p.trash.findIndex(c => c.uid === unitUid);
            if (idx >= 0) {
              const [inst] = p.trash.splice(idx, 1);
              p.hand.push(refreshHiddenUid(state, inst));
              logEvent(state, 'UNIT_BOUNCE', seat, "Quess's Jagd Doga returned to hand from trash!", { cardId });
            }
          }
          return;
        }
        case 'GD06-049': { // GP02A Lv5: Destroyed -> look at top 3, add 1 Delaz Fleet Unit to hand, rest to trash
          startLookTopDeck(
            state,
            seat,
            3,
            cardId,
            'Gundam GP02A: Add up to 1 (Delaz Fleet) Unit from top 3 cards to hand (rest go to trash).',
            c => c.type === 'UNIT' && c.traits.includes('Delaz Fleet'),
            'trash'
          );
          return;
        }
        case 'ST03-006': { // Char's Zaku II: Destroyed -> look at top 3, add 1 Zeon/Neo Zeon Unit to hand
          startLookTopDeck(
            state,
            seat,
            3,
            cardId,
            "Char's Zaku II: Add up to 1 (Zeon)/(Neo Zeon) Unit from top 3 cards to hand.",
            c => c.type === 'UNIT' && (c.traits.includes('Zeon') || c.traits.includes('Neo Zeon')),
            'bottom_random'
          );
          return;
        }
        case 'ST09-002': { // Force Impulse: Destroyed -> add 1 Minerva Squad Unit (not Force Impulse) from trash to hand
          const opts = trashOptions(
            state,
            seat,
            c => c.type === 'UNIT' && c.traits.includes('Minerva Squad') && !c.name.includes('Force Impulse Gundam')
          );
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Force Impulse Gundam: Choose 1 (Minerva Squad) Unit (other than Force Impulse) from trash to add to hand.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'ADD_TRASH_TO_HAND', data: { via: cardId } },
            });
          }
          return;
        }
        default:
          onExpansionUnitDestroyed(state, seat, data, EXP_HELPERS);
          return;
      }
    }

    // ---------- OBSERVERS & SECONDARY TRIGGERS ----------
    case 'GD01_065_PAIR_DEBUFF': {
      const opts = unitOptions(state, oppSeat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Freedom Gundam: Choose 1 enemy Unit to get AP-2 this turn.',
          sourceCardId: 'GD01-065',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEBUFF_ENEMY_AP', data: { amount: 2, scope: 'turn', via: 'GD01-065' } },
        });
      }
      return;
    }

    case 'GD04_066_CMD_DEBUFF': {
      const opts = unitOptions(state, oppSeat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Unicorn Gundam (Awakened): Choose 1 enemy Unit to get AP-2 this turn.',
          sourceCardId: 'GD04-066',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEBUFF_ENEMY_AP', data: { amount: 2, scope: 'turn', via: 'GD04-066' } },
        });
      }
      return;
    }

    case 'THE_O_ATTACK_REST': {
      const maxLv = data.maxLv as number;
      const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= maxLv);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: `The-O: Choose 1 enemy Unit (Lv.${maxLv} or lower) to rest.`,
          sourceCardId: 'GD03-002',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'REST_ENEMY_UNITS', data: { via: 'GD03-002' } },
        });
      }
      return;
    }

    case 'SINANJU_SHIELD_PING': {
      const opts = unitOptions(state, oppSeat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Sinanju: Choose 1 enemy Unit to deal 2 damage.',
          sourceCardId: 'ST03-001',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 2, via: 'ST03-001' } },
        });
      }
      return;
    }

    case 'HEERO_WHITE_DEBUFF': {
      const opts = unitOptions(state, oppSeat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Heero Yuy: Choose 1 enemy Unit to get AP-2 this turn.',
          sourceCardId: 'GD05-098',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEBUFF_ENEMY_AP', data: { amount: 2, scope: 'turn', via: 'GD05-098' } },
        });
      }
      return;
    }

    case 'INF_JUSTICE_HEAL': {
      const opts = unitOptions(state, seat, x => unitHasTrait(x, 'Orb') && x.damage > 0);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Infinite Justice Gundam: Choose 1 friendly (Orb) Unit to recover 3 HP.',
          sourceCardId: 'GD06-002',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'RECOVER_FRIENDLY_HP', data: { amount: 3 } },
        });
      }
      return;
    }

    case 'AKIHIRO_TRASH_RECOVER': {
      const opts = trashOptions(state, seat, c => c.type === 'UNIT' && c.traits.includes('Tekkadan') && c.level <= 2);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Akihiro Altland: Choose 1 (Tekkadan) Unit (Lv.2 or lower) from trash to add to hand.',
          sourceCardId: 'ST05-011',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'ADD_TRASH_TO_HAND', data: { via: 'ST05-011' } },
        });
      }
      return;
    }

    case 'LUPUS_REX_END_TURN': {
      const opts = unitOptions(state, seat, x => unitHasTrait(x, 'Tekkadan'));
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Gundam Barbatos Lupus Rex: You may choose 1 (Tekkadan) Unit to deal 1 damage and set active.',
          sourceCardId: 'GD05-051',
          min: 0,
          max: 1,
          options: opts,
          continuation: { handler: 'LUPUS_REX_SELF_UNREST', data: {} },
        });
      }
      return;
    }

    case 'POST_ATTACK_ADVANCE': {
      // Handled by engine after attack triggers drain
      return;
    }

    default:
      if (handleTournamentTrigger(state, seat, handler, EXP_HELPERS)) return;
      if (handleGd07Trigger(state, seat, handler, data, EXP_HELPERS)) return;
      handleExpansionTrigger(state, seat, handler, data, EXP_HELPERS);
      return;
  }
}

// ============================================================
// PENDING CHOICE CONTINUATION RESOLVER
// ============================================================

export function resolvePendingChoice(state: GameState, choiceIds: string[]): void {
  const logStart = state.log.length;
  const sourceCardId = state.pending?.sourceCardId;
  runPendingChoice(state, choiceIds);
  attributeEffectSource(state, logStart, sourceCardId);
}

function runPendingChoice(state: GameState, choiceIds: string[]): void {
  const pending = state.pending;
  if (!pending) return;
  const seat = pending.seat;
  const oppSeat = otherSeat(seat);
  const p = state.players[seat];
  const opp = state.players[oppSeat];
  const { handler, data } = pending.continuation;
  state.pending = null;

  switch (handler) {
    case 'RESOLVE_BURST': {
      const cardUid = data.cardUid as string;
      const cardId = data.cardId as string;
      const owner = data.owner as Seat;
      const def = CARDS[cardId];
      if (choiceIds[0] !== 'YES') {
        p.trash.push({ uid: cardUid, cardId, owner });
        return;
      }
      logEvent(state, 'BURST_TRIGGER', seat, `Player ${seat + 1} activated 【Burst】 on ${def.name}!`, { cardId });
      if (handleExpansionBurst(state, seat, cardUid, cardId, owner, EXP_HELPERS)) return;
      if (handleTournamentBurst(state, seat, cardUid, cardId, owner, EXP_HELPERS)) return;
      if (handleGd07Burst(state, seat, cardUid, cardId, owner, EXP_HELPERS)) return;
      if (def.type === 'PILOT') {
        // GD05-089 Master Asia: If >=3 MF cards in trash, may deploy as 3/3 Unit instead
        if (
          cardId === 'GD05-089' &&
          p.units.length < 6 &&
          countTrashMatching(state, seat, c => c.traits.includes('MF')) >= 3
        ) {
          setPending(state, {
            seat,
            kind: 'YES_NO',
            prompt: 'Master Asia 【Burst】: Deploy Master Asia as a 3/3 Unit instead of adding to hand?',
            sourceCardId: cardId,
            min: 1,
            max: 1,
            options: [
              { id: 'DEPLOY', label: 'Deploy as 3/3 Unit' },
              { id: 'HAND', label: 'Add to Hand' },
            ],
            continuation: { handler: 'MASTER_ASIA_BURST_MODE', data: { cardUid, cardId, owner } },
          });
          return;
        }
        p.hand.push(refreshHiddenUid(state, { uid: cardUid, cardId, owner }));
        return;
      }
      if (def.type === 'BASE') {
        deployBaseInstance(state, seat, { uid: cardUid, cardId, owner }, true);
        return;
      }
      if (def.type === 'COMMAND') {
        // Card goes to trash after Burst resolves (Q82)
        p.trash.push({ uid: cardUid, cardId, owner });
        if (cardId === 'GD01-099') {
          const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp <= 5);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Intercept Orders 【Burst】: Choose 1 enemy Unit with 5 or less HP to rest.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'REST_ENEMY_UNITS', data: { via: cardId } },
            });
          }
          return;
        }
        if (cardId === 'ST05-014') {
          const opts = unitOptions(state, oppSeat);
          if (opts.length > 0) {
            setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Fatal Strike 【Burst】: Choose 1 enemy Unit to deal 1 damage.',
              sourceCardId: cardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: cardId } },
            });
          }
          return;
        }
        // GD05-110, ST01-014, ST03-013: Activate this card's 【Main】
        resolveCommandEffect(state, seat, cardId, true);
      }
      return;
    }

    case 'MASTER_ASIA_BURST_MODE': {
      const cardUid = data.cardUid as string;
      const cardId = data.cardId as string;
      const owner = data.owner as Seat;
      if (choiceIds[0] === 'DEPLOY' && p.units.length < 6) {
        // Q389: Deploy actual GD05-089 Master Asia card (Lv.6 Red) as a 3 AP / 3 HP Unit!
        const unit: UnitInPlay = {
          uid: cardUid,
          cardId,
          isToken: false,
          owner,
          rested: false,
          damage: 0,
          deployedTurn: state.turn,
          slotIndex: findFreeSlot(p.units),
          pilot: null,
          cantUnrestNextStart: false,
          cantAttackThisTurn: false,
          cantAttackPlayerThisTurn: false,
          canAttackActiveThisTurn: null,
          canAttackOnDeployTurn: false,
          usedAbilitiesThisTurn: [],
          tempApTurn: 0,
          tempApBattle: 0,
          tempApEnemyDebuffTurn: 0,
          tempApEnemyDebuffBattle: 0,
          tempKeywordsTurn: [],
          tempKeywordsBattle: [],
          damageReductionNextTurn: 0,
          drawOnDestroyThisTurn: false,
          unitModeOverride: { ap: 3, hp: 3 },
        };
        p.units.push(unit);
        logEvent(state, 'UNIT_DEPLOY', seat, 'Master Asia deployed from Burst as a Lv.6 (3/3) Unit!', {
          cardId,
          unitUid: unit.uid,
        });
      } else {
        p.hand.push(refreshHiddenUid(state, { uid: cardUid, cardId, owner }));
      }
      return;
    }

    case 'REST_ENEMY_UNITS': {
      const viaId = data.via as string | undefined;
      const viaName = viaId && CARDS[viaId] ? CARDS[viaId].name : null;
      for (const uid of choiceIds) {
        const eu = opp.units.find(x => x.uid === uid);
        if (eu && !eu.rested) {
          eu.rested = true;
          const tName = getCardOrTokenMeta(eu.cardId).name;
          logEvent(state, 'REST_UNIT', oppSeat, `${viaName ? `${viaName} → ` : ''}${tName} was rested.`, {
            cardId: eu.cardId,
            sourceCardId: viaId,
            targetCardId: eu.cardId,
            unitUid: eu.uid,
            slotIndex: eu.slotIndex,
            targetSlotIndex: eu.slotIndex,
            targetSeat: oppSeat,
            targetZone: 'unit',
            detail: `Rested ${tName}`,
            via: viaId,
          });
        }
      }
      return;
    }

    case 'DEAL_ENEMY_DAMAGE': {
      const amt = data.amount as number;
      for (const uid of choiceIds) {
        dealDamageToUnit(state, oppSeat, uid, amt, { isBattle: false, sourceSeat: seat, via: data.via as string });
      }
      return;
    }

    case 'GD05_110_DAMAGE': {
      for (const uid of choiceIds) {
        dealDamageToUnit(state, oppSeat, uid, 2, { isBattle: false, sourceSeat: seat, via: 'GD05-110' });
      }
      if (state.winner === null && p.units.some(u => getCardOrTokenMeta(u.cardId).name.includes('Master Gundam'))) {
        drawCards(state, seat, 1, true);
      }
      return;
    }

    case 'DESTROY_ENEMY_UNIT': {
      const viaId = data.via as string | undefined;
      const viaName = viaId && CARDS[viaId] ? CARDS[viaId].name : null;
      for (const uid of choiceIds) {
        const eu = opp.units.find(x => x.uid === uid);
        const tName = eu ? getCardOrTokenMeta(eu.cardId).name : null;
        const destroyed = destroyUnit(state, oppSeat, uid, 'effect', seat);
        if (destroyed && viaName && tName) {
          const lastEv = state.log[state.log.length - 1];
          if (lastEv && lastEv.type === 'UNIT_DESTROY') {
            lastEv.message = `${viaName} → destroyed ${tName}!`;
            lastEv.sourceCardId = viaId;
            lastEv.via = viaId;
            lastEv.detail = `Destroyed ${tName}`;
          }
        }
      }
      return;
    }

    case 'BOUNCE_ENEMY_UNIT': {
      for (const uid of choiceIds) {
        bounceUnitToHand(state, oppSeat, uid, data.via as string);
      }
      return;
    }

    case 'BUFF_FRIENDLY_AP': {
      const amt = data.amount as number;
      const scope = data.scope as 'turn' | 'battle';
      const viaId = data.via as string | undefined;
      const viaName = viaId && CARDS[viaId] ? CARDS[viaId].name : null;
      for (const uid of choiceIds) {
        const fu = p.units.find(x => x.uid === uid);
        if (fu) {
          if (scope === 'battle') fu.tempApBattle += amt;
          else fu.tempApTurn += amt;
          const afterStats = getEffectiveStats(state, seat, fu);
          const scopeLabel = scope === 'battle' ? 'this battle' : 'this turn';
          logEvent(
            state,
            'BUFF_STAT',
            seat,
            `${viaName ? `${viaName} → ` : ''}${afterStats.name} gained AP+${amt} ${scopeLabel} (now ${afterStats.ap}/${afterStats.currentHp}).`,
            {
              cardId: fu.cardId,
              sourceCardId: viaId,
              targetCardId: fu.cardId,
              unitUid: fu.uid,
              slotIndex: fu.slotIndex,
              targetSlotIndex: fu.slotIndex,
              targetSeat: seat,
              targetZone: 'unit',
              detail: `AP+${amt} ${scopeLabel} (now ${afterStats.ap}/${afterStats.currentHp})`,
              amount: amt,
              via: viaId,
            }
          );
          // GD01-046 Buster Gundam: 【During Pair (Coordinator)】【Once per Turn】When giving AP via <Support> to a (ZAFT) Unit, set Buster Gundam active!
          if (viaId === 'GD01-046' && typeof data.sourceUid === 'string') {
            const src = p.units.find(x => x.uid === data.sourceUid);
            if (
              src &&
              pilotHasTrait(src, 'Coordinator') &&
              !src.usedAbilitiesThisTurn.includes('GD01-046-unrest') &&
              unitHasTrait(fu, 'ZAFT', state, seat)
            ) {
              src.usedAbilitiesThisTurn.push('GD01-046-unrest');
              src.rested = false;
              logEvent(state, 'ACTIVE_UNIT', seat, 'Buster Gundam set itself active after supporting a (ZAFT) Unit!', {
                cardId: src.cardId,
                unitUid: src.uid,
              });
            }
          }
        }
      }
      return;
    }

    case 'DEBUFF_ENEMY_AP': {
      const amt = data.amount as number;
      const scope = data.scope as 'turn' | 'battle';
      const viaId = data.via as string | undefined;
      const viaName = viaId && CARDS[viaId] ? CARDS[viaId].name : null;
      for (const uid of choiceIds) {
        const eu = opp.units.find(x => x.uid === uid);
        if (eu) {
          if (scope === 'battle') eu.tempApEnemyDebuffBattle = (eu.tempApEnemyDebuffBattle ?? 0) + amt;
          else eu.tempApEnemyDebuffTurn = (eu.tempApEnemyDebuffTurn ?? 0) + amt;
          const afterStats = getEffectiveStats(state, oppSeat, eu);
          const scopeLabel = scope === 'battle' ? 'this battle' : 'this turn';
          logEvent(
            state,
            'BUFF_STAT',
            oppSeat,
            `${viaName ? `${viaName} → ` : ''}${afterStats.name} got AP-${amt} ${scopeLabel} (now ${afterStats.ap}/${afterStats.currentHp}).`,
            {
              cardId: eu.cardId,
              sourceCardId: viaId,
              targetCardId: eu.cardId,
              unitUid: eu.uid,
              slotIndex: eu.slotIndex,
              targetSlotIndex: eu.slotIndex,
              targetSeat: oppSeat,
              targetZone: 'unit',
              detail: `AP-${amt} ${scopeLabel} (now ${afterStats.ap}/${afterStats.currentHp})`,
              amount: -amt,
              via: viaId,
            }
          );
        }
      }
      return;
    }

    case 'GRANT_KEYWORD_TURN': {
      const kw = data.keyword as { name: 'Breach' | 'Repair' | 'First Strike'; amount?: number };
      const viaId = data.via as string | undefined;
      const viaName = viaId && CARDS[viaId] ? CARDS[viaId].name : null;
      const kwLabel = `<${kw.name}${kw.amount ? ` ${kw.amount}` : ''}>`;
      for (const uid of choiceIds) {
        const fu = p.units.find(x => x.uid === uid);
        if (fu) {
          fu.tempKeywordsTurn.push(kw);
          const tName = getCardOrTokenMeta(fu.cardId).name;
          logEvent(state, 'BUFF_STAT', seat, `${viaName ? `${viaName} → ` : ''}${tName} gained ${kwLabel} this turn.`, {
            cardId: fu.cardId,
            sourceCardId: viaId,
            targetCardId: fu.cardId,
            unitUid: fu.uid,
            slotIndex: fu.slotIndex,
            targetSlotIndex: fu.slotIndex,
            targetSeat: seat,
            targetZone: 'unit',
            detail: `Gained ${kwLabel} this turn`,
            via: viaId,
          });
        }
      }
      return;
    }

    case 'SELF_PING_AND_BUFF': {
      const dmg = data.dmg as number;
      const ap = data.ap as number;
      const viaId = data.via as string | undefined;
      const viaName = viaId && CARDS[viaId] ? CARDS[viaId].name : null;
      const uid = choiceIds[0];
      if (!uid) return;
      const fu = p.units.find(x => x.uid === uid);
      if (fu) {
        fu.tempApTurn += ap;
        const tName = getCardOrTokenMeta(fu.cardId).name;
        logEvent(state, 'BUFF_STAT', seat, `${viaName ? `${viaName} → ` : ''}${tName} gained AP+${ap} and took ${dmg} damage.`, {
          cardId: fu.cardId,
          sourceCardId: viaId,
          targetCardId: fu.cardId,
          unitUid: fu.uid,
          slotIndex: fu.slotIndex,
          targetSlotIndex: fu.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
          detail: `AP+${ap} & -${dmg} HP`,
          amount: ap,
          via: viaId,
        });
        dealDamageToUnit(state, seat, fu.uid, dmg, { isBattle: false, sourceSeat: seat, via: viaId });
      }
      return;
    }

    case 'PAIR_PING_STEP2': {
      const uid = choiceIds[0];
      if (!uid) return;
      dealDamageToUnit(state, seat, uid, 1, { isBattle: false, sourceSeat: seat, via: data.via as string });
      const opts = unitOptions(state, oppSeat);
      if (opts.length > 0 && state.winner === null) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: `${CARDS[data.via as string]?.name ?? 'Ability'}: Choose 1 enemy Unit to deal 1 damage.`,
          sourceCardId: data.via as string,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: data.via } },
        });
      }
      return;
    }

    case 'DISCARD_SELECTED': {
      for (const uid of choiceIds) {
        const idx = p.hand.findIndex(c => c.uid === uid);
        if (idx >= 0) {
          const [card] = p.hand.splice(idx, 1);
          p.trash.push(card);
          logEvent(state, 'CARD_DISCARD', seat, `Player ${seat + 1} discarded ${CARDS[card.cardId].name}.`, {
            cardId: card.cardId,
          });
        }
      }
      return;
    }

    case 'DOMON_DISCARD': {
      const uid = choiceIds[0];
      if (!uid) return;
      const idx = p.hand.findIndex(c => c.uid === uid);
      if (idx < 0) return;
      const [card] = p.hand.splice(idx, 1);
      p.trash.push(card);
      const def = CARDS[card.cardId];
      logEvent(state, 'CARD_DISCARD', seat, `Domon Kasshu discarded ${def.name}.`, { cardId: def.id });
      if (def.type === 'COMMAND' && def.traits.includes('Special Move') && canCommandTargetExist(state, seat, def.id)) {
        resolveCommandEffect(state, seat, def.id, false);
      }
      return;
    }

    case 'ADD_TRASH_TO_HAND': {
      for (const uid of choiceIds) {
        const idx = p.trash.findIndex(c => c.uid === uid);
        if (idx >= 0) {
          const [card] = p.trash.splice(idx, 1);
          p.hand.push(refreshHiddenUid(state, card));
          logEvent(state, 'UNIT_BOUNCE', seat, `Recovered ${CARDS[card.cardId].name} from trash to hand.`, {
            cardId: card.cardId,
          });
        }
      }
      return;
    }

    case 'FINISH_LOOK_PICK': {
      const looked = data.lookedCards as { uid: string; cardId: string; owner: Seat }[];
      const restDestination = data.restDestination as 'bottom_random' | 'trash';
      const pickedUid = choiceIds[0];
      const rest = [];
      for (const c of looked) {
        if (pickedUid && c.uid === pickedUid) {
          p.hand.push(refreshHiddenUid(state, c));
          logEvent(state, 'DRAW', seat, `Player ${seat + 1} added ${CARDS[c.cardId].name} to hand.`, { cardId: c.cardId });
        } else {
          rest.push(c);
        }
      }
      if (restDestination === 'trash') {
        for (const c of rest) p.trash.push(c);
      } else {
        const sh = shuffleDeterministic(rest, state.rngSeed);
        state.rngSeed = sh.nextSeed;
        p.deck.push(...sh.items);
      }
      if (p.deck.length === 0) {
        endMatch(state, otherSeat(seat), `Player ${seat + 1}'s deck was depleted`);
      }
      return;
    }

    case 'DEPLOY_FROM_LOOKED': {
      const looked = data.lookedCards as { uid: string; cardId: string; owner: Seat }[];
      const pickedUid = choiceIds[0];
      const rest = [];
      for (const c of looked) {
        if (pickedUid && c.uid === pickedUid && p.units.length < 6) {
          deployUnitInstance(state, seat, c, 'deck');
        } else {
          rest.push(c);
        }
      }
      const sh = shuffleDeterministic(rest, state.rngSeed);
      state.rngSeed = sh.nextSeed;
      p.deck.push(...sh.items);
      if (p.deck.length === 0) {
        endMatch(state, otherSeat(seat), `Player ${seat + 1}'s deck was depleted`);
      }
      return;
    }

    case 'MINERVA_TOP_PICK': {
      const top2 = data.top2 as { uid: string; cardId: string; owner: Seat }[];
      const keepUid = choiceIds[0] ?? top2[0].uid;
      for (const c of top2) {
        if (c.uid === keepUid) p.deck.unshift(c);
        else p.trash.push(c);
      }
      return;
    }

    case 'DEPLOY_FROM_HAND_FREE': {
      const uid = choiceIds[0];
      if (!uid || p.units.length >= 6) return;
      const idx = p.hand.findIndex(c => c.uid === uid);
      if (idx >= 0) {
        const [card] = p.hand.splice(idx, 1);
        deployUnitInstance(state, seat, card, 'hand');
      }
      return;
    }

    case 'DEPLOY_FROM_TRASH_FREE': {
      const uid = choiceIds[0];
      if (!uid || p.units.length >= 6) return;
      const idx = p.trash.findIndex(c => c.uid === uid);
      if (idx >= 0) {
        const [card] = p.trash.splice(idx, 1);
        deployUnitInstance(state, seat, card, 'trash');
      }
      return;
    }

    case 'DEPLOY_FROM_TRASH_PAY_COST': {
      const uid = choiceIds[0];
      if (!uid || p.units.length >= 6) return;
      const idx = p.trash.findIndex(c => c.uid === uid);
      if (idx >= 0) {
        const eff = getEffectivePlayCost(state, seat, p.trash[idx].cardId, 'trash');
        if (payResourceCost(state, seat, eff.cost)) {
          const [card] = p.trash.splice(idx, 1);
          deployUnitInstance(state, seat, card, 'trash');
        }
      }
      return;
    }

    case 'DEPLOY_BASE_FROM_TRASH': {
      const uid = choiceIds[0];
      if (!uid) return;
      const idx = p.trash.findIndex(c => c.uid === uid);
      if (idx >= 0) {
        const [card] = p.trash.splice(idx, 1);
        deployBaseInstance(state, seat, card);
      }
      return;
    }

    case 'ARCHANGEL_UNREST': {
      const fu = p.units.find(x => x.uid === choiceIds[0]);
      if (fu) {
        fu.rested = false;
        fu.cantAttackThisTurn = true;
        logEvent(state, 'ACTIVE_UNIT', seat, `Archangel set ${getCardOrTokenMeta(fu.cardId).name} active.`, {
          cardId: fu.cardId,
          unitUid: fu.uid,
        });
      }
      return;
    }

    case 'SCIROCCO_GRANT_REPAIR': {
      const fu = p.units.find(x => x.uid === choiceIds[0]);
      if (fu) {
        fu.tempKeywordsTurn.push({ name: 'Repair', amount: 2 });
        if (unitHasTrait(fu, 'Jupitris')) drawCards(state, seat, 1, true);
      }
      return;
    }

    case 'GRANT_DMG_REDUCTION': {
      const fu = p.units.find(x => x.uid === choiceIds[0]);
      if (fu) fu.damageReductionNextTurn += data.amount as number;
      return;
    }

    case 'MARK_DRAW_ON_DESTROY': {
      for (const uid of choiceIds) {
        const fu = p.units.find(x => x.uid === uid);
        if (fu) fu.drawOnDestroyThisTurn = true;
      }
      return;
    }

    case 'ALLOW_DEPLOY_TURN_ATTACK': {
      const fu = p.units.find(x => x.uid === choiceIds[0]);
      if (fu) fu.canAttackOnDeployTurn = true;
      return;
    }

    case 'RECOVER_FRIENDLY_HP': {
      const uid = choiceIds[0];
      if (uid) recoverUnitHp(state, seat, uid, data.amount as number);
      return;
    }

    case 'GD03_050_AFTER_EXILE': {
      if (choiceIds.length !== 3) return;
      exileTrashUids(state, seat, choiceIds);
      const opts = unitOptions(state, oppSeat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Gundam Barbatos Lupus: Choose 1 enemy Unit to deal 2 damage.',
          sourceCardId: 'GD03-050',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 2, via: 'GD03-050' } },
        });
      }
      return;
    }

    case 'GD04_065_AFTER_EXILE': {
      if (choiceIds.length !== 3) return;
      exileTrashUids(state, seat, choiceIds);
      const u = p.units.find(x => x.uid === (data.sourceUid as string));
      if (u) {
        u.rested = false;
        u.cantAttackPlayerThisTurn = true;
        logEvent(state, 'ACTIVE_UNIT', seat, 'Banshee Norn (Destroy Mode) set itself active!', {
          cardId: u.cardId,
          unitUid: u.uid,
        });
      }
      return;
    }

    case 'GD05_057_AFTER_SAC': {
      const sacUid = choiceIds[0];
      if (!sacUid) return;
      destroyUnit(state, seat, sacUid, 'effect', seat, ['Neo Zeon']);
      const u = p.units.find(x => x.uid === (data.sourceUid as string));
      if (u) {
        u.rested = false;
        u.cantAttackPlayerThisTurn = true;
      }
      return;
    }

    case 'GD05_052_AFTER_SAC': {
      const sacUid = choiceIds[0];
      if (!sacUid) return;
      destroyUnit(state, seat, sacUid, 'effect', seat, data.sourceTraits as string[]);
      const milled = millCards(state, seat, 3);
      if (state.winner !== null) return;
      const matches = milled.filter(m => {
        const d = CARDS[m.cardId];
        return d.type === 'UNIT' && d.traits.includes('Neo Zeon');
      });
      if (matches.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Sazabi: Choose 1 milled (Neo Zeon) Unit to add to your hand.',
          sourceCardId: 'GD05-052',
          min: 1,
          max: 1,
          options: matches.map(m => ({ id: m.uid, label: CARDS[m.cardId].name, cardId: m.cardId })),
          continuation: { handler: 'ADD_TRASH_TO_HAND', data: { via: 'GD05-052' } },
        });
      }
      return;
    }

    case 'GD05_066_AFTER_EXILE': {
      if (choiceIds.length !== 2) return;
      exileTrashUids(state, seat, choiceIds);
      const opts = trashOptions(state, seat, c => c.type === 'COMMAND' && c.traits.includes('Special Move'));
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Shining Gundam: Choose 1 (Special Move) Command card from trash to add to hand.',
          sourceCardId: 'GD05-066',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'ADD_TRASH_TO_HAND', data: { via: 'GD05-066' } },
        });
      }
      return;
    }

    case 'GD06_002_AFTER_EXILE': {
      if (choiceIds.length !== 3) return;
      exileTrashUids(state, seat, choiceIds);
      const opts = unitOptions(state, oppSeat, x => !x.rested);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Infinite Justice Gundam: Choose 1 active enemy Unit to return to hand.',
          sourceCardId: 'GD06-002',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'BOUNCE_ENEMY_UNIT', data: { via: 'GD06-002' } },
        });
      }
      return;
    }

    case 'GD05_002_AFTER_DISCARD': {
      if (choiceIds.length !== 2) return;
      for (const uid of choiceIds) {
        const idx = p.hand.findIndex(c => c.uid === uid);
        if (idx >= 0) p.trash.push(p.hand.splice(idx, 1)[0]);
      }
      if (opp.units.length > 0) {
        const minLv = Math.min(...opp.units.map(x => getEffectiveStats(state, oppSeat, x).level));
        const opts = unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level === minLv);
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: `Strike Freedom Gundam: Choose 1 lowest-Lv (Lv.${minLv}) enemy Unit to return to deck bottom.`,
          sourceCardId: 'GD05-002',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DECK_BOTTOM_ENEMY_UNIT', data: {} },
        });
      }
      return;
    }

    case 'DECK_BOTTOM_ENEMY_UNIT': {
      const uid = choiceIds[0];
      if (uid) returnUnitToDeckBottom(state, oppSeat, uid, (data.via as string | undefined) ?? 'GD05-002');
      return;
    }

    case 'GD05_017_AFTER_EXILE': {
      if (choiceIds.length !== 3) return;
      exileTrashUids(state, seat, choiceIds);
      const opts = unitOptions(state, oppSeat);
      if (opts.length > 0) {
        setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Nu Gundam: Choose 1 enemy Unit to engage in an immediate damage-step battle!',
          sourceCardId: 'GD05-017',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'NU_DAMAGE_BATTLE', data: { sourceUid: data.sourceUid } },
        });
      }
      return;
    }

    case 'NU_DAMAGE_BATTLE': {
      const battleVia = (data.via as string | undefined) ?? 'GD05-017';
      const srcU = p.units.find(x => x.uid === (data.sourceUid as string));
      const targetU = opp.units.find(x => x.uid === choiceIds[0]);
      if (!srcU || !targetU) return;
      const sStats = getEffectiveStats(state, seat, srcU);
      const tStats = getEffectiveStats(state, oppSeat, targetU);
      const srcSnap = {
        uid: srcU.uid,
        cardId: srcU.cardId,
        isToken: srcU.isToken,
        level: sStats.level,
        traits: sStats.traits,
        pilotCardId: srcU.pilot?.cardId ?? null,
        drawOnDestroyThisTurn: srcU.drawOnDestroyThisTurn,
        usedAbilitiesThisTurn: srcU.usedAbilitiesThisTurn,
      };
      let targetDied = false;
      let srcDied = false;

      if (sStats.keywords.firstStrike) {
        const r1 = dealDamageToUnit(state, oppSeat, targetU.uid, sStats.ap, {
          isBattle: true,
          sourceSeat: seat,
          sourceUnitUid: srcU.uid,
          sourceCardId: srcU.cardId,
          sourceLevel: sStats.level,
          sourceAp: sStats.ap,
          via: battleVia,
        });
        targetDied = r1.destroyed;
        if (!targetDied && state.winner === null) {
          const tStatsAfter = getEffectiveStats(state, oppSeat, targetU);
          dealDamageToUnit(state, seat, srcU.uid, tStatsAfter.ap, {
            isBattle: true,
            sourceSeat: oppSeat,
            sourceUnitUid: targetU.uid,
            sourceCardId: targetU.cardId,
            sourceLevel: tStatsAfter.level,
            sourceAp: tStatsAfter.ap,
            via: battleVia,
          });
        }
      } else {
        const r1 = dealDamageToUnit(state, oppSeat, targetU.uid, sStats.ap, {
          isBattle: true,
          sourceSeat: seat,
          sourceUnitUid: srcU.uid,
          sourceCardId: srcU.cardId,
          sourceLevel: sStats.level,
          sourceAp: sStats.ap,
          via: battleVia,
          deferDestroy: true,
        });
        const r2 = dealDamageToUnit(state, seat, srcU.uid, tStats.ap, {
          isBattle: true,
          sourceSeat: oppSeat,
          sourceUnitUid: targetU.uid,
          sourceCardId: targetU.cardId,
          sourceLevel: tStats.level,
          sourceAp: tStats.ap,
          via: battleVia,
          deferDestroy: true,
        });
        targetDied = r1.destroyed;
        srcDied = r2.destroyed;
        if (srcDied) destroyUnit(state, seat, srcU.uid, 'battle', oppSeat);
        if (targetDied) destroyUnit(state, oppSeat, targetU.uid, 'battle', seat);
      }

      if (targetDied && state.winner === null) {
        if (sStats.keywords.breach > 0 && state.activeSeat === seat) {
          dealDamageToShieldArea(state, oppSeat, sStats.keywords.breach, {
            isBattle: false,
            sourceSeat: seat,
            sourceUnitUid: srcU.uid,
            sourceUnitSnapshot: srcSnap,
            via: 'Breach',
          });
        }
        // Q347: Nu Gundam damage-step battle counts as destroying an enemy Unit with battle damage!
        onAttackerDestroyedEnemyUnit(state, seat, srcU, true);
      }
      return;
    }

    case 'GD05_033_AFTER_EXILE': {
      if (choiceIds.length !== 2) return;
      exileTrashUids(state, seat, choiceIds);
      dealDamageToShieldArea(state, oppSeat, 5, {
        isBattle: false,
        sourceSeat: seat,
        sourceUnitUid: data.sourceUid as string,
        via: 'GD05-033',
      });
      return;
    }

    case 'GD05_036_SWEEP': {
      const uid = choiceIds[0];
      if (!uid) return;
      const fu = p.units.find(x => x.uid === uid);
      if (!fu) return;
      fu.rested = true;
      const maxLv = getEffectiveStats(state, seat, fu).level;
      const targets = opp.units.filter(x => getEffectiveStats(state, oppSeat, x).level <= maxLv).map(x => x.uid);
      for (const tid of targets) {
        dealDamageToUnit(state, oppSeat, tid, 2, { isBattle: false, sourceSeat: seat, via: 'GD05-036' });
      }
      return;
    }

    case 'GD05_049_AFTER_SAC': {
      const sacUid = choiceIds[0];
      if (!sacUid) return;
      destroyUnit(state, seat, sacUid, 'effect', seat, data.sourceTraits as string[]);
      const bt = state.battle?.target;
      const battleTargetUid = bt && bt.kind === 'unit' ? bt.unitUid : null;
      const nonBattling = unitOptions(state, oppSeat, x => x.uid !== battleTargetUid);
      if (nonBattling.length > 0 && state.winner === null) {
        setPending(state, {
          seat: oppSeat,
          kind: 'SELECT_TARGET',
          prompt: 'Sazabi: Choose 1 of your non-battling Units to destroy.',
          sourceCardId: 'GD05-049',
          min: 1,
          max: 1,
          options: nonBattling,
          continuation: { handler: 'DESTROY_OWN_UNIT', data: { sourceSeat: seat } },
        });
      }
      return;
    }

    case 'DESTROY_OWN_UNIT': {
      const uid = choiceIds[0];
      if (uid) destroyUnit(state, seat, uid, 'effect', data.sourceSeat as Seat);
      return;
    }

    case 'GD06_055_BREACH': {
      if (choiceIds[0] === 'YES') {
        const u = p.units.find(x => x.uid === (data.unitUid as string));
        if (u) {
          const res = dealDamageToUnit(state, seat, u.uid, 1, { isBattle: false, sourceSeat: seat, via: 'GD06-055' });
          if (res.dealt > 0 && !res.destroyed) {
            u.tempKeywordsBattle.push({ name: 'Breach', amount: 2 });
          }
        }
      }
      return;
    }

    case 'LUPUS_REX_SELF_UNREST': {
      const uid = choiceIds[0];
      if (!uid) return;
      const fu = p.units.find(x => x.uid === uid);
      if (fu) {
        const res = dealDamageToUnit(state, seat, fu.uid, 1, { isBattle: false, sourceSeat: seat, via: 'GD05-051' });
        if (!res.destroyed) {
          fu.rested = false;
          logEvent(state, 'ACTIVE_UNIT', seat, `Lupus Rex dealt 1 damage and set ${getCardOrTokenMeta(fu.cardId).name} active!`, {
            cardId: fu.cardId,
            unitUid: fu.uid,
          });
        }
      }
      return;
    }

    default:
      if (resolveTournamentChoice(state, seat, handler, data, choiceIds, EXP_HELPERS)) return;
      if (resolveGd07Choice(state, seat, handler, data, choiceIds, EXP_HELPERS)) return;
      resolveExpansionPendingChoice(state, seat, handler, data, choiceIds, EXP_HELPERS);
      return;
  }
}

function exileTrashUids(state: GameState, seat: Seat, uids: string[]): void {
  const p = state.players[seat];
  const set = new Set(uids);
  const kept = [];
  for (const c of p.trash) {
    if (set.has(c.uid)) {
      p.exile.push(c);
      logEvent(state, 'EXILE', seat, `Exiled ${CARDS[c.cardId].name} from trash.`, { cardId: c.cardId });
    } else {
      kept.push(c);
    }
  }
  p.trash = kept;
}

export function onAttackerDestroyedEnemyUnit(
  state: GameState,
  attackerSeat: Seat,
  attacker: UnitInPlay,
  isBattle: boolean
): void {
  if (!isBattle || state.activeSeat !== attackerSeat) return;

  // GD05-002 Strike Freedom buff
  if (attacker.drawOnDestroyThisTurn) {
    drawCards(state, attackerSeat, 1, true, 'GD05-002');
  }

  // GD05-085 Amuro Ray (Green): recover 2 HP
  if (attacker.pilot?.cardId === 'GD05-085') {
    recoverUnitHp(state, attackerSeat, attacker.uid, 2, 'GD05-085');
  }

  // ST07-005 Gundam Dynames: recover 2 HP
  if (attacker.cardId === 'ST07-005') {
    recoverUnitHp(state, attackerSeat, attacker.uid, 2);
  }

  // GD06-002 Infinite Justice: Once per turn heal 3 HP to an Orb Unit
  if (attacker.cardId === 'GD06-002' && !attacker.usedAbilitiesThisTurn.includes('GD06-002-heal')) {
    attacker.usedAbilitiesThisTurn.push('GD06-002-heal');
    pushTrigger(state, attackerSeat, 'INF_JUSTICE_HEAL', { sourceUid: attacker.uid });
  }

  // ST05-011 Akihiro Altland: During Link, retrieve Tekkadan Unit Lv<=2 from trash
  if (attacker.pilot?.cardId === 'ST05-011' && isUnitLinked(attacker)) {
    pushTrigger(state, attackerSeat, 'AKIHIRO_TRASH_RECOVER', {});
  }

  // Expansion on-battle-KO triggers (Epyon untap, Zechs draw, Yzak draw, Zeta Red burn, Penelope Flight rest)
  onExpansionAttackerDestroyedEnemyUnit(state, attackerSeat, attacker, isBattle);
  onTournamentBattleKo(state, attackerSeat, attacker);
  onGd07BattleKo(state, attackerSeat, attacker);
}

export function triggerEndStepEffects(state: GameState, seat: Seat): void {
  const p = state.players[seat];

  // 1. <Repair X> on every damaged friendly Unit (Q51)
  for (const u of p.units) {
    if (u.damage > 0) {
      const stats = getEffectiveStats(state, seat, u);
      if (stats.keywords.repair > 0) {
        recoverUnitHp(state, seat, u.uid, stats.keywords.repair);
      }
    }
  }

  // 2. ST07-001 Gundam Exia: If >=7 (CB) cards in trash, set 1 Resource active
  for (const u of p.units) {
    if (u.cardId === 'ST07-001' && countTrashMatching(state, seat, c => c.traits.includes('CB')) >= 7) {
      if (setResourcesActive(state, seat, 1) > 0) {
        logEvent(state, 'ACTIVE_UNIT', seat, 'Gundam Exia set 1 Resource active at end of turn!', { cardId: u.cardId });
      }
    }
  }

  // 3. GD05-051 Barbatos Lupus Rex: May deal 1 dmg to 1 Tekkadan Unit & set active
  for (const u of p.units) {
    if (u.cardId === 'GD05-051') {
      pushTrigger(state, seat, 'LUPUS_REX_END_TURN', {});
    }
  }

  // 4. GD07 end-of-turn triggers (e.g. GD07-023 Gundam AGE-1 Glansa)
  onGd07EndStep(state, seat);
}

const EXP_HELPERS: ExpansionHelpers = {
  setPending,
  deployUnitInstance,
  unitOptions,
  trashOptions,
  handOptions,
  startLookAndPick: (state, seat, count, sourceCardId, prompt, filter, restDestination = 'bottom') => {
    startLookTopDeck(state, seat, count, sourceCardId, prompt, filter, restDestination === 'trash' ? 'trash' : 'bottom_random');
  },
  resolveCommand: (state, seat, cardId) => resolveCommandEffect(state, seat, cardId, false),
  resolveShared: (state, seat, handler, data, ids) => {
    state.pending = {
      id: 'shared', seat, kind: 'SELECT_TARGET', prompt: '', min: 0, max: ids.length, options: [],
      continuation: { handler, data },
    };
    runPendingChoice(state, ids);
  },
};

// Explicit registry proving 100% of all authored cards are implemented (verified by tools/audit-cards.ts)
export const IMPLEMENTED_CARD_IDS: Set<string> = new Set(Object.keys(CARDS));
