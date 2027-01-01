import { CARDS } from '../data/cards.ts';
import { TOKENS } from '../data/tokens.ts';
import { onTournamentBaseDestroyed, onTournamentEffectKo, onTournamentShieldDestroyed } from './effectsTournament.ts';
import { onGd07ShieldDestroyed, onGd07UnitDamaged, onGd07UnitHealed } from './effectsGd07.ts';
import {
  getCardOrTokenMeta,
  getEffectiveStats,
  isUnitLinked,
  otherSeat,
  unitHasTrait,
} from './query.ts';
import type {
  BaseInPlay,
  CardInstance,
  GameState,
  LogEvent,
  LogEventType,
  QueuedTrigger,
  Seat,
  UnitInPlay,
} from './types.ts';

export function mintUid(state: GameState, prefix = 'c'): string {
  return `${prefix}-${state.nextUid++}`;
}

/**
 * KB Gotcha (poke-forge): Always mint a fresh UID whenever a card returns
 * from a public zone (Battle Area / Base / Trash) back to a hidden zone (Hand / Deck)
 * so historical log UIDs cannot leak hidden-zone identities in view(state, oppSeat).
 */
export function refreshHiddenUid(state: GameState, card: CardInstance): CardInstance {
  return {
    uid: mintUid(state, 'h'),
    cardId: card.cardId,
    owner: card.owner,
  };
}

export function logEvent(
  state: GameState,
  type: LogEventType,
  seat: Seat,
  message: string,
  extra?: Partial<{
    via: string;
    cardId: string;
    sourceCardId: string;
    targetCardId: string;
    unitUid: string;
    targetUid: string;
    slotIndex: number;
    targetSlotIndex: number;
    targetSeat: Seat;
    targetZone: 'unit' | 'base' | 'shield' | 'player';
    detail: string;
    amount: number;
  }>
): void {
  const ev: LogEvent = {
    seq: state.log.length + 1,
    turn: state.turn,
    seat,
    type,
    message,
    ...extra,
  };
  // Board position for announcements: any event naming a Unit in play also says which slot it is in.
  if (ev.unitUid !== undefined && ev.slotIndex === undefined) {
    for (const s of [seat, otherSeat(seat)]) {
      const u = state.players[s].units.find(x => x.uid === ev.unitUid);
      if (u) {
        ev.slotIndex = u.slotIndex;
        if (s !== seat && ev.targetSeat === undefined) ev.targetSeat = s;
        break;
      }
    }
  }
  state.log.push(ev);
}

/** Event types whose own `cardId` is the card acted on (or absent), so the acting card must be named separately. */
const SOURCE_ATTRIBUTED: ReadonlySet<LogEventType> = new Set<LogEventType>([
  'DRAW',
  'RESOURCE_ADD',
  'CARD_DISCARD',
  'EXILE',
  'ACTIVE_UNIT',
  'BUFF_STAT',
  'UNIT_RECOVER',
  'TOKEN_DEPLOY',
  'REST_UNIT',
]);

/**
 * Names the acting card on every effect event logged since `fromIndex` that does not already name one,
 * so the UI can always say WHICH card caused it (Rule 40).
 */
export function attributeEffectSource(state: GameState, fromIndex: number, sourceCardId: string | null | undefined): void {
  if (!sourceCardId) return;
  for (let i = fromIndex; i < state.log.length; i++) {
    const ev = state.log[i];
    if (!SOURCE_ATTRIBUTED.has(ev.type)) continue;
    if (ev.sourceCardId || (ev.via && CARDS[ev.via])) continue;
    ev.sourceCardId = sourceCardId;
  }
}

export function endMatch(state: GameState, winner: Seat, reason: string): void {
  if (state.winner !== null) return;
  state.winner = winner;
  state.winReason = reason;
  state.phase = 'game_over';
  state.pending = null;
  state.triggerQueue = [];
  state.battle = null;
  logEvent(state, 'MATCH_END', winner, `Player ${winner + 1} wins — ${reason}.`);
}

export function pushTrigger(
  state: GameState,
  seat: Seat,
  handler: string,
  data: Record<string, unknown>,
  front = false
): void {
  const item: QueuedTrigger = {
    id: mintUid(state, 'trg'),
    seat,
    handler,
    data,
  };
  if (front) {
    state.triggerQueue.unshift(item);
  } else {
    state.triggerQueue.push(item);
  }
}

export function drawCards(state: GameState, seat: Seat, count: number, viaEffect = false, sourceCardId?: string): number {
  const p = state.players[seat];
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (state.winner !== null) break;
    if (p.deck.length === 0) {
      endMatch(state, otherSeat(seat), `Player ${seat + 1} ran out of cards in deck`);
      break;
    }
    const card = p.deck.shift()!;
    p.hand.push(card);
    drawn += 1;
    // Q17: The moment a deck has no cards in it, that player loses the game.
    if (p.deck.length === 0) {
      endMatch(state, otherSeat(seat), `Player ${seat + 1} drew the last card of their deck`);
      break;
    }
  }
  if (drawn > 0) {
    if (viaEffect) p.drewWithEffectThisTurn = true;
    logEvent(state, 'DRAW', seat, `Player ${seat + 1} drew ${drawn} card${drawn > 1 ? 's' : ''}.`, {
      amount: drawn,
      ...(sourceCardId ? { sourceCardId } : {}),
    });
  }
  return drawn;
}

export function millCards(state: GameState, seat: Seat, count: number, sourceCardId?: string): CardInstance[] {
  const p = state.players[seat];
  const milled: CardInstance[] = [];
  for (let i = 0; i < count; i++) {
    if (state.winner !== null) break;
    if (p.deck.length === 0) {
      endMatch(state, otherSeat(seat), `Player ${seat + 1} ran out of cards in deck`);
      break;
    }
    const card = p.deck.shift()!;
    p.trash.push(card);
    milled.push(card);
    if (p.deck.length === 0) {
      endMatch(state, otherSeat(seat), `Player ${seat + 1}'s deck was depleted`);
      break;
    }
  }
  if (milled.length > 0) {
    logEvent(
      state,
      'CARD_DISCARD',
      seat,
      `Player ${seat + 1} placed ${milled.length} card${milled.length > 1 ? 's' : ''} from deck into trash.`,
      { amount: milled.length, ...(sourceCardId ? { sourceCardId } : {}) }
    );
  }
  return milled;
}

export function findFreeSlot(units: UnitInPlay[], preferred?: number): number {
  const used = new Set(units.map(u => u.slotIndex));
  if (preferred !== undefined && preferred >= 0 && preferred < 6 && !used.has(preferred)) {
    return preferred;
  }
  for (let i = 0; i < 6; i++) {
    if (!used.has(i)) return i;
  }
  return 0;
}

export function deployUnitToken(
  state: GameState,
  seat: Seat,
  tokenId: string,
  rested = false
): UnitInPlay | null {
  const p = state.players[seat];
  if (p.units.length >= 6) return null; // Q104: max 6 Units including tokens
  const tok = TOKENS[tokenId];
  if (!tok) throw new Error(`Unknown token id: ${tokenId}`);
  const unit: UnitInPlay = {
    uid: mintUid(state, 'utok'),
    cardId: tokenId,
    isToken: true,
    owner: seat,
    rested,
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
    cantPairPilot: tokenId === 'T-WIRE-ARM' || tokenId === 'T-FUNNEL',
    drawOnDestroyThisTurn: false,
  };
  p.units.push(unit);
  logEvent(
    state,
    'TOKEN_DEPLOY',
    seat,
    `Player ${seat + 1} deployed ${rested ? 'rested ' : ''}${tok.name} token (${tok.ap}/${tok.hp}).`,
    { cardId: tokenId, unitUid: unit.uid, slotIndex: unit.slotIndex, targetZone: 'unit' }
  );
  return unit;
}

export function recoverUnitHp(state: GameState, seat: Seat, unitUid: string, amount: number, sourceCardId?: string): number {
  const p = state.players[seat];
  const u = p.units.find(x => x.uid === unitUid);
  if (!u || u.damage <= 0 || amount <= 0) return 0;
  const healed = Math.min(u.damage, amount);
  u.damage -= healed;
  const meta = getCardOrTokenMeta(u.cardId);
  logEvent(state, 'UNIT_RECOVER', seat, `${meta.name} recovered ${healed} HP.`, {
    cardId: u.cardId,
    targetCardId: u.cardId,
    unitUid: u.uid,
    slotIndex: u.slotIndex,
    targetSlotIndex: u.slotIndex,
    targetSeat: seat,
    targetZone: 'unit',
    detail: `Recovered +${healed} HP`,
    ...(sourceCardId ? { sourceCardId } : {}),
    amount: healed,
  });

  // GD02-085 Four Murasame: 【During Link】【Once per Turn】During your turn, when this Unit recovers HP, if <=4 cards in hand, draw 1.
  if (
    state.activeSeat === seat &&
    u.pilot?.cardId === 'GD02-085' &&
    isUnitLinked(u) &&
    !u.usedAbilitiesThisTurn.includes('GD02-085-heal-draw') &&
    p.hand.length <= 4
  ) {
    u.usedAbilitiesThisTurn.push('GD02-085-heal-draw');
    drawCards(state, seat, 1, true, 'GD02-085');
  }

  onGd07UnitHealed(state, seat, u);

  return healed;
}

export interface SourceUnitSnapshot {
  uid: string;
  cardId: string;
  isToken: boolean;
  level: number;
  traits: string[];
  pilotCardId: string | null;
  drawOnDestroyThisTurn: boolean;
  usedAbilitiesThisTurn: string[];
}

export interface DamageContext {
  isBattle: boolean;
  sourceSeat: Seat;
  sourceUnitUid?: string;
  sourceCardId?: string;
  sourceTraits?: string[];
  sourceLevel?: number;
  sourceAp?: number;
  via?: string;
  deferDestroy?: boolean;
}

export function dealDamageToUnit(
  state: GameState,
  targetSeat: Seat,
  unitUid: string,
  rawAmount: number,
  ctx: DamageContext
): { dealt: number; destroyed: boolean } {
  const p = state.players[targetSeat];
  const u = p.units.find(x => x.uid === unitUid);
  if (!u || rawAmount <= 0) return { dealt: 0, destroyed: false };

  const stats = getEffectiveStats(state, targetSeat, u);
  let dmg = rawAmount;
  const isEnemySource = ctx.sourceSeat !== targetSeat;

  // GD06-018 Elpeo Ple's Qubeley Mk-II: Redirect battle damage to chosen friendly (Neo Zeon) Unit/Base!
  if (ctx.isBattle && u.redirectBattleDmgTo) {
    const redir = u.redirectBattleDmgTo;
    u.redirectBattleDmgTo = null;
    if (redir.kind === 'unit' && p.units.some(x => x.uid === redir.uid)) {
      return dealDamageToUnit(state, targetSeat, redir.uid, dmg, ctx);
    }
    if (redir.kind === 'base' && p.base) {
      dealDamageToShieldArea(state, targetSeat, dmg, {
        isBattle: false,
        sourceSeat: ctx.sourceSeat,
        sourceUnitUid: ctx.sourceUnitUid,
        via: 'GD06-018',
      });
      return { dealt: 0, destroyed: false };
    }
  }

  // GD06-033 ZZ Gundam: When your (AEUG) cards deal damage to enemy Units, increase damage dealt by 1.
  if (isEnemySource) {
    const srcCardId = ctx.sourceCardId ?? (ctx.via && CARDS[ctx.via] ? ctx.via : undefined);
    const srcIsAeug =
      (ctx.sourceTraits && ctx.sourceTraits.includes('AEUG')) ||
      (srcCardId ? CARDS[srcCardId]?.traits.includes('AEUG') : false);
    if (srcIsAeug) {
      const zzCount = state.players[ctx.sourceSeat].units.filter(x => x.cardId === 'GD06-033').length;
      dmg += zzCount;
    }
  }

  // ST07-012 Allelujah Haptism: During your turn, while you have a (CB) Link Unit in play,
  // this Unit can't receive battle damage from enemy Units with 3 or less AP.
  if (
    ctx.isBattle &&
    isEnemySource &&
    state.activeSeat === targetSeat &&
    u.pilot?.cardId === 'ST07-012' &&
    (ctx.sourceAp ?? 99) <= 3 &&
    p.units.some(x => unitHasTrait(x, 'CB') && isUnitLinked(x))
  ) {
    dmg = 0;
  }

  // GD01-091 Chang Wufei: During your turn, while this Unit has <Breach>, can't receive battle dmg from enemy Units AP<=3.
  if (
    ctx.isBattle &&
    isEnemySource &&
    state.activeSeat === targetSeat &&
    u.pilot?.cardId === 'GD01-091' &&
    stats.keywords.breach > 0 &&
    (ctx.sourceAp ?? 99) <= 3
  ) {
    dmg = 0;
  }

  // GD05-021 Gundam AGE-2 Double Bullet: 【Once per Turn】When receiving enemy damage while (Earth Federation) Pilot in play, reduce by 2.
  if (
    dmg > 0 &&
    isEnemySource &&
    u.cardId === 'GD05-021' &&
    !u.usedAbilitiesThisTurn.includes('GD05-021-reduce') &&
    p.units.some(x => x.pilot && CARDS[x.pilot.cardId]?.traits.includes('Earth Federation'))
  ) {
    u.usedAbilitiesThisTurn.push('GD05-021-reduce');
    dmg = Math.max(0, dmg - 2);
  }

  // GD04-098 Riddhe Marcenas (White): 【During Link】When this Unit receives effect damage from an enemy, reduce it by 2.
  if (!ctx.isBattle && isEnemySource && u.pilot?.cardId === 'GD04-098' && stats.isLinked) {
    dmg = Math.max(0, dmg - 2);
  }

  // GD05-055 Destiny Gundam: 【Once per Turn】When this Unit receives enemy battle damage, reduce it by 2.
  if (
    dmg > 0 &&
    ctx.isBattle &&
    isEnemySource &&
    u.cardId === 'GD05-055' &&
    !u.usedAbilitiesThisTurn.includes('GD05-055-reduce')
  ) {
    u.usedAbilitiesThisTurn.push('GD05-055-reduce');
    dmg = Math.max(0, dmg - 2);
  }

  // GD06-093 Anavel Gato: 【Attack】During this battle, when this Unit receives battle damage from an enemy Unit Lv <= this Unit, reduce by 2.
  if (
    ctx.isBattle &&
    isEnemySource &&
    u.pilot?.cardId === 'GD06-093' &&
    state.battle?.attackerUid === u.uid &&
    (ctx.sourceLevel ?? 99) <= stats.level
  ) {
    dmg = Math.max(0, dmg - 2);
  }

  // GD07-102 Lockon Stratos (Lyle): increase next damage this Unit receives this turn by 1.
  if ((u.nextDamageIncreaseTurn ?? 0) > 0) {
    dmg += u.nextDamageIncreaseTurn!;
    u.nextDamageIncreaseTurn = 0;
  }

  // GD07-027 Dreissen: can't receive battle damage from enemy Units with 2 or less AP.
  if (ctx.isBattle && isEnemySource && u.cardId === 'GD07-027' && (ctx.sourceAp ?? 99) <= 2) {
    dmg = 0;
  }

  // GD07-033 Gouf Flight Type: during your turn, can't receive battle damage from enemy <Blocker> Units Lv<=4.
  if (
    ctx.isBattle &&
    isEnemySource &&
    state.activeSeat === targetSeat &&
    u.cardId === 'GD07-033' &&
    (ctx.sourceLevel ?? 99) <= 4 &&
    ctx.sourceUnitUid
  ) {
    const srcU = state.players[ctx.sourceSeat].units.find(x => x.uid === ctx.sourceUnitUid);
    if (srcU && getEffectiveStats(state, ctx.sourceSeat, srcU).keywords.blocker) {
      dmg = 0;
    }
  }

  // GD07-097 Norris Packard: during your turn, while (Southeast Asian Battlefront) Unit, can't receive battle dmg from enemies Lv<=3.
  if (
    ctx.isBattle &&
    isEnemySource &&
    state.activeSeat === targetSeat &&
    u.pilot?.cardId === 'GD07-097' &&
    stats.traits.includes('Southeast Asian Battlefront') &&
    (ctx.sourceLevel ?? 99) <= 3
  ) {
    dmg = 0;
  }

  // GD07-065 Xamdrag: during your turn, reduce battle damage this Unit receives by 1.
  if (dmg > 0 && ctx.isBattle && state.activeSeat === targetSeat && u.cardId === 'GD07-065') {
    dmg = Math.max(0, dmg - 1);
  }

  // GD07-020 AGE-3 Normal / GD07-064 Cherudim U: reduce next battle damage received this turn.
  if (dmg > 0 && ctx.isBattle && (u.nextBattleDamageReductionTurn ?? 0) > 0) {
    const red = Math.min(dmg, u.nextBattleDamageReductionTurn!);
    dmg -= red;
    u.nextBattleDamageReductionTurn = 0;
  }

  // GD04-093 Rey Za Burrel: reduce next damage received this turn by 2.
  if (dmg > 0 && u.damageReductionNextTurn > 0) {
    const red = Math.min(dmg, u.damageReductionNextTurn);
    dmg -= red;
    u.damageReductionNextTurn = 0;
  }
  // GD05-018 Calibarn (turn dmg reduction) & GD05-022 Schwarzette (battle dmg reduction)
  if (dmg > 0 && isEnemySource && (u.damageReductionTurn ?? 0) > 0) {
    dmg = Math.max(0, dmg - (u.damageReductionTurn ?? 0));
  }
  if (dmg > 0 && isEnemySource && (u.damageReductionBattle ?? 0) > 0) {
    dmg = Math.max(0, dmg - (u.damageReductionBattle ?? 0));
  }

  if (!ctx.isBattle && isEnemySource) {
    if (u.cardId === 'GD04-068') dmg = Math.max(0, dmg - 3);
    // GD05-123: on the opponent's turn, (Orb) Units ignore enemy effect damage of 2 or less.
    if (dmg <= 2 && state.activeSeat !== targetSeat && p.base?.cardId === 'GD05-123' && stats.traits.includes('Orb')) dmg = 0;
  }

  const viaDef = ctx.via && CARDS[ctx.via] ? CARDS[ctx.via] : null;
  const viaPrefix = viaDef ? `${viaDef.name} → ` : '';

  if (dmg <= 0) {
    logEvent(state, 'DAMAGE_UNIT', targetSeat, `${viaPrefix}${stats.name} prevented all incoming damage.`, {
      cardId: u.cardId,
      sourceCardId: viaDef?.id ?? ctx.sourceCardId,
      targetCardId: u.cardId,
      unitUid: u.uid,
      slotIndex: u.slotIndex,
      targetSlotIndex: u.slotIndex,
      targetSeat,
      targetZone: 'unit',
      detail: 'Damage prevented (0)',
      amount: 0,
      via: ctx.via,
    });
    return { dealt: 0, destroyed: false };
  }

  u.damage += dmg;
  const hpLeft = Math.max(0, stats.maxHp - u.damage);
  logEvent(
    state,
    'DAMAGE_UNIT',
    targetSeat,
    `${viaPrefix}${stats.name} took ${dmg} ${ctx.isBattle ? 'battle ' : ''}damage (${hpLeft}/${stats.maxHp} HP left).`,
    {
      cardId: u.cardId,
      sourceCardId: viaDef?.id ?? ctx.sourceCardId,
      targetCardId: u.cardId,
      unitUid: u.uid,
      slotIndex: u.slotIndex,
      targetSlotIndex: u.slotIndex,
      targetSeat,
      targetZone: 'unit',
      detail: `${dmg} ${ctx.isBattle ? 'battle ' : ''}dmg (${hpLeft}/${stats.maxHp} HP)`,
      amount: dmg,
      via: ctx.via,
    }
  );

  // GD05-050 Gundam Exia Repair & GD04-054 Gundam Virtue (Trans-Am): battle-damage instant destroy!
  let forceDestroy = false;
  if (ctx.isBattle && isEnemySource) {
    const srcCardId =
      ctx.sourceCardId ??
      (ctx.sourceUnitUid ? state.players[ctx.sourceSeat].units.find(x => x.uid === ctx.sourceUnitUid)?.cardId : undefined);
    if (srcCardId === 'GD05-050' && stats.level <= 4 && !u.pilot) {
      forceDestroy = true;
    }
    if (srcCardId === 'GD04-054') {
      forceDestroy = true;
    }
  }

  // GD04-018 Gundam Pharact: 【Once per Turn】During your turn, when another (Academy) Unit receives enemy damage, place 1 EX Resource.
  if (isEnemySource && state.activeSeat === targetSeat && stats.traits.includes('Academy')) {
    for (const ally of p.units) {
      if (
        ally.uid !== u.uid &&
        ally.cardId === 'GD04-018' &&
        !ally.usedAbilitiesThisTurn.includes('GD04-018-ex')
      ) {
        ally.usedAbilitiesThisTurn.push('GD04-018-ex');
        pushTrigger(state, targetSeat, 'GD04_018_PLACE_EX', {});
      }
    }
  }

  const lethal = forceDestroy || u.damage >= stats.maxHp;
  if (!lethal) {
    onGd07UnitDamaged(state, targetSeat, u, dmg, true, ctx.isBattle, isEnemySource);
  }
  if (lethal && !ctx.deferDestroy) {
    const srcTraits = ctx.sourceTraits ?? CARDS[ctx.sourceCardId ?? ctx.via ?? '']?.traits;
    destroyUnit(state, targetSeat, u.uid, ctx.isBattle ? 'battle' : 'effect', ctx.sourceSeat, srcTraits);
    if (!ctx.isBattle && isEnemySource) onTournamentEffectKo(state, targetSeat);
  }
  return { dealt: dmg, destroyed: lethal };
}

export function destroyUnit(
  state: GameState,
  seat: Seat,
  unitUid: string,
  cause: 'battle' | 'effect' | 'scrap',
  sourceSeat?: Seat,
  sourceTraits?: string[]
): UnitInPlay | null {
  const p = state.players[seat];
  const idx = p.units.findIndex(u => u.uid === unitUid);
  if (idx < 0) return null;
  const [u] = p.units.splice(idx, 1);
  const meta = getCardOrTokenMeta(u.cardId);
  const wasLinked = isUnitLinked(u);
  const wasPaired = u.pilot !== null;
  const pilotCard = u.pilot;

  // Move Unit + paired Pilot to Trash (Q41; tokens cease to exist)
  if (!u.isToken) {
    p.trash.push({ uid: u.uid, cardId: u.cardId, owner: u.owner });
  }
  if (pilotCard) {
    p.trash.push({ uid: pilotCard.uid, cardId: pilotCard.cardId, owner: pilotCard.owner });
  }

  logEvent(
    state,
    'UNIT_DESTROY',
    seat,
    cause === 'scrap'
      ? `${meta.name} was scrapped to make room in the Battle Area.`
      : `${meta.name} was destroyed${cause === 'battle' ? ' in battle' : ' by card effect'}.`,
    {
      cardId: u.cardId,
      targetCardId: u.cardId,
      unitUid: u.uid,
      slotIndex: u.slotIndex,
      targetSlotIndex: u.slotIndex,
      targetSeat: seat,
      targetZone: 'unit',
      detail: cause === 'scrap' ? 'Scrapped' : cause === 'battle' ? 'Destroyed in battle' : 'Destroyed by effect',
    }
  );

  // Q27: Scrapping a Unit to deploy a 7th Unit is NOT treated as being destroyed!
  if (cause === 'effect' && sourceSeat === seat && sourceTraits?.includes('Neo Zeon')) p.neoZeonSacrificeThisTurn = true;
  if (cause !== 'scrap') {
    pushTrigger(state, seat, 'ON_UNIT_DESTROYED', {
      cardId: u.cardId,
      unitUid: u.uid,
      wasLinked,
      wasPaired,
      pilotCardId: pilotCard?.cardId ?? null,
      pilotUid: pilotCard?.uid ?? null,
      cause,
      sourceSeat: sourceSeat ?? otherSeat(seat),
      sourceTraits: sourceTraits ?? [],
      unitTraits: meta.traits,
    });
  }

  return u;
}

export function bounceUnitToHand(state: GameState, seat: Seat, unitUid: string, via?: string): boolean {
  const p = state.players[seat];
  const idx = p.units.findIndex(u => u.uid === unitUid);
  if (idx < 0) return false;
  const [u] = p.units.splice(idx, 1);
  const meta = getCardOrTokenMeta(u.cardId);

  // Q41: Paired Pilot moves to the same location as the Unit; refresh hidden UIDs!
  if (!u.isToken) {
    p.hand.push(refreshHiddenUid(state, { uid: u.uid, cardId: u.cardId, owner: u.owner }));
  }
  if (u.pilot) {
    p.hand.push(refreshHiddenUid(state, u.pilot));
  }
  const viaDef = via && CARDS[via] ? CARDS[via] : null;
  logEvent(
    state,
    'UNIT_BOUNCE',
    seat,
    `${viaDef ? `${viaDef.name} → ` : ''}${meta.name} returned to Player ${seat + 1}'s hand.`,
    {
      cardId: u.cardId,
      sourceCardId: viaDef?.id,
      targetCardId: u.cardId,
      unitUid: u.uid,
      slotIndex: u.slotIndex,
      targetSlotIndex: u.slotIndex,
      targetSeat: seat,
      targetZone: 'unit',
      detail: 'Returned to hand',
      via,
    }
  );
  return true;
}

export function returnUnitToDeckBottom(state: GameState, seat: Seat, unitUid: string, via?: string): boolean {
  const p = state.players[seat];
  const idx = p.units.findIndex(u => u.uid === unitUid);
  if (idx < 0) return false;
  const [u] = p.units.splice(idx, 1);
  const meta = getCardOrTokenMeta(u.cardId);

  if (!u.isToken) {
    p.deck.push(refreshHiddenUid(state, { uid: u.uid, cardId: u.cardId, owner: u.owner }));
  }
  if (u.pilot) {
    p.deck.push(refreshHiddenUid(state, u.pilot));
  }
  const viaDef = via && CARDS[via] ? CARDS[via] : null;
  logEvent(
    state,
    'UNIT_BOUNCE',
    seat,
    `${viaDef ? `${viaDef.name} → ` : ''}${meta.name} returned to the bottom of Player ${seat + 1}'s deck.`,
    {
      cardId: u.cardId,
      sourceCardId: viaDef?.id,
      targetCardId: u.cardId,
      unitUid: u.uid,
      slotIndex: u.slotIndex,
      targetSlotIndex: u.slotIndex,
      targetSeat: seat,
      targetZone: 'unit',
      detail: 'Returned to deck bottom',
      via,
    }
  );
  return true;
}

export function destroyBase(state: GameState, seat: Seat, cause: 'battle' | 'effect' | 'replace'): BaseInPlay | null {
  const p = state.players[seat];
  if (!p.base) return null;
  const b = p.base;
  p.base = null;
  const meta = getCardOrTokenMeta(b.cardId);
  if (!b.isToken) {
    p.trash.push({ uid: b.uid, cardId: b.cardId, owner: b.owner });
  }
  logEvent(
    state,
    'BASE_DESTROY',
    seat,
    cause === 'replace' ? `${meta.name} was replaced and sent to trash.` : `${meta.name} was destroyed!`,
    { cardId: b.cardId, targetCardId: b.cardId, unitUid: b.uid, targetSeat: seat, targetZone: 'base' }
  );

  // Q29: Replacing a Base is NOT treated as being destroyed
  if (cause !== 'replace' && b.cardId === 'GD02-127') {
    // Freeden: 【Destroyed】Place the top 2 cards of your deck into your trash.
    millCards(state, seat, 2, b.cardId);
  }
  if (cause !== 'replace') onTournamentBaseDestroyed(state, seat, b.cardId);
  return b;
}

export function dealDamageToShieldArea(
  state: GameState,
  targetSeat: Seat,
  amount: number,
  opts: {
    isBattle: boolean;
    isSuppression?: boolean;
    sourceSeat: Seat;
    sourceUnitUid?: string;
    sourceUnitSnapshot?: SourceUnitSnapshot;
    via?: string;
  }
): { brokeShieldCard: boolean } {
  if (state.winner !== null) return { brokeShieldCard: false };
  const target = state.players[targetSeat];
  const liveSourceUnit = opts.sourceUnitUid
    ? state.players[opts.sourceSeat].units.find(u => u.uid === opts.sourceUnitUid)
    : undefined;
  const sourceSnap: SourceUnitSnapshot | null =
    opts.sourceUnitSnapshot ??
    (liveSourceUnit
      ? {
          uid: liveSourceUnit.uid,
          cardId: liveSourceUnit.cardId,
          isToken: liveSourceUnit.isToken,
          level: getEffectiveStats(state, opts.sourceSeat, liveSourceUnit).level,
          traits: getEffectiveStats(state, opts.sourceSeat, liveSourceUnit).traits,
          pilotCardId: liveSourceUnit.pilot?.cardId ?? null,
          drawOnDestroyThisTurn: liveSourceUnit.drawOnDestroyThisTurn,
          usedAbilitiesThisTurn: liveSourceUnit.usedAbilitiesThisTurn,
        }
      : null);

  // 1. Check Base first (Q32, Q37)
  if (target.base) {
    // ST07-015 Ptolemaios: While a rested friendly (CB) Unit is in play, this Base can't receive damage from enemy Units Lv<=3 (other than tokens).
    if (
      target.base.cardId === 'ST07-015' &&
      sourceSnap &&
      !sourceSnap.isToken &&
      sourceSnap.level <= 3 &&
      target.units.some(u => u.rested && unitHasTrait(u, 'CB'))
    ) {
      logEvent(state, 'DAMAGE_BASE', targetSeat, `Ptolemaios blocked damage from Lv.${sourceSnap.level} Unit.`, {
        cardId: target.base.cardId,
        targetCardId: target.base.cardId,
        targetSeat,
        targetZone: 'base',
        amount: 0,
        via: opts.via,
      });
      return { brokeShieldCard: false };
    }

    // GD02-129: this Base can't receive enemy effect damage.
    if (target.base.cardId === 'GD02-129' && !opts.isBattle && opts.sourceSeat !== targetSeat) {
      logEvent(state, 'DAMAGE_BASE', targetSeat, `${CARDS['GD02-129'].name} ignored effect damage.`, {
        cardId: target.base.cardId,
        targetCardId: target.base.cardId,
        targetSeat,
        targetZone: 'base',
        amount: 0,
        via: opts.via,
      });
      return { brokeShieldCard: false };
    }

    if (amount <= 0) return { brokeShieldCard: false };
    const bMeta = getCardOrTokenMeta(target.base.cardId);
    target.base.damage += amount;
    logEvent(
      state,
      'DAMAGE_BASE',
      targetSeat,
      `${bMeta.name} took ${amount} damage (${Math.max(0, bMeta.hp - target.base.damage)}/${bMeta.hp} HP left).`,
      { cardId: target.base.cardId, targetCardId: target.base.cardId, targetSeat, targetZone: 'base', amount, via: opts.via }
    );
    // GD06-125 Argama (Red): 【Once per Turn】When this Base receives battle damage while rested (AEUG) Unit in play, deal 1 dmg to 1 enemy Unit.
    if (
      opts.isBattle &&
      target.base.cardId === 'GD06-125' &&
      !target.base.usedAbilitiesThisTurn.includes('GD06-125-retaliate') &&
      target.units.some(u => u.rested && unitHasTrait(u, 'AEUG'))
    ) {
      target.base.usedAbilitiesThisTurn.push('GD06-125-retaliate');
      pushTrigger(state, targetSeat, 'GD06_125_RETALIATE', {});
    }
    if (target.base.damage >= bMeta.hp) {
      destroyBase(state, targetSeat, opts.isBattle ? 'battle' : 'effect');
      queueShieldCardDestroyedTriggers(state, opts.sourceSeat, sourceSnap, liveSourceUnit, opts.isBattle);
      return { brokeShieldCard: true };
    }
    return { brokeShieldCard: false };
  }

  // 2. Check Shields (Q32, Q35, Q165-Q167)
  if (target.shields.length > 0) {
    if (amount <= 0) return { brokeShieldCard: false }; // Q35: 0 AP cannot break a 1 HP Shield
    const count = opts.isBattle && opts.isSuppression && target.shields.length >= 2 ? 2 : 1;
    const broken = target.shields.splice(0, count);

    for (const sh of broken) {
      const def = CARDS[sh.cardId];
      logEvent(
        state,
        'SHIELD_BREAK',
        targetSeat,
        `Player ${targetSeat + 1}'s Shield was destroyed — revealed ${def?.name ?? sh.cardId}!`,
        { cardId: sh.cardId, targetCardId: sh.cardId, targetSeat, targetZone: 'shield', via: opts.via }
      );
    }

    // Queue Burst checks with priority (Q110: Burst gets priority!)
    for (let i = broken.length - 1; i >= 0; i--) {
      const sh = broken[i];
      const def = CARDS[sh.cardId];
      if (def && def.timings.includes('Burst')) {
        pushTrigger(
          state,
          targetSeat,
          'CHECK_BURST',
          { cardUid: sh.uid, cardId: sh.cardId, owner: sh.owner },
          true
        );
      } else {
        target.trash.push(sh);
      }
    }

    queueShieldCardDestroyedTriggers(state, opts.sourceSeat, sourceSnap, liveSourceUnit, opts.isBattle);
    return { brokeShieldCard: true };
  }

  // 3. Direct attack to Player with 0 Base and 0 Shields (Q32, Q54)
  if (opts.isBattle && amount >= 1) {
    endMatch(state, opts.sourceSeat, 'Direct battle damage dealt with no Shields remaining');
  }
  return { brokeShieldCard: false };
}

function queueShieldCardDestroyedTriggers(
  state: GameState,
  sourceSeat: Seat,
  sourceSnap: SourceUnitSnapshot | null,
  liveSourceUnit: UnitInPlay | undefined,
  isBattle: boolean
): void {
  if (!sourceSnap) return;
  const p = state.players[sourceSeat];
  onTournamentShieldDestroyed(state, sourceSeat, sourceSnap, liveSourceUnit, isBattle);
  onGd07ShieldDestroyed(state, sourceSeat, sourceSnap, liveSourceUnit, isBattle);

  // ST03-001 Sinanju: During your turn, when this Unit destroys an enemy shield area card with battle damage, deal 2 damage to 1 enemy Unit.
  if (isBattle && state.activeSeat === sourceSeat && sourceSnap.cardId === 'ST03-001') {
    pushTrigger(state, sourceSeat, 'SINANJU_SHIELD_PING', { sourceUid: sourceSnap.uid });
  }

  // GD05-098 Heero Yuy (White Pilot): When this Unit destroys an enemy shield area card with damage, 1 enemy Unit gets AP-2.
  if (sourceSnap.pilotCardId === 'GD05-098') {
    pushTrigger(state, sourceSeat, 'HEERO_WHITE_DEBUFF', { sourceUid: sourceSnap.uid });
  }

  // GD05-002 Strike Freedom buff: draw 1 when destroying an enemy card with battle damage this turn
  if (isBattle && sourceSnap.drawOnDestroyThisTurn) {
    drawCards(state, sourceSeat, 1, true);
  }

  // GD06-002 Infinite Justice Gundam: Once per turn during your turn when destroying enemy card with battle damage, recover 3 HP to an Orb Unit.
  if (
    isBattle &&
    state.activeSeat === sourceSeat &&
    sourceSnap.cardId === 'GD06-002' &&
    !sourceSnap.usedAbilitiesThisTurn.includes('GD06-002-heal')
  ) {
    liveSourceUnit?.usedAbilitiesThisTurn.push('GD06-002-heal');
    pushTrigger(state, sourceSeat, 'INF_JUSTICE_HEAL', { sourceUid: sourceSnap.uid });
  }

  // GD02-001 Psycho Gundam: During Pair (Cyber-Newtype Pilot), when one of your (Titans) Units destroys an enemy shield area card with damage, recover 2 HP.
  if (sourceSnap.traits.includes('Titans')) {
    for (const u of p.units) {
      if (u.cardId === 'GD02-001' && u.pilot && CARDS[u.pilot.cardId]?.traits.includes('Cyber-Newtype')) {
        recoverUnitHp(state, sourceSeat, u.uid, 2);
      }
    }
  }

  // GD03-049 Gundam Exia (Trans-Am): When destroying enemy shield area card with battle dmg & >=10 (CB) cards in trash, destroy lowest-HP enemy Unit!
  if (isBattle && sourceSnap.cardId === 'GD03-049') {
    const cbCount = p.trash.filter(c => CARDS[c.cardId]?.traits.includes('CB')).length;
    if (cbCount >= 10) {
      pushTrigger(state, sourceSeat, 'GD03_049_SHIELD_KILL', {});
    }
  }

  // GD06-089 McGillis Fareed (Red): 【During Link】When destroying enemy shield area card with battle dmg, 1 (Gjallarhorn) Unit may attack active Lv<=5 enemy Unit this turn!
  if (isBattle && sourceSnap.pilotCardId === 'GD06-089' && liveSourceUnit && isUnitLinked(liveSourceUnit)) {
    pushTrigger(state, sourceSeat, 'GD06_089_ACTIVE_UNLOCK', {});
  }
}

export interface UnitCombatSideForecast {
  uid: string;
  cardId: string;
  name: string;
  pilotCardId: string | null;
  pilotName: string | null;
  isLinked: boolean;
  level: number;
  ap: number;
  maxHp: number;
  currentHp: number;
  afterHp: number;
  damageTaken: number;
  destroyed: boolean;
  instantDestroyed: boolean;
  keywords: string[];
}

export interface UnitCombatForecast {
  attacker: UnitCombatSideForecast;
  defender: UnitCombatSideForecast;
  firstStrikePreventedCounter: boolean;
  breachDamage: number;
  enemyHasActiveBlocker: boolean;
  enemyHasOpenActionResources: boolean;
  notes: string[];
}

function formatCombatKeywords(stats: ReturnType<typeof getEffectiveStats>, u: UnitInPlay): string[] {
  const out: string[] = [];
  if (stats.keywords.firstStrike) out.push('First Strike');
  if (stats.keywords.highManeuver) out.push('High-Maneuver');
  if (stats.keywords.breach > 0) out.push(`Breach ${stats.keywords.breach}`);
  if (stats.keywords.repair > 0) out.push(`Repair ${stats.keywords.repair}`);
  if (stats.keywords.blocker) out.push('Blocker');
  if (stats.keywords.suppression) out.push('Suppression');
  const dmgRed = (u.damageReductionNextTurn ?? 0) + (u.damageReductionTurn ?? 0) + (u.damageReductionBattle ?? 0);
  if (dmgRed > 0) out.push(`Shield -${dmgRed}`);
  return out;
}

/**
 * Pure non-mutating forecast of a Unit-vs-Unit battle using the exact damage rules
 * from `dealDamageToUnit` (First Strike, damage reductions, ZZ AEUG bonus, Exia Repair /
 * Virtue Trans-Am instant KO, Breach, and deterministic self-AP Attack triggers).
 */
export function previewUnitCombat(
  state: GameState,
  attackerSeat: Seat,
  attackerUid: string,
  defenderUid: string
): UnitCombatForecast | null {
  const defenderSeat = otherSeat(attackerSeat);
  const att = state.players[attackerSeat].units.find(u => u.uid === attackerUid);
  const def = state.players[defenderSeat].units.find(u => u.uid === defenderUid);
  if (!att || !def) return null;

  const attBase = getEffectiveStats(state, attackerSeat, att);
  const defBase = getEffectiveStats(state, defenderSeat, def);
  const notes: string[] = [];

  // Deterministic self-AP Attack triggers that immediately modify the attacker's AP before Damage Step
  let attBonusAp = 0;
  if (att.cardId === 'ST03-008') attBonusAp += 2; // Zaku II: Attack AP+2
  if (att.cardId === 'GD05-068' && attBase.isLinked) attBonusAp += 2; // Shining Gundam (Super Mode): During Link Attack AP+2
  if (att.pilot?.cardId === 'ST03-011') attBonusAp += 1; // Char Aznable: Attack AP+1
  if (att.pilot?.cardId === 'ST07-009') attBonusAp += 1; // Setsuna F. Seiei: Attack AP+1

  const attAp = attBase.ap + attBonusAp;
  const defAp = defBase.ap;
  const attHasHighManeuver = attBase.keywords.highManeuver || (att.pilot?.cardId === 'ST03-011' && attBase.isLinked);

  if (attBonusAp > 0) {
    notes.push(`${attBase.name} gains +${attBonusAp} AP on attack declaration.`);
  }

  const computeHit = (
    srcSeat: Seat,
    srcU: UnitInPlay,
    srcStats: ReturnType<typeof getEffectiveStats>,
    srcAp: number,
    tgtSeat: Seat,
    tgtU: UnitInPlay,
    tgtStats: ReturnType<typeof getEffectiveStats>,
    isTargetAttacker: boolean
  ): { dmg: number; instantKo: boolean; note?: string } => {
    if (srcAp <= 0) return { dmg: 0, instantKo: false };
    let dmg = srcAp;
    const tgtPlayer = state.players[tgtSeat];

    // GD06-033 ZZ Gundam: AEUG cards deal +1 damage to enemy Units
    if (srcStats.traits.includes('AEUG')) {
      const zzCount = state.players[srcSeat].units.filter(x => x.cardId === 'GD06-033').length;
      if (zzCount > 0) dmg += zzCount;
    }

    // ST07-012 Allelujah Haptism: during your turn with CB Link Unit, can't take battle dmg from AP<=3
    if (
      state.activeSeat === tgtSeat &&
      tgtU.pilot?.cardId === 'ST07-012' &&
      srcAp <= 3 &&
      tgtPlayer.units.some(x => unitHasTrait(x, 'CB', state, tgtSeat) && isUnitLinked(x))
    ) {
      return { dmg: 0, instantKo: false, note: `${tgtStats.name} prevents battle damage from AP≤3 units (Allelujah).` };
    }

    // GD01-091 Chang Wufei: during your turn while unit has <Breach>, can't take battle dmg from AP<=3
    if (
      state.activeSeat === tgtSeat &&
      tgtU.pilot?.cardId === 'GD01-091' &&
      tgtStats.keywords.breach > 0 &&
      srcAp <= 3
    ) {
      return { dmg: 0, instantKo: false, note: `${tgtStats.name} prevents battle damage from AP≤3 units (Chang Wufei).` };
    }

    // GD05-021 AGE-2 Double Bullet OPT -2 dmg while EF Pilot in play
    if (
      dmg > 0 &&
      tgtU.cardId === 'GD05-021' &&
      !tgtU.usedAbilitiesThisTurn.includes('GD05-021-reduce') &&
      tgtPlayer.units.some(x => x.pilot && CARDS[x.pilot.cardId]?.traits.includes('Earth Federation'))
    ) {
      dmg = Math.max(0, dmg - 2);
    }

    // GD05-055 Destiny Gundam OPT -2 enemy battle dmg
    if (dmg > 0 && tgtU.cardId === 'GD05-055' && !tgtU.usedAbilitiesThisTurn.includes('GD05-055-reduce')) {
      dmg = Math.max(0, dmg - 2);
    }

    // GD06-093 Anavel Gato: when attacking vs Lv <= this Unit, reduce battle dmg by 2
    if (dmg > 0 && isTargetAttacker && tgtU.pilot?.cardId === 'GD06-093' && srcStats.level <= tgtStats.level) {
      dmg = Math.max(0, dmg - 2);
    }

    // Temporary damage reduction shields (Rey Za Burrel, Calibarn, Schwarzette)
    if (dmg > 0 && (tgtU.damageReductionNextTurn ?? 0) > 0) {
      dmg = Math.max(0, dmg - tgtU.damageReductionNextTurn);
    }
    if (dmg > 0 && (tgtU.damageReductionTurn ?? 0) > 0) {
      dmg = Math.max(0, dmg - (tgtU.damageReductionTurn ?? 0));
    }
    if (dmg > 0 && (tgtU.damageReductionBattle ?? 0) > 0) {
      dmg = Math.max(0, dmg - (tgtU.damageReductionBattle ?? 0));
    }

    let instantKo = false;
    let note: string | undefined;
    if (dmg > 0) {
      if (srcU.cardId === 'GD05-050' && tgtStats.level <= 4 && !tgtU.pilot) {
        instantKo = true;
        note = `${srcStats.name} destroys unpaired Lv.4 or lower units on battle damage!`;
      } else if (srcU.cardId === 'GD04-054') {
        instantKo = true;
        note = `${srcStats.name} destroys any enemy Unit it damages in battle!`;
      }
    }

    return { dmg, instantKo, note };
  };

  // Step 1: Attacker hits Defender
  const hitOnDef = computeHit(attackerSeat, att, attBase, attAp, defenderSeat, def, defBase, false);
  if (hitOnDef.note) notes.push(hitOnDef.note);
  const defAfterHp = Math.max(0, defBase.currentHp - hitOnDef.dmg);
  const defDestroyed = defAfterHp <= 0 || hitOnDef.instantKo;

  // Step 2: Defender counter-attacks Attacker (skipped if Attacker has <First Strike> and destroyed Defender!)
  const firstStrikePreventedCounter = attBase.keywords.firstStrike && defDestroyed;
  let attDamageTaken = 0;
  let attInstantKo = false;
  if (firstStrikePreventedCounter) {
    notes.push('<First Strike> destroys the enemy first — your mecha takes 0 counter-damage!');
  } else {
    const hitOnAtt = computeHit(defenderSeat, def, defBase, defAp, attackerSeat, att, attBase, true);
    attDamageTaken = hitOnAtt.dmg;
    attInstantKo = hitOnAtt.instantKo;
    if (hitOnAtt.note) notes.push(hitOnAtt.note);
  }

  const attAfterHp = Math.max(0, attBase.currentHp - attDamageTaken);
  const attDestroyed = attAfterHp <= 0 || attInstantKo;

  const breachDamage = defDestroyed && attBase.keywords.breach > 0 ? attBase.keywords.breach : 0;
  if (breachDamage > 0) {
    notes.push(`<Breach ${breachDamage}> will deal ${breachDamage} damage to the enemy Shield Area on KO!`);
  }

  const enemyHasActiveBlocker =
    !attHasHighManeuver &&
    state.players[defenderSeat].units.some(
      u => u.uid !== def.uid && !u.rested && getEffectiveStats(state, defenderSeat, u).keywords.blocker
    );
  const enemyHasOpenActionResources =
    state.players[defenderSeat].hand.length > 0 && state.players[defenderSeat].resources.some(r => !r.rested);

  const attKeywords = formatCombatKeywords(attBase, att);
  if (attHasHighManeuver && !attKeywords.includes('High-Maneuver')) attKeywords.push('High-Maneuver');

  return {
    attacker: {
      uid: att.uid,
      cardId: att.cardId,
      name: attBase.name,
      pilotCardId: att.pilot?.cardId ?? null,
      pilotName: att.pilot ? CARDS[att.pilot.cardId]?.name ?? null : null,
      isLinked: attBase.isLinked,
      level: attBase.level,
      ap: attAp,
      maxHp: attBase.maxHp,
      currentHp: attBase.currentHp,
      afterHp: attInstantKo ? 0 : attAfterHp,
      damageTaken: attDamageTaken,
      destroyed: attDestroyed,
      instantDestroyed: attInstantKo,
      keywords: attKeywords,
    },
    defender: {
      uid: def.uid,
      cardId: def.cardId,
      name: defBase.name,
      pilotCardId: def.pilot?.cardId ?? null,
      pilotName: def.pilot ? CARDS[def.pilot.cardId]?.name ?? null : null,
      isLinked: defBase.isLinked,
      level: defBase.level,
      ap: defAp,
      maxHp: defBase.maxHp,
      currentHp: defBase.currentHp,
      afterHp: hitOnDef.instantKo ? 0 : defAfterHp,
      damageTaken: hitOnDef.dmg,
      destroyed: defDestroyed,
      instantDestroyed: hitOnDef.instantKo,
      keywords: formatCombatKeywords(defBase, def),
    },
    firstStrikePreventedCounter,
    breachDamage,
    enemyHasActiveBlocker,
    enemyHasOpenActionResources,
    notes,
  };
}
