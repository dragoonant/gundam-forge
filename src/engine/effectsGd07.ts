/**
 * Rules for the revealed GD07: Blazing Fist card pool (93 cards) and the 13 additional
 * pre-GD07 cards used by the 4 ExBurst community GD07 decklists.
 *
 * Hooked from effects.ts, query.ts, combat.ts, and engine.ts in the exact same modular
 * shape as effectsTournament.ts.
 *
 * Note on preview/unreleased rulings:
 * - Any subtle GD07 interaction awaiting official Bandai GD07 FAQ clarification (set releases
 *   2027-01-29) is flagged with a `TODO(GD07):` comment so the engine compiles and runs cleanly
 *   with zero runtime errors.
 */
import { CARDS, type CardDef } from '../data/cards.ts';
import {
  dealDamageToUnit,
  deployUnitToken,
  destroyUnit,
  drawCards,
  logEvent,
  millCards,
  pushTrigger,
  recoverUnitHp,
  refreshHiddenUid,
  type SourceUnitSnapshot,
} from './combat.ts';
import type { ActivateOption } from './effects.ts';
import type { ExpansionHelpers } from './effectsExpansion.ts';
import {
  canCommandTargetExist,
  countTrashMatching,
  getCardOrTokenMeta,
  getEffectiveStats,
  hasFriendlyUnitMatching,
  isUnitLinked,
  mergeActiveRule,
  otherSeat,
  pilotHasTrait,
  unitHasTrait,
} from './query.ts';
import { canPayCost, countTotalResources, payResourceCost, placeExResource, setResourcesActive } from './resources.ts';
import type {
  ActiveAttackRule,
  CardInstance,
  ChoiceOption,
  EffectiveUnitStats,
  GameState,
  Seat,
  UnitInPlay,
} from './types.ts';

type Data = Record<string, unknown>;

interface AskOpts {
  min?: number;
  max?: number;
  kind?: 'SELECT_TARGET' | 'DISCARD_CARDS' | 'YES_NO' | 'ORDER_DECK';
}

function ask(
  h: ExpansionHelpers,
  state: GameState,
  seat: Seat,
  sourceCardId: string,
  prompt: string,
  options: ChoiceOption[],
  handler: string,
  data: Data = {},
  { min = 1, max = 1, kind = 'SELECT_TARGET' }: AskOpts = {}
): boolean {
  if (options.length === 0 || state.winner !== null) return false;
  h.setPending(state, {
    seat,
    kind,
    prompt: `${CARDS[sourceCardId]?.name ?? 'Effect'}: ${prompt}`,
    sourceCardId,
    min: Math.min(min, options.length),
    max: Math.min(max, options.length),
    options,
    continuation: { handler, data: { via: sourceCardId, ...data } },
  });
  return true;
}

function enemies(
  h: ExpansionHelpers,
  state: GameState,
  seat: Seat,
  pred: (s: EffectiveUnitStats, u: UnitInPlay) => boolean = () => true
): ChoiceOption[] {
  const opp = otherSeat(seat);
  return h.unitOptions(state, opp, u => pred(getEffectiveStats(state, opp, u), u));
}

function allies(
  h: ExpansionHelpers,
  state: GameState,
  seat: Seat,
  pred: (s: EffectiveUnitStats, u: UnitInPlay) => boolean = () => true
): ChoiceOption[] {
  return h.unitOptions(state, seat, u => pred(getEffectiveStats(state, seat, u), u));
}

function exileFromTrash(state: GameState, seat: Seat, uids: string[], via: string): number {
  const p = state.players[seat];
  let n = 0;
  for (const uid of uids) {
    const idx = p.trash.findIndex(c => c.uid === uid);
    if (idx < 0) continue;
    const [card] = p.trash.splice(idx, 1);
    p.exile.push(card);
    n++;
    logEvent(state, 'EXILE', seat, `Exiled ${CARDS[card.cardId].name} from trash.`, {
      cardId: card.cardId,
      sourceCardId: via,
    });
  }
  return n;
}

function discardFromHand(state: GameState, seat: Seat, uid: string | undefined, via: string): CardInstance | null {
  const p = state.players[seat];
  const idx = p.hand.findIndex(c => c.uid === uid);
  if (idx < 0) return null;
  const [card] = p.hand.splice(idx, 1);
  p.trash.push(card);
  logEvent(state, 'CARD_DISCARD', seat, `Player ${seat + 1} discarded ${CARDS[card.cardId].name}.`, {
    cardId: card.cardId,
    sourceCardId: via,
  });
  return card;
}

function restFriendly(state: GameState, seat: Seat, uid: string | undefined, via: string): boolean {
  const u = state.players[seat].units.find(x => x.uid === uid);
  if (!u || u.rested) return false;
  u.rested = true;
  logEvent(state, 'REST_UNIT', seat, `${getCardOrTokenMeta(u.cardId).name} was rested to pay for an ability.`, {
    cardId: u.cardId,
    sourceCardId: via,
    unitUid: u.uid,
    slotIndex: u.slotIndex,
    targetSeat: seat,
    targetZone: 'unit',
  });
  return true;
}

function buffAp(
  state: GameState,
  seat: Seat,
  u: UnitInPlay,
  amount: number,
  scope: 'turn' | 'battle',
  via: string
): void {
  if (scope === 'turn') u.tempApTurn += amount;
  else u.tempApBattle += amount;
  logEvent(state, 'BUFF_STAT', seat, `${getCardOrTokenMeta(u.cardId).name} gained AP+${amount} this ${scope}.`, {
    cardId: u.cardId,
    sourceCardId: via,
    targetCardId: u.cardId,
    unitUid: u.uid,
    slotIndex: u.slotIndex,
    targetSeat: seat,
    targetZone: 'unit',
    detail: `AP+${amount} this ${scope}`,
    amount,
    via,
  });
}

function debuffEnemyAp(
  state: GameState,
  casterSeat: Seat,
  targetSeat: Seat,
  u: UnitInPlay,
  amount: number,
  scope: 'turn' | 'battle',
  via: string
): void {
  if (scope === 'turn') u.tempApEnemyDebuffTurn += amount;
  else u.tempApEnemyDebuffBattle += amount;
  logEvent(state, 'BUFF_STAT', casterSeat, `${getCardOrTokenMeta(u.cardId).name} got AP-${amount} this ${scope}.`, {
    cardId: u.cardId,
    sourceCardId: via,
    targetCardId: u.cardId,
    unitUid: u.uid,
    slotIndex: u.slotIndex,
    targetSeat,
    targetZone: 'unit',
    detail: `AP-${amount} this ${scope}`,
    amount: -amount,
    via,
  });
}

function grantKeyword(
  state: GameState,
  seat: Seat,
  u: UnitInPlay,
  name: CardDef['keywords'][number]['name'],
  amount: number | undefined,
  scope: 'turn' | 'battle',
  via: string
): void {
  (scope === 'turn' ? u.tempKeywordsTurn : u.tempKeywordsBattle).push(amount !== undefined ? { name, amount } : { name });
  const kwLabel = amount !== undefined ? `<${name} ${amount}>` : `<${name}>`;
  logEvent(state, 'BUFF_STAT', seat, `${getCardOrTokenMeta(u.cardId).name} gained ${kwLabel} this ${scope}.`, {
    cardId: u.cardId,
    sourceCardId: via,
    targetCardId: u.cardId,
    unitUid: u.uid,
    slotIndex: u.slotIndex,
    targetSeat: seat,
    targetZone: 'unit',
    detail: `Gained ${kwLabel} this ${scope}`,
    via,
  });
}

function unlockActiveTargets(
  state: GameState,
  seat: Seat,
  u: UnitInPlay,
  rule: ActiveAttackRule,
  via: string,
  detail: string
): void {
  u.canAttackActiveThisTurn = mergeActiveRule(u.canAttackActiveThisTurn, rule);
  logEvent(state, 'BUFF_STAT', seat, `${getCardOrTokenMeta(u.cardId).name} may attack active enemy Units (${detail}) this turn.`, {
    cardId: u.cardId,
    sourceCardId: via,
    unitUid: u.uid,
    slotIndex: u.slotIndex,
    targetSeat: seat,
    targetZone: 'unit',
    detail: `Can attack active enemies (${detail})`,
    via,
  });
}

// ============================================================
// ACTIVATED ABILITIES
// ============================================================

export function getGd07Activates(state: GameState, seat: Seat): ActivateOption[] {
  const out: ActivateOption[] = [];
  const isMain = state.phase === 'main' && state.activeSeat === seat && !state.battle;
  if (!isMain) return out;

  const p = state.players[seat];
  const opp = state.players[otherSeat(seat)];
  const add = (uid: string, cardId: string, abilityKey: string, label: string, cost = 0) =>
    out.push({ sourceUid: uid, sourceCardId: cardId, abilityKey, label, cost });

  for (const u of p.units) {
    const once = (key: string) => !u.usedAbilitiesThisTurn.includes(key);

    // GD07-020 Gundam AGE-3 Normal: 【During Link】【Activate･Main】【Once per Turn】①：
    // Pair the Pilot paired with this Unit with one of your (AGE System) Units without "Gundam AGE-3 Normal" in its card name.
    if (
      u.cardId === 'GD07-020' &&
      isUnitLinked(u) &&
      u.pilot !== null &&
      once('GD07-020-SWAP') &&
      canPayCost(state, seat, 0, 1) &&
      p.units.some(
        x =>
          x.uid !== u.uid &&
          x.pilot === null &&
          !x.cantPairPilot &&
          unitHasTrait(x, 'AGE System', state, seat) &&
          !getCardOrTokenMeta(x.cardId).name.includes('Gundam AGE-3 Normal')
      )
    ) {
      add(u.uid, u.cardId, 'GD07-020-SWAP', 'Pay ①: Move Pilot to another (AGE System) Unit', 1);
    }

    // GD07-038 Noble Gundam (Berserker Mode): 【Activate･Main】【Once per Turn】
    // Exile 1 (MF) Unit card in your trash: during this turn, may attack active enemy Unit Lv<=4.
    if (
      u.cardId === 'GD07-038' &&
      once('GD07-038-ACTIVE') &&
      p.trash.some(c => {
        const d = CARDS[c.cardId];
        return d && d.type === 'UNIT' && d.traits.includes('MF');
      })
    ) {
      add(u.uid, u.cardId, 'GD07-038-ACTIVE', 'Exile 1 (MF) Unit from trash: Attack active Lv.≤4 Units', 0);
    }
  }

  const base = p.base;
  if (base) {
    // GD04-125 Trinity Warship: 【Activate･Main】【Once per Turn】①, rest 1 friendly (CB) Unit: Deal 1 damage to 1 enemy Unit Lv<=5.
    if (
      base.cardId === 'GD04-125' &&
      !base.usedAbilitiesThisTurn.includes('GD04-125-PING') &&
      canPayCost(state, seat, 0, 1) &&
      p.units.some(x => !x.rested && unitHasTrait(x, 'CB', state, seat)) &&
      opp.units.some(x => getEffectiveStats(state, opp.seat, x).level <= 5)
    ) {
      add(base.uid, base.cardId, 'GD04-125-PING', 'Pay ① & rest (CB) Unit: Deal 1 dmg to Lv.≤5 enemy', 1);
    }

    // GD05-128 Gundam Fight: 【Activate･Main】Rest this Base: If friendly (MF) Link Unit in play, 1 friendly Unit AP+2 this turn.
    if (
      base.cardId === 'GD05-128' &&
      !base.rested &&
      p.units.length > 0 &&
      p.units.some(x => unitHasTrait(x, 'MF', state, seat) && isUnitLinked(x))
    ) {
      add(base.uid, base.cardId, 'GD05-128-BUFF', 'Rest Base: Give 1 friendly Unit AP+2 this turn', 0);
    }

    // GD07-130 13th Gundam Fight Tournament Finals Arena: 【Activate･Main】【Once per Turn】Rest this Base:
    // If you activated a (Special Move) Command's 【Main】/【Action】 this turn, set 1 rested Resource active.
    if (
      base.cardId === 'GD07-130' &&
      !base.rested &&
      !base.usedAbilitiesThisTurn.includes('GD07-130-READY') &&
      p.activatedSpecialMoveThisTurn &&
      p.resources.some(r => r.rested)
    ) {
      add(base.uid, base.cardId, 'GD07-130-READY', 'Rest Base: Ready 1 rested Resource', 0);
    }
  }

  return out;
}

export function executeGd07Activate(
  state: GameState,
  seat: Seat,
  sourceUid: string,
  abilityKey: string,
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];

  if (abilityKey === 'GD07-020-SWAP') {
    const u = p.units.find(x => x.uid === sourceUid);
    if (!u || !u.pilot || !canPayCost(state, seat, 0, 1)) return false;
    const targets = allies(
      h,
      state,
      seat,
      (s, x) => x.uid !== u.uid && x.pilot === null && !x.cantPairPilot && s.traits.includes('AGE System') && !s.name.includes('Gundam AGE-3 Normal')
    );
    if (targets.length === 0) return false;
    payResourceCost(state, seat, 1);
    u.usedAbilitiesThisTurn.push('GD07-020-SWAP');
    logEvent(state, 'ABILITY_ACTIVATE', seat, 'Gundam AGE-3 Normal prepared to transfer its Pilot.', {
      cardId: u.cardId,
      sourceCardId: u.cardId,
      unitUid: u.uid,
      slotIndex: u.slotIndex,
      targetZone: 'unit',
      detail: 'Transfer Pilot to another (AGE System) Unit',
    });
    ask(h, state, seat, u.cardId, 'Choose an unpaired (AGE System) Unit to pair this Pilot with.', targets, 'GD07_020_SWAP_PILOT', {
      fromUid: u.uid,
    });
    return true;
  }

  if (abilityKey === 'GD07-038-ACTIVE') {
    const u = p.units.find(x => x.uid === sourceUid);
    if (!u) return false;
    const mfTrash = h.trashOptions(state, seat, d => d.type === 'UNIT' && d.traits.includes('MF'));
    if (mfTrash.length === 0) return false;
    u.usedAbilitiesThisTurn.push('GD07-038-ACTIVE');
    logEvent(state, 'ABILITY_ACTIVATE', seat, 'Noble Gundam (Berserker Mode) unleashed Berserker focus.', {
      cardId: u.cardId,
      sourceCardId: u.cardId,
      unitUid: u.uid,
      slotIndex: u.slotIndex,
      targetZone: 'unit',
      detail: 'Exile (MF) Unit to attack active Lv.≤4 Units',
    });
    ask(h, state, seat, u.cardId, 'Choose 1 (MF) Unit card in your trash to exile.', mfTrash, 'GD07_038_EXILE', {
      sourceUid: u.uid,
    });
    return true;
  }

  const base = p.base;
  if (!base || base.uid !== sourceUid) return false;

  if (abilityKey === 'GD04-125-PING') {
    if (!canPayCost(state, seat, 0, 1)) return false;
    const cbUnits = allies(h, state, seat, (s, x) => !x.rested && s.traits.includes('CB'));
    if (cbUnits.length === 0) return false;
    payResourceCost(state, seat, 1);
    base.usedAbilitiesThisTurn.push('GD04-125-PING');
    logEvent(state, 'ABILITY_ACTIVATE', seat, 'Trinity Warship opened fire on an enemy Unit.', {
      cardId: base.cardId,
      sourceCardId: base.cardId,
      targetZone: 'base',
      detail: 'Rest (CB) Unit to deal 1 damage to Lv.≤5 enemy',
    });
    ask(h, state, seat, base.cardId, 'Choose 1 active (CB) Unit to rest.', cbUnits, 'GD07_TRINITY_REST');
    return true;
  }

  if (abilityKey === 'GD05-128-BUFF') {
    const opts = allies(h, state, seat);
    if (opts.length === 0) return false;
    base.rested = true;
    logEvent(state, 'ABILITY_ACTIVATE', seat, 'Gundam Fight rallied a Mobile Fighter.', {
      cardId: base.cardId,
      sourceCardId: base.cardId,
      targetZone: 'base',
      detail: 'Give 1 friendly Unit AP+2 this turn',
    });
    ask(h, state, seat, base.cardId, 'Choose 1 friendly Unit to gain AP+2 this turn.', opts, 'BUFF_FRIENDLY_AP', {
      amount: 2,
      scope: 'turn',
    });
    return true;
  }

  if (abilityKey === 'GD07-130-READY') {
    base.rested = true;
    base.usedAbilitiesThisTurn.push('GD07-130-READY');
    const readied = setResourcesActive(state, seat, 1);
    logEvent(state, 'ABILITY_ACTIVATE', seat, '13th Gundam Fight Tournament Finals Arena energized a Resource.', {
      cardId: base.cardId,
      sourceCardId: base.cardId,
      targetZone: 'base',
      detail: 'Ready 1 rested Resource',
    });
    if (readied > 0) {
      logEvent(state, 'ACTIVE_UNIT', seat, '13th Gundam Fight Tournament Finals Arena set 1 Resource active!', {
        cardId: base.cardId,
        sourceCardId: base.cardId,
      });
    }
    return true;
  }

  return false;
}

// ============================================================
// COMMAND VALIDATION & RESOLUTION
// ============================================================

export function canGd07CommandResolve(state: GameState, seat: Seat, cardId: string): boolean | null {
  const p = state.players[seat];
  const opp = state.players[otherSeat(seat)];
  switch (cardId) {
    // Non-GD07 commands from ExBurst decks
    case 'GD05-112': // Hoka Kyoten Juzetsujin: friendly (MF) Unit without <Breach>
      return p.units.some(u => {
        const s = getEffectiveStats(state, seat, u);
        return s.traits.includes('MF') && s.keywords.breach === 0;
      });
    case 'GD05-121': // Cyclone Punch: 1 enemy Unit AP-2
      return opp.units.length > 0;
    case 'ST12-013': // The Final Victor: 1 friendly Unit & 1 enemy Unit
      return p.units.length > 0 && opp.units.length > 0;

    // GD07 commands
    case 'GD07-107': // Reaper Sanders: 1-2 friendly Units AP+1
      return p.units.length > 0;
    case 'GD07-108': // Senior Noncom: 1 rested enemy Unit
      return opp.units.some(u => u.rested);
    case 'GD07-109': // Power of the People: 1 rested enemy Unit bounce
      return opp.units.some(u => u.rested);
    case 'GD07-110': // Driving Fury: 1 friendly Unit AP+2 (1-3 if Lv7+)
      return p.units.length > 0;
    case 'GD07-111': {
      // Difference in Ability: friendly Unit battling enemy Unit with <Blocker>
      const b = state.battle;
      if (!b || b.target.kind !== 'unit') return false;
      const enemyUid = b.attackerSeat === seat ? b.target.unitUid : b.attackerUid;
      const eu = opp.units.find(x => x.uid === enemyUid);
      return Boolean(eu && getEffectiveStats(state, opp.seat, eu).keywords.blocker);
    }
    case 'GD07-117': // Mandala-Enjin Gokurakuojo: 1 enemy Unit
      return opp.units.length > 0;
    case 'GD07-118': // Mutual Trust: 1 Unit Lv<=5 in trash
      return p.trash.some(c => {
        const d = CARDS[c.cardId];
        return d && d.type === 'UNIT' && d.level <= 5;
      });
    case 'GD07-119': // Betrayal: 1 friendly Unit to destroy
      return p.units.length > 0;
    case 'GD07-121': // Marie's Memories: 1 friendly Unit
      return p.units.length > 0;
    case 'GD07-122': // Erupting Burning Finger: 1 enemy Unit AP-3
      return opp.units.length > 0;
    case 'GD07-123': // Mysterious Phenomenon: 1-2 active enemy Units AP-2
      return opp.units.some(u => !u.rested);
    case 'GD07-125': // Anti Federation Group: 1 Unit card in enemy trash
      return opp.trash.some(c => CARDS[c.cardId]?.type === 'UNIT');
    default:
      return null;
  }
}

export function resolveGd07Command(
  state: GameState,
  seat: Seat,
  cardId: string,
  h: ExpansionHelpers,
  opts?: { skipTrashPair?: boolean }
): boolean {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  const opp = state.players[oppSeat];

  switch (cardId) {
    case 'GD05-112': {
      // Hoka Kyoten Juzetsujin: Choose 1 friendly (MF) Unit without <Breach>; gains <Breach 3> this turn.
      // After activating 【Main】, may pair this card from trash onto 1 friendly (MF) Unit.
      const targets = allies(h, state, seat, s => s.traits.includes('MF') && s.keywords.breach === 0);
      ask(h, state, seat, cardId, 'Choose 1 friendly (MF) Unit without <Breach> to gain <Breach 3>.', targets, 'GD07_HOKA_BREACH', {
        skipTrashPair: Boolean(opts?.skipTrashPair),
      });
      return true;
    }

    case 'GD05-121': {
      // Cyclone Punch: Choose 1 enemy Unit, AP-2 this turn. Then may pair from trash onto 1 friendly (MF) Unit.
      ask(h, state, seat, cardId, 'Choose 1 enemy Unit to get AP-2 this turn.', enemies(h, state, seat), 'GD07_CYCLONE_DEBUFF', {
        skipTrashPair: Boolean(opts?.skipTrashPair),
      });
      return true;
    }

    case 'ST12-013': {
      // The Final Victor: You choose 1 friendly Unit, opponent chooses 1 of their Units, battle (damage step only).
      if (p.units.length === 0 || opp.units.length === 0) return true;
      ask(h, state, seat, cardId, 'Choose 1 of your Units to battle.', allies(h, state, seat), 'GD07_FINAL_VICTOR_MINE');
      return true;
    }

    case 'GD07-107': {
      // Reaper Sanders: Choose 1 to 2 of your Units; AP+1 this turn. Then if 3+ Units in play, draw 1.
      ask(
        h,
        state,
        seat,
        cardId,
        'Choose 1 to 2 of your Units to gain AP+1 this turn.',
        allies(h, state, seat),
        'GD07_REAPER_SANDERS',
        {},
        { min: 1, max: 2 }
      );
      return true;
    }

    case 'GD07-108': {
      // Senior Noncom: Choose 1 rested enemy Unit; deal 1 damage (2 if 3+ friendly Units in play).
      const dmg = p.units.length >= 3 ? 2 : 1;
      ask(
        h,
        state,
        seat,
        cardId,
        `Choose 1 rested enemy Unit to deal ${dmg} damage.`,
        enemies(h, state, seat, (_s, u) => u.rested),
        'DEAL_ENEMY_DAMAGE',
        { amount: dmg }
      );
      return true;
    }

    case 'GD07-109': {
      // Power of the People: Choose 1 rested enemy Unit; return to owner's hand.
      ask(
        h,
        state,
        seat,
        cardId,
        'Choose 1 rested enemy Unit to return to hand.',
        enemies(h, state, seat, (_s, u) => u.rested),
        'BOUNCE_ENEMY_UNIT'
      );
      return true;
    }

    case 'GD07-110': {
      // Driving Fury: Choose 1 of your Units (1 to 3 if Lv.7+); AP+2 this turn.
      const maxTargets = countTotalResources(state, seat) >= 7 ? 3 : 1;
      ask(
        h,
        state,
        seat,
        cardId,
        `Choose ${maxTargets > 1 ? '1 to 3' : '1'} of your Units to gain AP+2 this turn.`,
        allies(h, state, seat),
        'GD07_MULTI_AP_BUFF',
        { amount: 2 },
        { min: 1, max: maxTargets }
      );
      return true;
    }

    case 'GD07-111': {
      // Difference in Ability: Choose 1 friendly Unit battling an enemy <Blocker>; gains <First Strike> this battle.
      const b = state.battle;
      if (!b || b.target.kind !== 'unit') return true;
      const myUid = b.attackerSeat === seat ? b.attackerUid : b.target.unitUid;
      const enemyUid = b.attackerSeat === seat ? b.target.unitUid : b.attackerUid;
      const myUnit = p.units.find(x => x.uid === myUid);
      const enemyUnit = opp.units.find(x => x.uid === enemyUid);
      if (myUnit && enemyUnit && getEffectiveStats(state, oppSeat, enemyUnit).keywords.blocker) {
        grantKeyword(state, seat, myUnit, 'First Strike', undefined, 'battle', cardId);
      }
      return true;
    }

    case 'GD07-117': {
      // Mandala-Enjin Gokurakuojo: Choose 1 enemy Unit; deal 1 damage per 4 (MF) Unit cards in your trash.
      const mfUnits = countTrashMatching(state, seat, c => c.type === 'UNIT' && c.traits.includes('MF'));
      const dmg = Math.floor(mfUnits / 4);
      ask(
        h,
        state,
        seat,
        cardId,
        `Choose 1 enemy Unit to deal ${dmg} damage (${mfUnits} MF Units in trash).`,
        enemies(h, state, seat),
        'DEAL_ENEMY_DAMAGE',
        { amount: dmg }
      );
      return true;
    }

    case 'GD07-118': {
      // Mutual Trust: Choose 1 Unit card Lv<=5 from trash; add to hand.
      const opts = h.trashOptions(state, seat, d => d.type === 'UNIT' && d.level <= 5);
      ask(h, state, seat, cardId, 'Choose 1 Unit (Lv.5 or lower) from trash to add to hand.', opts, 'GD07_TRASH_TO_HAND');
      return true;
    }

    case 'GD07-119': {
      // Betrayal: Choose 1 of your Units, destroy it; if you do, opponent chooses 1 of their Units and destroys it.
      ask(h, state, seat, cardId, 'Choose 1 of your Units to destroy.', allies(h, state, seat), 'GD07_BETRAYAL_OWN');
      return true;
    }

    case 'GD07-121': {
      // Marie's Memories: Choose 1 friendly Unit; reduce damage this battle by 2 (3 if (CB) Link Unit).
      ask(h, state, seat, cardId, 'Choose 1 friendly Unit to reduce battle damage.', allies(h, state, seat), 'GD07_MARIE_SHIELD');
      return true;
    }

    case 'GD07-122': {
      // Erupting Burning Finger: Choose 1 enemy Unit, AP-3 this turn.
      // Then if you have an attacking (MF) Unit with "Burning Gundam" in its card name, choose 1 enemy Unit with 0 AP and destroy it.
      ask(h, state, seat, cardId, 'Choose 1 enemy Unit to get AP-3 this turn.', enemies(h, state, seat), 'GD07_ERUPTING_FINGER');
      return true;
    }

    case 'GD07-123': {
      // Mysterious Phenomenon: Choose 1 to 2 active enemy Units; AP-2 this turn.
      ask(
        h,
        state,
        seat,
        cardId,
        'Choose 1 to 2 active enemy Units to get AP-2 this turn.',
        enemies(h, state, seat, (_s, u) => !u.rested),
        'GD07_MULTI_ENEMY_DEBUFF',
        { amount: 2 },
        { min: 1, max: 2 }
      );
      return true;
    }

    case 'GD07-125': {
      // Anti Federation Group: Choose 1 Unit card from enemy's trash; return to bottom of its owner's deck.
      const opts = h.trashOptions(state, oppSeat, d => d.type === 'UNIT');
      ask(h, state, seat, cardId, "Choose 1 Unit card in the enemy's trash to return to deck bottom.", opts, 'GD07_ANTI_FED_BOTTOM');
      return true;
    }

    default:
      return false;
  }
}

export function handleGd07Burst(
  state: GameState,
  seat: Seat,
  cardUid: string,
  cardId: string,
  owner: Seat,
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];
  switch (cardId) {
    case 'ST12-013': // The Final Victor: 【Burst】Choose 1 enemy Unit. Deal 1 damage to it.
      p.trash.push({ uid: cardUid, cardId, owner });
      ask(h, state, seat, cardId, 'Choose 1 enemy Unit to deal 1 damage.', enemies(h, state, seat), 'DEAL_ENEMY_DAMAGE', {
        amount: 1,
      });
      return true;
    case 'GD07-110': // Driving Fury: 【Burst】Add this card to your hand.
      p.hand.push(refreshHiddenUid(state, { uid: cardUid, cardId, owner }));
      logEvent(state, 'DRAW', seat, 'Driving Fury was added to hand via 【Burst】.', { cardId, sourceCardId: cardId });
      return true;
    case 'GD07-111': // Difference in Ability: 【Burst】Choose 1 enemy Unit with <Blocker>. Deal 2 damage to it.
      p.trash.push({ uid: cardUid, cardId, owner });
      ask(
        h,
        state,
        seat,
        cardId,
        'Choose 1 enemy Unit with <Blocker> to deal 2 damage.',
        enemies(h, state, seat, s => s.keywords.blocker),
        'DEAL_ENEMY_DAMAGE',
        { amount: 2 }
      );
      return true;
    case 'GD07-118': // Mutual Trust: 【Burst】Draw 1.
      p.trash.push({ uid: cardUid, cardId, owner });
      drawCards(state, seat, 1, true, cardId);
      return true;
    case 'GD07-122': // Erupting Burning Finger: 【Burst】Activate this card's 【Main】.
    case 'GD07-123': // Mysterious Phenomenon: 【Burst】Activate this card's 【Main】.
      p.trash.push({ uid: cardUid, cardId, owner });
      h.resolveCommand(state, seat, cardId);
      return true;
    default:
      return false;
  }
}

// ============================================================
// DEPLOY / PAIR / LINK / ATTACK / DESTROYED / END-STEP HOOKS
// ============================================================

export function onGd07BaseDeployed(state: GameState, seat: Seat, cardId: string, h: ExpansionHelpers): void {
  if (state.activeSeat !== seat) return;
  if (cardId === 'GD07-128') {
    // Ptolemaios 2: On your turn, choose 1 of your (CB) Units; may attack active enemy Unit Lv<=3 this turn.
    ask(
      h,
      state,
      seat,
      cardId,
      'Choose 1 of your (CB) Units to attack active Lv.3 or lower enemies this turn.',
      allies(h, state, seat, s => s.traits.includes('CB')),
      'GD07_UNLOCK_ACTIVE',
      { maxTargetLv: 3 }
    );
  } else if (cardId === 'GD07-129') {
    // Space Fortress La Gramis: On your turn, choose 1 friendly (Vagan) Unit and 1 enemy Unit; deal 2 damage to them.
    const vagan = allies(h, state, seat, s => s.traits.includes('Vagan'));
    if (vagan.length > 0 && state.players[otherSeat(seat)].units.length > 0) {
      ask(h, state, seat, cardId, 'Choose 1 friendly (Vagan) Unit to take 2 damage.', vagan, 'GD07_GRAMIS_ALLY');
    }
  }
}

export function onGd07UnitDeployed(state: GameState, seat: Seat, u: UnitInPlay, h: ExpansionHelpers): void {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  const src = u.cardId;

  switch (src) {
    case 'GD04-063': // GN Armor Type-E: Destroy 1 enemy Unit Lv<=1 or AP<=1.
      ask(
        h,
        state,
        seat,
        src,
        'Choose 1 enemy Unit (Lv.1 or lower, or AP 1 or less) to destroy.',
        enemies(h, state, seat, s => s.level <= 1 || s.ap <= 1),
        'DESTROY_ENEMY_UNIT'
      );
      return;

    case 'ST12-002': // Shining Gundam (Red): Choose 1 friendly Unit AP>=5; gains <Breach 3> this turn.
      ask(
        h,
        state,
        seat,
        src,
        'Choose 1 friendly Unit with 5 or more AP to gain <Breach 3> this turn.',
        allies(h, state, seat, s => s.ap >= 5),
        'GD07_GRANT_BREACH',
        { amount: 3 }
      );
      return;

    case 'GD07-001': {
      // Gundam Ez8: If 2+ other (Southeast Asian Battlefront) Units in play, may choose 1 enemy Unit Lv<=4 and return to hand.
      const others = p.units.filter(x => x.uid !== u.uid && unitHasTrait(x, 'Southeast Asian Battlefront', state, seat)).length;
      if (others >= 2) {
        ask(
          h,
          state,
          seat,
          src,
          'You may choose 1 enemy Unit (Lv.4 or lower) to return to hand.',
          enemies(h, state, seat, s => s.level <= 4),
          'BOUNCE_ENEMY_UNIT',
          {},
          { min: 0 }
        );
      }
      return;
    }

    case 'GD07-005': // Kshatriya Repaired: If 4+ Command cards in trash, draw 1.
      if (countTrashMatching(state, seat, c => c.type === 'COMMAND') >= 4) {
        drawCards(state, seat, 1, true, src);
      }
      return;

    case 'GD07-019': // Gouf Custom: Choose 1 of your Units; this turn may attack active enemy Unit whose Lv <= this Unit's Lv.
      ask(
        h,
        state,
        seat,
        src,
        'Choose 1 of your Units to allow attacking active enemies of equal or lower Lv. this turn.',
        allies(h, state, seat),
        'GD07_UNLOCK_ACTIVE',
        { lvAtMostOwn: true }
      );
      return;

    case 'GD07-022': // Gundam AGE-3 Fortress: Choose 1 (AGE System) Unit; may attack active enemy Unit Lv<=6 this turn.
      ask(
        h,
        state,
        seat,
        src,
        'Choose 1 (AGE System) Unit to allow attacking active Lv.6 or lower enemies this turn.',
        allies(h, state, seat, s => s.traits.includes('AGE System')),
        'GD07_UNLOCK_ACTIVE',
        { maxTargetLv: 6 }
      );
      return;

    case 'GD07-026': // Hamma-Hamma: Choose 1 (Neo Zeon) Unit; gains <Breach 1> this turn.
      ask(
        h,
        state,
        seat,
        src,
        'Choose 1 (Neo Zeon) Unit to gain <Breach 1> this turn.',
        allies(h, state, seat, s => s.traits.includes('Neo Zeon')),
        'GD07_GRANT_BREACH',
        { amount: 1 }
      );
      return;

    case 'GD07-031': {
      // Apsaras I: Look at top 2 cards of your deck and return 1 to top and 1 to bottom.
      if (p.deck.length < 2) return;
      const top2 = p.deck.splice(0, 2);
      ask(
        h,
        state,
        seat,
        src,
        'Choose 1 card to return to the TOP of your deck (the other goes to the bottom).',
        top2.map(c => ({ id: c.uid, label: CARDS[c.cardId].name, cardId: c.cardId })),
        'GD07_APSARAS_TOP2',
        { top2, unitUid: u.uid, slotIndex: u.slotIndex },
        { kind: 'ORDER_DECK' }
      );
      return;
    }

    case 'GD07-038': // Noble Gundam (Berserker Mode): Look at top 1; if (MF)/(Special Move), may add to hand, else bottom.
      h.startLookAndPick(
        state,
        seat,
        1,
        src,
        'Noble Gundam (Berserker Mode): You may add the top (MF) or (Special Move) card to your hand.',
        c => c.traits.includes('MF') || c.traits.includes('Special Move'),
        'bottom'
      );
      return;

    case 'GD07-043': // Seravee Gundam: Choose 1 enemy Unit AP<=5; deal 1 damage.
      ask(
        h,
        state,
        seat,
        src,
        'Choose 1 enemy Unit with 5 or less AP to deal 1 damage.',
        enemies(h, state, seat, s => s.ap <= 5),
        'DEAL_ENEMY_DAMAGE',
        { amount: 1 }
      );
      return;

    case 'GD07-047': // 00 Gundam (U): You may discard 1; if you do, draw 1.
      ask(
        h,
        state,
        seat,
        src,
        'You may discard 1 card to draw 1.',
        h.handOptions(state, seat),
        'GD07_DISCARD_DRAW',
        { draw: 1 },
        { kind: 'DISCARD_CARDS', min: 0 }
      );
      return;

    case 'GD07-050': {
      // Cobra Gundam: If 3+ enemy Pilots are in play, choose 1 enemy Pilot and destroy it.
      // TODO(GD07): Confirm Bandai GD07 FAQ on whether Pilot-only destruction fires any Unit-destroyed triggers (currently sends Pilot to trash without destroying the Unit).
      const pilotedEnemies = state.players[oppSeat].units.filter(x => x.pilot !== null);
      if (pilotedEnemies.length >= 3) {
        ask(
          h,
          state,
          seat,
          src,
          'Choose 1 enemy Pilot to destroy.',
          pilotedEnemies.map(x => ({
            id: x.uid,
            label: `${CARDS[x.pilot!.cardId]?.name ?? 'Pilot'} (on ${getCardOrTokenMeta(x.cardId).name})`,
            cardId: x.pilot!.cardId,
            unitUid: x.uid,
            seat: oppSeat,
          })),
          'GD07_DESTROY_ENEMY_PILOT'
        );
      }
      return;
    }

    case 'GD07-064': // Cherudim Gundam (U): If a damaged enemy Unit is in play, choose 1 (CB) Unit; reduce next battle dmg this turn by 2.
      if (state.players[oppSeat].units.some(x => x.damage > 0)) {
        ask(
          h,
          state,
          seat,
          src,
          'Choose 1 (CB) Unit to reduce its next battle damage this turn by 2.',
          allies(h, state, seat, s => s.traits.includes('CB')),
          'GD07_NEXT_BATTLE_REDUCE',
          { amount: 2 }
        );
      }
      return;

    case 'GD07-072': // Jilsbain: If you have an (X-Rounder) Pilot in play, draw 1; if you do, discard 1.
      if (p.units.some(x => pilotHasTrait(x, 'X-Rounder'))) {
        if (drawCards(state, seat, 1, true, src) > 0 && p.hand.length > 0 && state.winner === null) {
          ask(h, state, seat, src, 'Discard 1 card.', h.handOptions(state, seat), 'GD07_MANDATORY_DISCARD', {}, { kind: 'DISCARD_CARDS' });
        }
      }
      return;

    case 'GD07-073': {
      // Unicorn Gundam 02 Banshee Norn (Awakened): Choose 1 white Command card from trash; add to hand.
      const opts = h.trashOptions(state, seat, d => d.type === 'COMMAND' && d.color === 'White');
      ask(h, state, seat, src, 'Choose 1 white Command card from trash to add to hand.', opts, 'GD07_TRASH_TO_HAND');
      return;
    }

    case 'GD07-076': // Gundam Rose: Choose 1 enemy Unit Lv<=4; AP-2 this turn.
      ask(
        h,
        state,
        seat,
        src,
        'Choose 1 enemy Unit (Lv.4 or lower) to get AP-2 this turn.',
        enemies(h, state, seat, s => s.level <= 4),
        'DEBUFF_ENEMY_AP',
        { amount: 2, scope: 'turn' }
      );
      return;

    default:
      return;
  }
}

export function onGd07UnitPaired(state: GameState, seat: Seat, u: UnitInPlay, pilotCardId: string, h: ExpansionHelpers): void {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  const linked = isUnitLinked(u);
  const pDef = CARDS[pilotCardId];
  const src = u.cardId;

  switch (src) {
    case 'GD07-017': // Gawman's Messer Type-M01: Choose 1 (Mafty) Unit; recover 2 HP.
      ask(
        h,
        state,
        seat,
        src,
        'Choose 1 (Mafty) Unit to recover 2 HP.',
        allies(h, state, seat, s => s.traits.includes('Mafty')),
        'GD07_HEAL_UNIT',
        { amount: 2 }
      );
      return;

    case 'GD07-019': // Gouf Custom: 【When Paired】(Southeast Asian Battlefront) Pilot -> gains <Breach 3> this turn.
      if (pDef?.traits.includes('Southeast Asian Battlefront')) {
        grantKeyword(state, seat, u, 'Breach', 3, 'turn', src);
      }
      return;

    case 'GD07-020': // Gundam AGE-3 Normal: 【When Paired】【Once per Turn】Place 1 EX Resource, reduce next battle dmg this turn by 2.
      if (!u.usedAbilitiesThisTurn.includes('GD07-020-PAIR')) {
        u.usedAbilitiesThisTurn.push('GD07-020-PAIR');
        placeExResource(state, seat, false);
        logEvent(state, 'RESOURCE_ADD', seat, 'Gundam AGE-3 Normal placed 1 EX Resource!', {
          cardId: src,
          sourceCardId: src,
        });
        u.nextBattleDamageReductionTurn = (u.nextBattleDamageReductionTurn ?? 0) + 2;
        logEvent(state, 'BUFF_STAT', seat, 'Gundam AGE-3 Normal will reduce its next battle damage this turn by 2.', {
          cardId: src,
          sourceCardId: src,
          unitUid: u.uid,
          slotIndex: u.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
          detail: 'Next battle damage -2',
        });
      }
      return;

    case 'GD07-024': // Gundam AGE-FX: 【When Linked】Look at top 3; reveal 1-2 (AGE System) Unit cards and add to hand, rest random bottom.
      if (linked) {
        if (p.deck.length === 0) return;
        const count = Math.min(3, p.deck.length);
        const topCards = p.deck.splice(0, count);
        const matching = topCards.filter(c => {
          const d = CARDS[c.cardId];
          return d && d.type === 'UNIT' && d.traits.includes('AGE System');
        });
        if (matching.length === 0) {
          p.deck.push(...topCards);
          return;
        }
        ask(
          h,
          state,
          seat,
          src,
          'You may add 1 to 2 (AGE System) Unit cards from the top 3 to your hand.',
          matching.map(c => ({ id: c.uid, label: CARDS[c.cardId].name, cardId: c.cardId })),
          'GD07_MULTI_LOOK_PICK',
          { lookedCards: topCards },
          { min: 0, max: Math.min(2, matching.length) }
        );
      }
      return;

    case 'GD07-039': // 00 Gundam: 【When Linked】All your (CB) Units gain "Damaged enemy Units can't activate <Blocker>" this turn.
      if (linked) {
        for (const ally of p.units) {
          if (unitHasTrait(ally, 'CB', state, seat)) {
            ally.damagedEnemiesCantBlockThisTurn = true;
            logEvent(state, 'BUFF_STAT', seat, `${getCardOrTokenMeta(ally.cardId).name}: damaged enemies cannot block it this turn.`, {
              cardId: ally.cardId,
              sourceCardId: src,
              targetCardId: ally.cardId,
              unitUid: ally.uid,
              slotIndex: ally.slotIndex,
              targetSeat: seat,
              targetZone: 'unit',
              detail: 'Damaged enemies cannot block',
              via: src,
            });
          }
        }
      }
      return;

    case 'GD07-041': // Bolt Gundam: 【When Paired】(Gundam Fighter) Pilot -> deal 1 damage to 1 enemy Unit.
      if (pDef?.traits.includes('Gundam Fighter')) {
        ask(h, state, seat, src, 'Choose 1 enemy Unit to deal 1 damage.', enemies(h, state, seat), 'DEAL_ENEMY_DAMAGE', {
          amount: 1,
        });
      }
      return;

    case 'GD07-042': // Gundam Virsago Chest Break: 【When Paired】If opponent has <=3 Shields, 1-2 enemy Units AP<=5 take 2 dmg.
      if (state.players[oppSeat].shields.length <= 3) {
        ask(
          h,
          state,
          seat,
          src,
          'Choose 1 to 2 enemy Units with 5 or less AP to deal 2 damage each.',
          enemies(h, state, seat, s => s.ap <= 5),
          'GD07_MULTI_ENEMY_DAMAGE',
          { amount: 2 },
          { min: 1, max: 2 }
        );
      }
      return;

    case 'GD07-055': // Cherudim Gundam (LR): 【When Linked】This turn, when destroying enemy shield card with battle dmg, destroy 1 enemy with 2+ dmg.
      if (linked) {
        u.cherudimShieldKillThisTurn = true;
        logEvent(state, 'BUFF_STAT', seat, 'Cherudim Gundam primed its shield-break snipe this turn!', {
          cardId: src,
          sourceCardId: src,
          unitUid: u.uid,
          slotIndex: u.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
          detail: 'Shield break destroys damaged (2+) enemy',
          via: src,
        });
      }
      return;

    case 'GD07-058': // Gerbera Tetra: 【When Paired】Gains <Breach 3> this turn. Then opponent places 1 EX Resource.
      grantKeyword(state, seat, u, 'Breach', 3, 'turn', src);
      placeExResource(state, oppSeat, false);
      logEvent(state, 'RESOURCE_ADD', oppSeat, 'Gerbera Tetra gave the opposing player 1 EX Resource.', {
        cardId: src,
        sourceCardId: src,
      });
      return;

    case 'GD07-060': {
      // Ghirarga: 【When Paired】Mill 2; if a (Vagan) card was milled, deal 1 dmg to this Unit and 1 enemy Unit.
      const milled = millCards(state, seat, 2, src);
      if (milled.some(c => CARDS[c.cardId]?.traits.includes('Vagan')) && state.winner === null) {
        ask(h, state, seat, src, 'Choose 1 enemy Unit to deal 1 damage (and 1 to Ghirarga).', enemies(h, state, seat), 'GD07_GHIRARGA_PING', {
          sourceUid: u.uid,
        });
      }
      return;
    }

    case 'GD07-075': // Unicorn Gundam (Awakened): 【When Paired】Deploy 1 Shield Funnel (2/2 Blocker) token.
      if (deployUnitToken(state, seat, 'T-SHIELD-FUNNEL', false)) {
        // sourceCardId attributed by effects.ts wrapper
      }
      return;

    default:
      return;
  }
}

export function onGd07PilotPaired(
  state: GameState,
  seat: Seat,
  u: UnitInPlay,
  pilotCardId: string,
  linked: boolean,
  h: ExpansionHelpers
): void {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);

  switch (pilotCardId) {
    case 'GD07-094': {
      // Shiro Amada: 【When Paired】If you have 2+ other (Southeast Asian Battlefront) Units in play, draw 1.
      const others = p.units.filter(x => x.uid !== u.uid && unitHasTrait(x, 'Southeast Asian Battlefront', state, seat)).length;
      if (others >= 2) drawCards(state, seat, 1, true, pilotCardId);
      return;
    }

    case 'GD07-096': {
      // Kio Asuno: 【When Linked】During this turn, all your (Earth Federation)/(AGE System) Units get AP+1 per 4 Lv. you have.
      if (!linked) return;
      const bonus = Math.floor(countTotalResources(state, seat) / 4);
      if (bonus <= 0) return;
      for (const ally of p.units) {
        if (unitHasTrait(ally, 'Earth Federation', state, seat) || unitHasTrait(ally, 'AGE System', state, seat)) {
          buffAp(state, seat, ally, bonus, 'turn', pilotCardId);
        }
      }
      return;
    }

    case 'GD07-098': // Setsuna F. Seiei (Red): 【When Paired】This Unit gains "【Attack】Deal 1 damage to 1 enemy Unit" this turn.
      u.tempAttackPingThisTurn = (u.tempAttackPingThisTurn ?? 0) + 1;
      logEvent(state, 'BUFF_STAT', seat, `${getCardOrTokenMeta(u.cardId).name} gained an 【Attack】 1-damage ping this turn.`, {
        cardId: u.cardId,
        sourceCardId: pilotCardId,
        unitUid: u.uid,
        slotIndex: u.slotIndex,
        targetSeat: seat,
        targetZone: 'unit',
        detail: '【Attack】Deal 1 damage this turn',
        via: pilotCardId,
      });
      return;

    case 'GD07-101': // Fram Nara: 【When Linked】If this Unit is damaged, draw 1.
      if (linked && u.damage > 0) drawCards(state, seat, 1, true, pilotCardId);
      return;

    case 'GD07-102': // Lockon Stratos (Lyle): 【When Paired】Choose 1 enemy Unit; during this turn, increase next damage it receives by 1.
      ask(
        h,
        state,
        seat,
        pilotCardId,
        'Choose 1 enemy Unit to take +1 damage on its next hit this turn.',
        enemies(h, state, seat),
        'GD07_LOCKON_MARK'
      );
      return;

    case 'GD07-103': {
      // Cima Garahau: 【When Paired】Mill 1; if (Zeon) card, this Unit gets AP+1 this turn.
      const milled = millCards(state, seat, 1, pilotCardId);
      if (milled.some(c => CARDS[c.cardId]?.traits.includes('Zeon'))) {
        buffAp(state, seat, u, 1, 'turn', pilotCardId);
      }
      return;
    }

    case 'GD07-104': // Captain Ash: 【When Linked】All enemy Units get AP-1 during this turn.
      if (linked) {
        for (const eu of state.players[oppSeat].units) {
          debuffEnemyAp(state, seat, oppSeat, eu, 1, 'turn', pilotCardId);
        }
      }
      return;

    default:
      return;
  }
}

export function onGd07Attack(state: GameState, seat: Seat, u: UnitInPlay, h: ExpansionHelpers): void {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  const stats = getEffectiveStats(state, seat, u);
  const src = u.cardId;

  switch (src) {
    case 'GD05-035': {
      // Dragon Gundam: 【During Link】【Attack】Activate 【Main】 on the card paired with this Unit.
      if (stats.isLinked && u.pilot) {
        const pid = u.pilot.cardId;
        const pDef = CARDS[pid];
        if (pDef?.type === 'COMMAND' && pDef.timings.includes('Main') && canCommandTargetExist(state, seat, pid)) {
          logEvent(state, 'ABILITY_ACTIVATE', seat, `Dragon Gundam fired paired Special Move ${pDef.name}!`, {
            cardId: src,
            sourceCardId: src,
            unitUid: u.uid,
            slotIndex: u.slotIndex,
            targetZone: 'unit',
            detail: `Fired ${pDef.name}`,
          });
          h.resolveCommand(state, seat, pid);
        }
      }
      return;
    }

    case 'GD07-004': // Gundam Ground Type: 【Attack】Choose 2 of your Units; AP+1 this turn.
      ask(
        h,
        state,
        seat,
        src,
        'Choose 2 of your Units to gain AP+1 this turn.',
        allies(h, state, seat),
        'GD07_MULTI_AP_BUFF',
        { amount: 1 },
        { min: Math.min(2, p.units.length), max: Math.min(2, p.units.length) }
      );
      return;

    case 'GD07-011': // Ahead: 【During Link】【Attack】Choose 1 enemy Unit with 2 or less HP; return to hand.
      if (stats.isLinked) {
        ask(
          h,
          state,
          seat,
          src,
          'Choose 1 enemy Unit with 2 or less HP to return to hand.',
          enemies(h, state, seat, s => s.currentHp <= 2),
          'BOUNCE_ENEMY_UNIT'
        );
      }
      return;

    case 'GD07-018': // GN-X III (A-Laws Type): 【Attack】Choose 1 (A-Laws) Unit; recover 1 HP.
      ask(
        h,
        state,
        seat,
        src,
        'Choose 1 (A-Laws) Unit to recover 1 HP.',
        allies(h, state, seat, s => s.traits.includes('A-Laws')),
        'GD07_HEAL_UNIT',
        { amount: 1 }
      );
      return;

    case 'GD07-036': // Gundam AGE-3 Orbital: 【During Pair･(Asuno Family) Pilot】【Attack】Deal 2 dmg to all enemy Units with <Blocker>.
      if (pilotHasTrait(u, 'Asuno Family')) {
        for (const eu of [...state.players[oppSeat].units]) {
          if (getEffectiveStats(state, oppSeat, eu).keywords.blocker) {
            dealDamageToUnit(state, oppSeat, eu.uid, 2, { isBattle: false, sourceSeat: seat, via: src });
          }
        }
      }
      return;

    case 'GD07-039': // 00 Gundam: 【Attack】Choose 1 enemy Unit; deal 1 damage.
      ask(h, state, seat, src, 'Choose 1 enemy Unit to deal 1 damage.', enemies(h, state, seat), 'DEAL_ENEMY_DAMAGE', {
        amount: 1,
      });
      return;

    case 'GD07-053': // Daughtress Neo: 【Attack】If opponent has <=3 Shields, all friendly "Daughtress" Units get AP+1 this turn.
      if (state.players[oppSeat].shields.length <= 3) {
        for (const ally of p.units) {
          if (getCardOrTokenMeta(ally.cardId).name.includes('Daughtress')) {
            buffAp(state, seat, ally, 1, 'turn', src);
          }
        }
      }
      return;

    case 'GD07-054': // Seraphim Gundam: 【Attack】Choose 1 undamaged enemy Unit; deal 1 damage.
      ask(
        h,
        state,
        seat,
        src,
        'Choose 1 undamaged enemy Unit to deal 1 damage.',
        enemies(h, state, seat, (_s, eu) => eu.damage === 0),
        'DEAL_ENEMY_DAMAGE',
        { amount: 1 }
      );
      return;

    case 'GD07-061': // Fawn Farsia: 【Attack】【Once per Turn】May exile 1 (Vagan) card from trash; if you do, ready 1 rested Resource.
      if (!u.usedAbilitiesThisTurn.includes('GD07-061-READY') && p.resources.some(r => r.rested)) {
        const vaganTrash = h.trashOptions(state, seat, d => d.traits.includes('Vagan'));
        if (vaganTrash.length > 0) {
          u.usedAbilitiesThisTurn.push('GD07-061-READY');
          ask(
            h,
            state,
            seat,
            src,
            'You may exile 1 (Vagan) card from your trash to ready 1 rested Resource.',
            vaganTrash,
            'GD07_FARSIA_EXILE',
            {},
            { min: 0 }
          );
        }
      }
      return;

    case 'GD07-062': {
      // Anavel Gato's Gelgoog: 【Attack】Mill 1; if (Zeon) Unit, AP+1 this turn.
      const milled = millCards(state, seat, 1, src);
      if (milled.some(c => {
        const d = CARDS[c.cardId];
        return d && d.type === 'UNIT' && d.traits.includes('Zeon');
      })) {
        buffAp(state, seat, u, 1, 'turn', src);
      }
      return;
    }

    case 'GD07-074': {
      // Burning Gundam: 【Attack】You may choose 1 (Special Move) Command card from trash, activate its 【Main】/【Action】, then exile it.
      const smOpts = h.trashOptions(
        state,
        seat,
        d =>
          d.type === 'COMMAND' &&
          d.traits.includes('Special Move') &&
          (d.timings.includes('Main') || d.timings.includes('Action')) &&
          canCommandTargetExist(state, seat, d.id)
      );
      if (smOpts.length > 0) {
        ask(
          h,
          state,
          seat,
          src,
          'You may choose 1 (Special Move) Command from your trash to activate and exile.',
          smOpts,
          'GD07_BURNING_TRASH_CAST',
          {},
          { min: 0 }
        );
      }
      return;
    }

    case 'GD07-087': // Hurricane Gundam: 【Attack】This Unit gets AP-4 during this turn.
      u.tempApTurn -= 4;
      logEvent(state, 'BUFF_STAT', seat, 'Hurricane Gundam got AP-4 during this turn.', {
        cardId: src,
        sourceCardId: src,
        unitUid: u.uid,
        slotIndex: u.slotIndex,
        targetSeat: seat,
        targetZone: 'unit',
        detail: 'AP-4 this turn',
        amount: -4,
      });
      return;

    default:
      return;
  }
}

export function onGd07PilotAttack(
  state: GameState,
  seat: Seat,
  u: UnitInPlay,
  pilotCardId: string,
  h: ExpansionHelpers
): void {
  const stats = getEffectiveStats(state, seat, u);

  if (pilotCardId === 'GD07-092' && stats.isLinked) {
    // Mr. Bushido: 【During Link】【Attack】May exile 1 (A-Laws)/(Superpower Bloc) card from trash -> all enemy Units AP-1 this battle.
    const opts = h.trashOptions(state, seat, d => d.traits.includes('A-Laws') || d.traits.includes('Superpower Bloc'));
    ask(
      h,
      state,
      seat,
      pilotCardId,
      'You may exile 1 (A-Laws) or (Superpower Bloc) card from trash to give all enemy Units AP-1 this battle.',
      opts,
      'GD07_BUSHIDO_EXILE',
      {},
      { min: 0 }
    );
  } else if (pilotCardId === 'GD07-095') {
    // Aina Sakhalin: 【Attack】Choose 1 enemy Unit with <Blocker> whose Lv <= this Unit; deal 2 damage.
    ask(
      h,
      state,
      seat,
      pilotCardId,
      `Choose 1 enemy <Blocker> (Lv.${stats.level} or lower) to deal 2 damage.`,
      enemies(h, state, seat, s => s.keywords.blocker && s.level <= stats.level),
      'DEAL_ENEMY_DAMAGE',
      { amount: 2 }
    );
  }
}

export function onGd07UnitDestroyed(state: GameState, seat: Seat, data: Data): void {
  const cardId = data.cardId as string;
  const wasPaired = Boolean(data.wasPaired);
  const wasLinked = Boolean(data.wasLinked);

  switch (cardId) {
    case 'GD05-024': // Gundam AGE-2 Normal (SP Ver.): Retrieve green (Earth Federation) Pilot from trash; if you do, discard 1.
      pushTrigger(state, seat, 'GD07_AGE2_SP_DESTROYED', { sourceCardId: cardId });
      return;
    case 'GD07-021': // Apsaras II: 【During Pair】【Destroyed】Look at top 3 for 1 (Southeast Asian Battlefront) Pilot.
      if (wasPaired) pushTrigger(state, seat, 'GD07_APSARAS2_LOOK', { sourceCardId: cardId });
      return;
    case 'GD07-043': // Seravee Gundam: 【Destroyed】Deal 1 damage to 1 enemy Unit AP<=5.
      pushTrigger(state, seat, 'GD07_SERAVEE_PING', { sourceCardId: cardId });
      return;
    case 'GD07-055': // Cherudim Gundam (LR): 【Destroyed】May discard 1 to draw 1 (2 if Link Unit).
      pushTrigger(state, seat, 'GD07_CHERUDIM_DESTROYED', { sourceCardId: cardId, draw: wasLinked ? 2 : 1 });
      return;
    case 'GD07-063': // Gelgoog Marine Commander Type: 【During Pair】【Destroyed】All players draw 1.
      if (wasPaired) {
        drawCards(state, seat, 1, true, cardId);
        drawCards(state, otherSeat(seat), 1, true, cardId);
      }
      return;
    case 'GD07-086': // Shining Gundam (C): 【Destroyed】Draw 1, then discard 1.
      pushTrigger(state, seat, 'GD07_SHINING_LOOT', { sourceCardId: cardId });
      return;
    default:
      return;
  }
}

export function onGd07BattleKo(state: GameState, seat: Seat, attacker: UnitInPlay): void {
  if (state.activeSeat !== seat) return;
  const p = state.players[seat];

  // GD04-090 Hallelujah Haptism: 【During Link】【Once per Turn】Look top 1; if (CB) may add to hand.
  if (
    attacker.pilot?.cardId === 'GD04-090' &&
    isUnitLinked(attacker) &&
    !attacker.usedAbilitiesThisTurn.includes('GD04-090-KO')
  ) {
    attacker.usedAbilitiesThisTurn.push('GD04-090-KO');
    pushTrigger(state, seat, 'GD07_HALLELUJAH_LOOK', { sourceCardId: 'GD04-090' });
  }

  // GD07-093 Louise Halevy: 【Once per Turn】Choose 1 (A-Laws) Unit; recover 2 HP.
  if (attacker.pilot?.cardId === 'GD07-093' && !attacker.usedAbilitiesThisTurn.includes('GD07-093-KO')) {
    attacker.usedAbilitiesThisTurn.push('GD07-093-KO');
    pushTrigger(state, seat, 'GD07_LOUISE_HEAL', { sourceCardId: 'GD07-093' });
  }

  // GD07-127 Lhasa Base: 【Once per Turn】During your turn, when a friendly (Southeast Asian Battlefront) Unit
  // destroys an enemy Unit with battle damage, that friendly Unit may recover 1 HP.
  if (
    p.base?.cardId === 'GD07-127' &&
    !p.base.usedAbilitiesThisTurn.includes('GD07-127-HEAL') &&
    unitHasTrait(attacker, 'Southeast Asian Battlefront', state, seat) &&
    attacker.damage > 0
  ) {
    p.base.usedAbilitiesThisTurn.push('GD07-127-HEAL');
    recoverUnitHp(state, seat, attacker.uid, 1, 'GD07-127');
  }
}

export function onGd07ShieldDestroyed(
  state: GameState,
  sourceSeat: Seat,
  sourceSnap: SourceUnitSnapshot,
  liveUnit: UnitInPlay | undefined,
  isBattle: boolean
): void {
  // GD05-035 Dragon Gundam: 【Once per Turn】When this Unit destroys enemy shield area card with damage,
  // choose 1 enemy Unit with 3 or less AP and deal 2 damage.
  if (sourceSnap.cardId === 'GD05-035' && !sourceSnap.usedAbilitiesThisTurn.includes('GD05-035-SHIELD')) {
    sourceSnap.usedAbilitiesThisTurn.push('GD05-035-SHIELD');
    liveUnit?.usedAbilitiesThisTurn.push('GD05-035-SHIELD');
    pushTrigger(state, sourceSeat, 'GD07_DRAGON_SHIELD_PING', { sourceCardId: 'GD05-035' });
  }

  // GD07-055 Cherudim Gundam (LR): 【When Linked】effect — when destroying enemy shield card with battle damage,
  // destroy 1 enemy Unit with 2 or more damage.
  if (isBattle && liveUnit?.cherudimShieldKillThisTurn) {
    pushTrigger(state, sourceSeat, 'GD07_CHERUDIM_SHIELD_SNIPE', { sourceCardId: 'GD07-055' });
  }
}

export function onGd07UnitHealed(state: GameState, seat: Seat, u: UnitInPlay): void {
  // GD07-003 Masurao (Trans-Am): 【Once per Turn】When this Unit recovers HP, you may set it as active.
  if (u.cardId === 'GD07-003' && u.rested && !u.usedAbilitiesThisTurn.includes('GD07-003-UNREST')) {
    u.usedAbilitiesThisTurn.push('GD07-003-UNREST');
    u.rested = false;
    logEvent(state, 'ACTIVE_UNIT', seat, 'Masurao (Trans-Am) recovered HP and set itself active!', {
      cardId: u.cardId,
      sourceCardId: u.cardId,
      unitUid: u.uid,
      slotIndex: u.slotIndex,
    });
  }

  // GD07-007 Ahead Quantum Brainwave Type (Smultron): 【During Pair】【Once per Turn】During your turn, when it recovers HP, draw 1.
  if (
    u.cardId === 'GD07-007' &&
    u.pilot !== null &&
    state.activeSeat === seat &&
    !u.usedAbilitiesThisTurn.includes('GD07-007-HEAL-DRAW')
  ) {
    u.usedAbilitiesThisTurn.push('GD07-007-HEAL-DRAW');
    drawCards(state, seat, 1, true, u.cardId);
  }
}

export function onGd07UnitDamaged(
  state: GameState,
  targetSeat: Seat,
  u: UnitInPlay,
  dealt: number,
  survived: boolean,
  isBattle: boolean,
  isEnemySource: boolean
): void {
  if (!survived) return;

  // GD07-003 Masurao (Trans-Am): 【Once per Turn】When this Unit receives 3+ damage and is not destroyed, recover 1 HP.
  if (u.cardId === 'GD07-003' && dealt >= 3 && !u.usedAbilitiesThisTurn.includes('GD07-003-SURVIVE')) {
    u.usedAbilitiesThisTurn.push('GD07-003-SURVIVE');
    recoverUnitHp(state, targetSeat, u.uid, 1, u.cardId);
  }

  // GD07-078 Gundam AGE-2 Dark Hound: 【During Pair】【Once per Turn】When it receives enemy battle damage and survives,
  // choose 1 enemy Unit Lv<=5 and rest it.
  if (
    u.cardId === 'GD07-078' &&
    u.pilot !== null &&
    isBattle &&
    isEnemySource &&
    !u.usedAbilitiesThisTurn.includes('GD07-078-COUNTER-REST')
  ) {
    u.usedAbilitiesThisTurn.push('GD07-078-COUNTER-REST');
    pushTrigger(state, targetSeat, 'GD07_DARK_HOUND_REST', { sourceCardId: u.cardId });
  }
}

export function onGd07EndStep(state: GameState, seat: Seat): void {
  const p = state.players[seat];
  // GD07-023 Gundam AGE-1 Glansa: At end of your turn, if unpaired, may choose 1 "Flit Asuno" Pilot from trash, pair it, then discard 1.
  for (const u of p.units) {
    if (
      u.cardId === 'GD07-023' &&
      u.pilot === null &&
      p.trash.some(c => {
        const d = CARDS[c.cardId];
        return d && d.type === 'PILOT' && d.name.includes('Flit Asuno');
      })
    ) {
      pushTrigger(state, seat, 'GD07_GLANSA_END_PAIR', { unitUid: u.uid, sourceCardId: u.cardId });
    }
  }
}

// ============================================================
// QUEUED TRIGGERS & PENDING CHOICE CONTINUATIONS
// ============================================================

export function handleGd07Trigger(
  state: GameState,
  seat: Seat,
  handler: string,
  data: Data,
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];

  switch (handler) {
    case 'GD07_SETSUNA_ATTACK_PING':
      ask(h, state, seat, 'GD07-098', 'Choose 1 enemy Unit to deal 1 damage.', enemies(h, state, seat), 'DEAL_ENEMY_DAMAGE', {
        amount: 1,
      });
      return true;

    case 'GD07_AGE2_SP_DESTROYED': {
      const opts = h.trashOptions(
        state,
        seat,
        d => d.type === 'PILOT' && d.color === 'Green' && d.traits.includes('Earth Federation')
      );
      ask(
        h,
        state,
        seat,
        'GD05-024',
        'Choose 1 green (Earth Federation) Pilot from your trash to add to hand (then discard 1).',
        opts,
        'GD07_TRASH_TO_HAND_THEN_DISCARD'
      );
      return true;
    }

    case 'GD07_APSARAS2_LOOK':
      h.startLookAndPick(
        state,
        seat,
        3,
        'GD07-021',
        'Apsaras II: You may add 1 (Southeast Asian Battlefront) Pilot from the top 3 to your hand.',
        d => d.type === 'PILOT' && d.traits.includes('Southeast Asian Battlefront'),
        'bottom'
      );
      return true;

    case 'GD07_SERAVEE_PING':
      ask(
        h,
        state,
        seat,
        'GD07-043',
        'Choose 1 enemy Unit with 5 or less AP to deal 1 damage.',
        enemies(h, state, seat, s => s.ap <= 5),
        'DEAL_ENEMY_DAMAGE',
        { amount: 1 }
      );
      return true;

    case 'GD07_CHERUDIM_DESTROYED':
      ask(
        h,
        state,
        seat,
        'GD07-055',
        `You may discard 1 card to draw ${data.draw as number}.`,
        h.handOptions(state, seat),
        'GD07_DISCARD_DRAW',
        { draw: data.draw as number },
        { kind: 'DISCARD_CARDS', min: 0 }
      );
      return true;

    case 'GD07_SHINING_LOOT':
      if (drawCards(state, seat, 1, true, 'GD07-086') > 0 && p.hand.length > 0 && state.winner === null) {
        ask(h, state, seat, 'GD07-086', 'Discard 1 card.', h.handOptions(state, seat), 'GD07_MANDATORY_DISCARD', {}, { kind: 'DISCARD_CARDS' });
      }
      return true;

    case 'GD07_HALLELUJAH_LOOK':
      h.startLookAndPick(
        state,
        seat,
        1,
        'GD04-090',
        'Hallelujah Haptism: You may add the top (CB) card to your hand.',
        d => d.traits.includes('CB'),
        'bottom'
      );
      return true;

    case 'GD07_LOUISE_HEAL':
      ask(
        h,
        state,
        seat,
        'GD07-093',
        'Choose 1 (A-Laws) Unit to recover 2 HP.',
        allies(h, state, seat, s => s.traits.includes('A-Laws')),
        'GD07_HEAL_UNIT',
        { amount: 2 }
      );
      return true;

    case 'GD07_DRAGON_SHIELD_PING':
      ask(
        h,
        state,
        seat,
        'GD05-035',
        'Choose 1 enemy Unit with 3 or less AP to deal 2 damage.',
        enemies(h, state, seat, s => s.ap <= 3),
        'DEAL_ENEMY_DAMAGE',
        { amount: 2 }
      );
      return true;

    case 'GD07_CHERUDIM_SHIELD_SNIPE':
      ask(
        h,
        state,
        seat,
        'GD07-055',
        'Choose 1 enemy Unit with 2 or more damage to destroy.',
        enemies(h, state, seat, (_s, eu) => eu.damage >= 2),
        'DESTROY_ENEMY_UNIT'
      );
      return true;

    case 'GD07_DARK_HOUND_REST':
      ask(
        h,
        state,
        seat,
        'GD07-078',
        'Choose 1 enemy Unit (Lv.5 or lower) to rest.',
        enemies(h, state, seat, s => s.level <= 5),
        'REST_ENEMY_UNITS'
      );
      return true;

    case 'GD07_GLANSA_END_PAIR': {
      const u = p.units.find(x => x.uid === data.unitUid);
      if (!u || u.pilot !== null) return true;
      const flits = h.trashOptions(state, seat, d => d.type === 'PILOT' && d.name.includes('Flit Asuno'));
      ask(
        h,
        state,
        seat,
        'GD07-023',
        'You may pair 1 "Flit Asuno" Pilot from your trash with Gundam AGE-1 Glansa (then discard 1).',
        flits,
        'GD07_GLANSA_PAIR_PICK',
        { unitUid: u.uid },
        { min: 0 }
      );
      return true;
    }

    default:
      return false;
  }
}

export function resolveGd07Choice(
  state: GameState,
  seat: Seat,
  handler: string,
  data: Data,
  choiceIds: string[],
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  const opp = state.players[oppSeat];
  const via = data.via as string;
  const picked = choiceIds[0];

  switch (handler) {
    case 'GD07_020_SWAP_PILOT': {
      const fromU = p.units.find(x => x.uid === data.fromUid);
      const toU = p.units.find(x => x.uid === picked);
      if (!fromU || !fromU.pilot || !toU || toU.pilot !== null) return true;
      const movedPilot = fromU.pilot;
      fromU.pilot = null;
      toU.pilot = movedPilot;
      const linked = isUnitLinked(toU);
      logEvent(
        state,
        linked ? 'LINK_ACTIVATE' : 'PILOT_PAIR',
        seat,
        `Gundam AGE-3 Normal transferred ${CARDS[movedPilot.cardId]?.name ?? 'Pilot'} onto ${getCardOrTokenMeta(toU.cardId).name}${linked ? ' — LINK UNIT!' : ''}.`,
        {
          cardId: movedPilot.cardId,
          sourceCardId: via,
          targetCardId: toU.cardId,
          unitUid: toU.uid,
          slotIndex: toU.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
        }
      );
      pushTrigger(state, seat, 'ON_UNIT_PAIRED', { unitUid: toU.uid, pilotCardId: movedPilot.cardId });
      return true;
    }

    case 'GD07_038_EXILE': {
      if (exileFromTrash(state, seat, choiceIds, via) === 0) return true;
      const u = p.units.find(x => x.uid === data.sourceUid);
      if (u) unlockActiveTargets(state, seat, u, { maxTargetLv: 4 }, via, 'Lv.4 or lower');
      return true;
    }

    case 'GD07_TRINITY_REST': {
      if (!restFriendly(state, seat, picked, via)) return true;
      ask(
        h,
        state,
        seat,
        via,
        'Choose 1 enemy Unit (Lv.5 or lower) to deal 1 damage.',
        enemies(h, state, seat, s => s.level <= 5),
        'DEAL_ENEMY_DAMAGE',
        { amount: 1 }
      );
      return true;
    }

    case 'GD07_HOKA_BREACH': {
      const u = p.units.find(x => x.uid === picked);
      if (u) grantKeyword(state, seat, u, 'Breach', 3, 'turn', via);
      if (!data.skipTrashPair) offerPairCommandFromTrash(state, seat, 'GD05-112', h);
      return true;
    }

    case 'GD07_CYCLONE_DEBUFF': {
      const eu = opp.units.find(x => x.uid === picked);
      if (eu) debuffEnemyAp(state, seat, oppSeat, eu, 2, 'turn', via);
      if (!data.skipTrashPair) offerPairCommandFromTrash(state, seat, 'GD05-121', h);
      return true;
    }

    case 'GD07_PAIR_CMD_FROM_TRASH': {
      if (!picked) return true;
      const targetU = p.units.find(x => x.uid === picked);
      const tIdx = p.trash.findIndex(c => c.cardId === via);
      if (!targetU || targetU.pilot !== null || tIdx < 0) return true;
      const [cmdCard] = p.trash.splice(tIdx, 1);
      targetU.pilot = cmdCard;
      const linked = isUnitLinked(targetU);
      const pName = CARDS[via]?.commandPilotName ?? CARDS[via]?.name ?? via;
      logEvent(
        state,
        linked ? 'LINK_ACTIVATE' : 'PILOT_PAIR',
        seat,
        `Paired ${pName} from trash with ${getCardOrTokenMeta(targetU.cardId).name}${linked ? ' — LINK UNIT!' : ''}.`,
        {
          cardId: via,
          sourceCardId: via,
          targetCardId: targetU.cardId,
          unitUid: targetU.uid,
          slotIndex: targetU.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
        }
      );
      pushTrigger(state, seat, 'ON_UNIT_PAIRED', { unitUid: targetU.uid, pilotCardId: via });
      return true;
    }

    case 'GD07_FINAL_VICTOR_MINE': {
      if (!picked) return true;
      ask(
        h,
        state,
        oppSeat,
        via,
        'The Final Victor: Choose 1 of your Units to battle.',
        allies(h, state, oppSeat),
        'GD07_FINAL_VICTOR_FOE',
        { casterSeat: seat, casterUnitUid: picked }
      );
      return true;
    }

    case 'GD07_FINAL_VICTOR_FOE': {
      if (!picked) return true;
      const casterSeat = data.casterSeat as Seat;
      h.resolveShared(state, casterSeat, 'NU_DAMAGE_BATTLE', { sourceUid: data.casterUnitUid as string }, [picked]);
      return true;
    }

    case 'GD07_REAPER_SANDERS': {
      for (const uid of choiceIds) {
        const u = p.units.find(x => x.uid === uid);
        if (u) buffAp(state, seat, u, 1, 'turn', via);
      }
      if (p.units.length >= 3) drawCards(state, seat, 1, true, via);
      return true;
    }

    case 'GD07_MULTI_AP_BUFF': {
      const amt = (data.amount as number) ?? 1;
      for (const uid of choiceIds) {
        const u = p.units.find(x => x.uid === uid);
        if (u) buffAp(state, seat, u, amt, 'turn', via);
      }
      return true;
    }

    case 'GD07_MULTI_ENEMY_DEBUFF': {
      const amt = (data.amount as number) ?? 2;
      for (const uid of choiceIds) {
        const eu = opp.units.find(x => x.uid === uid);
        if (eu) debuffEnemyAp(state, seat, oppSeat, eu, amt, 'turn', via);
      }
      return true;
    }

    case 'GD07_MULTI_ENEMY_DAMAGE': {
      const amt = (data.amount as number) ?? 1;
      for (const uid of choiceIds) {
        dealDamageToUnit(state, oppSeat, uid, amt, { isBattle: false, sourceSeat: seat, via });
      }
      return true;
    }

    case 'GD07_TRASH_TO_HAND': {
      const idx = p.trash.findIndex(c => c.uid === picked);
      if (idx < 0) return true;
      const [card] = p.trash.splice(idx, 1);
      p.hand.push(refreshHiddenUid(state, card));
      logEvent(state, 'DRAW', seat, `Retrieved ${CARDS[card.cardId].name} from trash.`, {
        cardId: card.cardId,
        sourceCardId: via,
      });
      return true;
    }

    case 'GD07_TRASH_TO_HAND_THEN_DISCARD': {
      const idx = p.trash.findIndex(c => c.uid === picked);
      if (idx < 0) return true;
      const [card] = p.trash.splice(idx, 1);
      p.hand.push(refreshHiddenUid(state, card));
      logEvent(state, 'DRAW', seat, `Retrieved ${CARDS[card.cardId].name} from trash.`, {
        cardId: card.cardId,
        sourceCardId: via,
      });
      if (p.hand.length > 0) {
        ask(h, state, seat, via, 'Discard 1 card.', h.handOptions(state, seat), 'GD07_MANDATORY_DISCARD', {}, { kind: 'DISCARD_CARDS' });
      }
      return true;
    }

    case 'GD07_BETRAYAL_OWN': {
      if (!picked) return true;
      const destroyed = destroyUnit(state, seat, picked, 'effect', seat);
      if (destroyed && opp.units.length > 0 && state.winner === null) {
        ask(
          h,
          state,
          oppSeat,
          via,
          'Betrayal: Choose 1 of your Units to destroy.',
          allies(h, state, oppSeat),
          'DESTROY_OWN_UNIT',
          { sourceSeat: seat }
        );
      }
      return true;
    }

    case 'GD07_MARIE_SHIELD': {
      const u = p.units.find(x => x.uid === picked);
      if (!u) return true;
      const red = unitHasTrait(u, 'CB', state, seat) && isUnitLinked(u) ? 3 : 2;
      u.damageReductionBattle = (u.damageReductionBattle ?? 0) + red;
      logEvent(state, 'BUFF_STAT', seat, `${getCardOrTokenMeta(u.cardId).name} reduces damage this battle by ${red}.`, {
        cardId: u.cardId,
        sourceCardId: via,
        targetCardId: u.cardId,
        unitUid: u.uid,
        slotIndex: u.slotIndex,
        targetSeat: seat,
        targetZone: 'unit',
        detail: `Battle damage -${red}`,
        via,
      });
      return true;
    }

    case 'GD07_ERUPTING_FINGER': {
      const eu = opp.units.find(x => x.uid === picked);
      if (eu) debuffEnemyAp(state, seat, oppSeat, eu, 3, 'turn', via);
      // Check if seat has an attacking (MF) Unit with "Burning Gundam" in its card name in play
      const attacker =
        state.battle && state.battle.attackerSeat === seat
          ? p.units.find(x => x.uid === state.battle!.attackerUid)
          : undefined;
      if (
        attacker &&
        unitHasTrait(attacker, 'MF', state, seat) &&
        getCardOrTokenMeta(attacker.cardId).name.includes('Burning Gundam')
      ) {
        const zeroApEnemies = enemies(h, state, seat, s => s.ap === 0);
        if (zeroApEnemies.length > 0) {
          ask(h, state, seat, via, 'Choose 1 enemy Unit with 0 AP to destroy.', zeroApEnemies, 'DESTROY_ENEMY_UNIT');
        }
      }
      return true;
    }

    case 'GD07_ANTI_FED_BOTTOM': {
      const idx = opp.trash.findIndex(c => c.uid === picked);
      if (idx < 0) return true;
      const [card] = opp.trash.splice(idx, 1);
      opp.deck.push(refreshHiddenUid(state, card));
      logEvent(state, 'UNIT_BOUNCE', seat, `Returned ${CARDS[card.cardId].name} from enemy trash to deck bottom.`, {
        cardId: card.cardId,
        sourceCardId: via,
      });
      return true;
    }

    case 'GD07_UNLOCK_ACTIVE': {
      const u = p.units.find(x => x.uid === picked);
      if (!u) return true;
      if (data.lvAtMostOwn) {
        unlockActiveTargets(state, seat, u, { lvAtMostOwn: true }, via, 'Lv. ≤ own Lv.');
      } else {
        const maxLv = (data.maxTargetLv as number) ?? 4;
        unlockActiveTargets(state, seat, u, { maxTargetLv: maxLv }, via, `Lv.${maxLv} or lower`);
      }
      return true;
    }

    case 'GD07_GRAMIS_ALLY': {
      if (!picked) return true;
      ask(
        h,
        state,
        seat,
        via,
        'Choose 1 enemy Unit to also take 2 damage.',
        enemies(h, state, seat),
        'GD07_GRAMIS_RESOLVE',
        { allyUid: picked }
      );
      return true;
    }

    case 'GD07_GRAMIS_RESOLVE': {
      if (!picked) return true;
      dealDamageToUnit(state, seat, data.allyUid as string, 2, { isBattle: false, sourceSeat: seat, via });
      dealDamageToUnit(state, oppSeat, picked, 2, { isBattle: false, sourceSeat: seat, via });
      return true;
    }

    case 'GD07_GRANT_BREACH': {
      const u = p.units.find(x => x.uid === picked);
      if (u) grantKeyword(state, seat, u, 'Breach', (data.amount as number) ?? 1, 'turn', via);
      return true;
    }

    case 'GD07_APSARAS_TOP2': {
      const top2 = data.top2 as CardInstance[];
      for (const c of top2) {
        if (c.uid === picked) p.deck.unshift(c);
        else p.deck.push(c);
      }
      logEvent(state, 'ABILITY_ACTIVATE', seat, 'Apsaras I ordered the top 2 cards of the deck.', {
        cardId: via,
        sourceCardId: via,
        unitUid: data.unitUid as string | undefined,
        slotIndex: (data.slotIndex as number | undefined) ?? 0,
        targetZone: 'unit',
        detail: 'Ordered top 2 cards',
      });
      return true;
    }

    case 'GD07_DISCARD_DRAW': {
      if (picked && discardFromHand(state, seat, picked, via)) {
        drawCards(state, seat, (data.draw as number) ?? 1, true, via);
      }
      return true;
    }

    case 'GD07_MANDATORY_DISCARD': {
      if (picked) discardFromHand(state, seat, picked, via);
      return true;
    }

    case 'GD07_DESTROY_ENEMY_PILOT': {
      const eu = opp.units.find(x => x.uid === picked);
      if (!eu || !eu.pilot) return true;
      const pil = eu.pilot;
      eu.pilot = null;
      opp.trash.push(pil);
      logEvent(state, 'UNIT_DESTROY', oppSeat, `Cobra Gundam destroyed ${CARDS[pil.cardId]?.name ?? 'Pilot'}!`, {
        cardId: pil.cardId,
        sourceCardId: via,
        targetCardId: pil.cardId,
        unitUid: eu.uid,
        slotIndex: eu.slotIndex,
        targetSeat: oppSeat,
        targetZone: 'unit',
        detail: 'Pilot destroyed',
      });
      return true;
    }

    case 'GD07_NEXT_BATTLE_REDUCE': {
      const u = p.units.find(x => x.uid === picked);
      if (u) {
        const amt = (data.amount as number) ?? 2;
        u.nextBattleDamageReductionTurn = (u.nextBattleDamageReductionTurn ?? 0) + amt;
        logEvent(state, 'BUFF_STAT', seat, `${getCardOrTokenMeta(u.cardId).name} will reduce its next battle damage by ${amt}.`, {
          cardId: u.cardId,
          sourceCardId: via,
          unitUid: u.uid,
          slotIndex: u.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
          detail: `Next battle damage -${amt}`,
          via,
        });
      }
      return true;
    }

    case 'GD07_HEAL_UNIT': {
      if (picked) recoverUnitHp(state, seat, picked, (data.amount as number) ?? 1, via);
      return true;
    }

    case 'GD07_MULTI_LOOK_PICK': {
      const topCards = data.lookedCards as CardInstance[];
      const chosen = new Set(choiceIds);
      const rest: CardInstance[] = [];
      for (const c of topCards) {
        if (chosen.has(c.uid)) {
          p.hand.push(refreshHiddenUid(state, c));
        } else {
          rest.push(c);
        }
      }
      p.deck.push(...rest);
      if (chosen.size > 0) {
        logEvent(state, 'DRAW', seat, `${CARDS[via]?.name ?? 'Effect'} added ${chosen.size} card${chosen.size > 1 ? 's' : ''} to hand.`, {
          cardId: via,
          sourceCardId: via,
          amount: chosen.size,
        });
      }
      return true;
    }

    case 'GD07_GHIRARGA_PING': {
      if (!picked) return true;
      dealDamageToUnit(state, seat, data.sourceUid as string, 1, { isBattle: false, sourceSeat: seat, via });
      dealDamageToUnit(state, oppSeat, picked, 1, { isBattle: false, sourceSeat: seat, via });
      return true;
    }

    case 'GD07_LOCKON_MARK': {
      const eu = opp.units.find(x => x.uid === picked);
      if (eu) {
        eu.nextDamageIncreaseTurn = (eu.nextDamageIncreaseTurn ?? 0) + 1;
        logEvent(state, 'BUFF_STAT', seat, `Lockon Stratos (Lyle) marked ${getCardOrTokenMeta(eu.cardId).name} (+1 next damage).`, {
          cardId: eu.cardId,
          sourceCardId: via,
          targetCardId: eu.cardId,
          unitUid: eu.uid,
          slotIndex: eu.slotIndex,
          targetSeat: oppSeat,
          targetZone: 'unit',
          detail: 'Next damage +1',
          via,
        });
      }
      return true;
    }

    case 'GD07_FARSIA_EXILE': {
      if (exileFromTrash(state, seat, choiceIds, via) > 0) {
        if (setResourcesActive(state, seat, 1) > 0) {
          logEvent(state, 'ACTIVE_UNIT', seat, 'Fawn Farsia set 1 rested Resource active!', {
            cardId: via,
            sourceCardId: via,
          });
        }
      }
      return true;
    }

    case 'GD07_BURNING_TRASH_CAST': {
      if (!picked) return true;
      const idx = p.trash.findIndex(c => c.uid === picked);
      if (idx < 0) return true;
      const card = p.trash[idx];
      const cmdId = card.cardId;
      // Exile the card immediately so its own trash-pair follow-up (e.g. Cyclone Punch / Hoka) cannot pull it back,
      // then execute its 【Main】/【Action】 effect.
      exileFromTrash(state, seat, [picked], via);
      const def = CARDS[cmdId];
      logEvent(state, 'COMMAND_PLAY', seat, `Burning Gundam fired ${def.name} from trash!`, {
        cardId: cmdId,
        sourceCardId: via,
        detail: def.summary,
      });
      // Notify Shuffle Alliance / Special Move observers (including Burning Gundam's own <Suppression>!)
      if (def.traits.includes('Special Move')) {
        p.activatedSpecialMoveThisTurn = true;
      }
      if (def.traits.includes('Shuffle Alliance')) {
        notifyShuffleAllianceCommand(state, seat, cmdId);
      }
      if (!resolveGd07Command(state, seat, cmdId, h, { skipTrashPair: true })) {
        h.resolveCommand(state, seat, cmdId);
      }
      return true;
    }

    case 'GD07_BUSHIDO_EXILE': {
      if (exileFromTrash(state, seat, choiceIds, via) === 0) return true;
      for (const eu of opp.units) {
        debuffEnemyAp(state, seat, oppSeat, eu, 1, 'battle', via);
      }
      return true;
    }

    case 'GD07_GLANSA_PAIR_PICK': {
      if (!picked) return true;
      const u = p.units.find(x => x.uid === data.unitUid);
      const idx = p.trash.findIndex(c => c.uid === picked);
      if (!u || u.pilot !== null || idx < 0) return true;
      const [pil] = p.trash.splice(idx, 1);
      u.pilot = pil;
      const linked = isUnitLinked(u);
      logEvent(
        state,
        linked ? 'LINK_ACTIVATE' : 'PILOT_PAIR',
        seat,
        `Gundam AGE-1 Glansa paired ${CARDS[pil.cardId]?.name ?? 'Flit Asuno'} from trash${linked ? ' — LINK UNIT!' : ''}.`,
        {
          cardId: pil.cardId,
          sourceCardId: via,
          targetCardId: u.cardId,
          unitUid: u.uid,
          slotIndex: u.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
        }
      );
      pushTrigger(state, seat, 'ON_UNIT_PAIRED', { unitUid: u.uid, pilotCardId: pil.cardId });
      if (p.hand.length > 0) {
        ask(h, state, seat, via, 'Discard 1 card.', h.handOptions(state, seat), 'GD07_MANDATORY_DISCARD', {}, { kind: 'DISCARD_CARDS' });
      }
      return true;
    }

    default:
      return false;
  }
}

function offerPairCommandFromTrash(state: GameState, seat: Seat, cardId: string, h: ExpansionHelpers): void {
  const p = state.players[seat];
  if (!p.trash.some(c => c.cardId === cardId)) return;
  const mfTargets = allies(h, state, seat, (s, u) => u.pilot === null && !u.cantPairPilot && s.traits.includes('MF'));
  if (mfTargets.length === 0) return;
  ask(
    h,
    state,
    seat,
    cardId,
    `You may pair ${CARDS[cardId]?.commandPilotName ?? CARDS[cardId]?.name} from your trash with a friendly (MF) Unit.`,
    mfTargets,
    'GD07_PAIR_CMD_FROM_TRASH',
    {},
    { min: 0 }
  );
}

/**
 * GD07-074 Burning Gundam: When you activate a (Shuffle Alliance) Command's 【Main】/【Action】,
 * this Unit gains <Suppression> during this turn.
 */
export function notifyShuffleAllianceCommand(state: GameState, seat: Seat, commandCardId: string): void {
  const p = state.players[seat];
  for (const u of p.units) {
    if (u.cardId === 'GD07-074') {
      grantKeyword(state, seat, u, 'Suppression', undefined, 'turn', commandCardId);
    }
  }
}

/**
 * GD07-073 Unicorn Gundam 02 Banshee Norn (Awakened):
 * Computes how many Command cards in trash must be exiled (1..5) to afford playing GD07-073 at reduced Lv/Cost.
 * TODO(GD07): Allow interactive player choice of exiling extra Commands (up to 5) even when full cost is already affordable.
 */
export function getBansheeNornExileDiscount(state: GameState, seat: Seat): number {
  const cmdCount = countTrashMatching(state, seat, c => c.type === 'COMMAND');
  return Math.min(5, cmdCount);
}

export function hasGd07TraitMatch(state: GameState, seat: Seat, unit: UnitInPlay, trait: string): boolean {
  return hasFriendlyUnitMatching(state, seat, u => unitHasTrait(u, trait, state, seat), unit.uid);
}
