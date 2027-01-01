/**
 * Rules for the cards added with the 12 tournament decks (v0.15.0).
 * Same shape as effectsExpansion.ts: effects.ts calls these hooks after its own handlers, and every
 * follow-up choice uses a `TRN_…` handler or one of the shared ones (REST_ENEMY_UNITS, DEAL_ENEMY_DAMAGE…).
 */
import { CARDS, type CardDef } from '../data/cards.ts';
import {
  dealDamageToUnit,
  deployUnitToken,
  destroyUnit,
  drawCards,
  endMatch,
  logEvent,
  pushTrigger,
  refreshHiddenUid,
  type SourceUnitSnapshot,
} from './combat.ts';
import type { ActivateOption } from './effects.ts';
import type { ExpansionHelpers } from './effectsExpansion.ts';
import {
  getCardOrTokenMeta,
  getEffectiveStats,
  isUnitLinked,
  mergeActiveRule,
  otherSeat,
  pilotHasTrait,
  unitHasTrait,
} from './query.ts';
import { canPayCost, payResourceCost, setResourcesActive } from './resources.ts';
import type { ActiveAttackRule, CardInstance, ChoiceOption, EffectiveUnitStats, GameState, Seat, UnitInPlay } from './types.ts';

type Data = Record<string, unknown>;

interface AskOpts {
  min?: number;
  max?: number;
  kind?: 'SELECT_TARGET' | 'DISCARD_CARDS' | 'YES_NO' | 'ORDER_DECK';
}

/** Opens a choice when there is something to choose; returns false (and does nothing) otherwise. */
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

function hasOtherWithTrait(state: GameState, seat: Seat, self: UnitInPlay | null, ...traits: string[]): boolean {
  return state.players[seat].units.some(
    u => u.uid !== self?.uid && traits.some(t => unitHasTrait(u, t, state, seat))
  );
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

function grantKeyword(
  state: GameState,
  seat: Seat,
  u: UnitInPlay,
  name: CardDef['keywords'][number]['name'],
  scope: 'turn' | 'battle',
  via: string
): void {
  (scope === 'turn' ? u.tempKeywordsTurn : u.tempKeywordsBattle).push({ name });
  logEvent(state, 'BUFF_STAT', seat, `${getCardOrTokenMeta(u.cardId).name} gained <${name}> this ${scope}.`, {
    cardId: u.cardId,
    sourceCardId: via,
    targetCardId: u.cardId,
    unitUid: u.uid,
    slotIndex: u.slotIndex,
    targetSeat: seat,
    targetZone: 'unit',
    detail: `Gained <${name}> this ${scope}`,
    via,
  });
}

function buffAp(state: GameState, seat: Seat, u: UnitInPlay, amount: number, scope: 'turn' | 'battle', via: string): void {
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

function unlockActiveTargets(state: GameState, seat: Seat, u: UnitInPlay, rule: ActiveAttackRule, via: string, detail: string): void {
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

export function getTournamentActivates(state: GameState, seat: Seat): ActivateOption[] {
  const out: ActivateOption[] = [];
  const p = state.players[seat];
  const opp = state.players[otherSeat(seat)];
  const isMain = state.phase === 'main' && state.activeSeat === seat && !state.battle;
  const isBattleAction = state.phase === 'battle_action' && state.battle?.actionPrioritySeat === seat;
  const isEndAction = state.phase === 'end_action' && state.endActionPrioritySeat === seat;
  const enemy = (pred: (s: EffectiveUnitStats) => boolean) =>
    opp.units.some(x => pred(getEffectiveStats(state, opp.seat, x)));
  const add = (uid: string, cardId: string, abilityKey: string, label: string, cost = 0) =>
    out.push({ sourceUid: uid, sourceCardId: cardId, abilityKey, label, cost });

  for (const u of p.units) {
    const once = (key: string) => !u.usedAbilitiesThisTurn.includes(key);
    if (isMain) {
      if (
        u.cardId === 'GD03-035' &&
        once('GD03-035-BURN') &&
        opp.units.length > 0 &&
        canPayCost(state, seat, 0, 1) &&
        p.trash.some(c => CARDS[c.cardId]?.type === 'PILOT')
      ) {
        add(u.uid, u.cardId, 'GD03-035-BURN', '① & exile a Pilot: 1 dmg to all enemies', 1);
      }
      if (
        u.cardId === 'GD04-006' &&
        once('GD04-006-REST') &&
        enemy(s => s.currentHp <= 4) &&
        p.units.some(x => x.uid !== u.uid && !x.rested && unitHasTrait(x, 'League Militaire', state, seat))
      ) {
        add(u.uid, u.cardId, 'GD04-006-REST', 'Rest a League Militaire ally: Rest an enemy (4 HP or less)');
      }
      if (
        u.cardId === 'GD05-079' &&
        once('GD05-079-DEBUFF') &&
        hasOtherWithTrait(state, seat, u, 'G Team', 'Preventer') &&
        enemy(s => s.level <= 4)
      ) {
        add(u.uid, u.cardId, 'GD05-079-DEBUFF', 'Enemy Lv.4 or lower gets AP-1');
      }
      if (
        u.cardId === 'ST12-006' &&
        u.pilot !== null &&
        p.trash.length >= 4 &&
        !getEffectiveStats(state, seat, u).keywords.firstStrike
      ) {
        add(u.uid, u.cardId, 'ST12-006-STRIKE', 'Exile 4 from trash: Gain <First Strike>');
      }
      if (
        u.cardId === 'ST13-001' &&
        once('ST13-001-FUNNEL') &&
        opp.units.length > 0 &&
        canPayCost(state, seat, 0, 1) &&
        p.units.some(x => x.isToken)
      ) {
        add(u.uid, u.cardId, 'ST13-001-FUNNEL', '①: One of your tokens strikes an enemy', 1);
      }
    }

    // <Suppression> only matters while this Unit is attacking the player and 2+ Shields are exposed.
    if (
      isBattleAction &&
      u.cardId === 'ST12-006' &&
      state.battle?.attackerUid === u.uid &&
      state.battle.target.kind === 'player' &&
      !opp.base &&
      opp.shields.length >= 2 &&
      p.trash.length >= 4 &&
      !getEffectiveStats(state, seat, u).keywords.suppression
    ) {
      add(u.uid, u.cardId, 'ST12-006-SUPPRESS', 'Exile 4 from trash: Gain <Suppression>');
    }

    if (
      (isBattleAction || isEndAction) &&
      u.cardId === 'ST13-006' &&
      once('ST13-006-BEAM') &&
      p.units.some(x => !x.rested) &&
      enemy(s => s.level <= 4)
    ) {
      add(u.uid, u.cardId, 'ST13-006-BEAM', 'Rest an ally: 1 dmg to an enemy Lv.4 or lower');
    }
  }

  const b = p.base;
  if (isMain && b) {
    if (
      b.cardId === 'GD04-122' &&
      !b.usedAbilitiesThisTurn.includes('GD04-122-REST') &&
      p.units.some(x => !x.rested && unitHasTrait(x, 'Earth Federation', state, seat)) &&
      enemy(s => s.level <= 3)
    ) {
      add(b.uid, b.cardId, 'GD04-122-REST', 'Rest a Federation ally: Rest an enemy Lv.3 or lower');
    }
    if (
      b.cardId === 'GD05-129' &&
      !b.rested &&
      p.neoZeonSacrificeThisTurn &&
      p.units.length < 6 &&
      p.hand.some(c => isAxisDeploy(CARDS[c.cardId]))
    ) {
      add(b.uid, b.cardId, 'GD05-129-DEPLOY', 'Rest Base: Deploy a Neo Zeon Unit Lv.3 or lower');
    }
    if (b.cardId === 'ST04-016' && !b.rested && p.units.length > 0) {
      add(b.uid, b.cardId, 'ST04-016-BUFF', 'Rest Base: Ally gets AP+1');
    }
  }
  return out;
}

function isAxisDeploy(d: CardDef | undefined): boolean {
  return Boolean(d && d.type === 'UNIT' && d.traits.includes('Neo Zeon') && d.level <= 3);
}

export function executeTournamentActivate(
  state: GameState,
  seat: Seat,
  sourceUid: string,
  abilityKey: string,
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];
  const u = p.units.find(x => x.uid === sourceUid);
  const b = p.base?.uid === sourceUid ? p.base : null;

  switch (abilityKey) {
    case 'GD03-035-BURN':
      if (!u) return true;
      payResourceCost(state, seat, 1);
      u.usedAbilitiesThisTurn.push(abilityKey);
      ask(h, state, seat, u.cardId, 'Choose 1 Pilot card in your trash to exile.',
        h.trashOptions(state, seat, d => d.type === 'PILOT'), 'TRN_GFRED_BURN');
      return true;
    case 'GD04-006-REST':
      if (!u) return true;
      u.usedAbilitiesThisTurn.push(abilityKey);
      ask(h, state, seat, u.cardId, 'Choose 1 other (League Militaire) Unit to rest.',
        h.unitOptions(state, seat, x => x.uid !== u.uid && !x.rested && unitHasTrait(x, 'League Militaire', state, seat)),
        'TRN_REST_ALLY_THEN', { then: 'rest', maxHp: 4 });
      return true;
    case 'GD05-079-DEBUFF':
      if (!u) return true;
      u.usedAbilitiesThisTurn.push(abilityKey);
      ask(h, state, seat, u.cardId, 'Choose 1 enemy Unit (Lv.4 or lower) to get AP-1 this turn.',
        enemies(h, state, seat, s => s.level <= 4), 'DEBUFF_ENEMY_AP', { amount: 1, scope: 'turn' });
      return true;
    case 'ST12-006-STRIKE':
    case 'ST12-006-SUPPRESS':
      if (!u) return true;
      ask(h, state, seat, u.cardId, 'Choose 4 cards in your trash to exile.',
        h.trashOptions(state, seat, () => true), 'TRN_BANSHEE_EXILE',
        { sourceUid: u.uid, mode: abilityKey === 'ST12-006-STRIKE' ? 'strike' : 'suppress' }, { min: 4, max: 4 });
      return true;
    case 'ST13-001-FUNNEL':
      if (!u) return true;
      payResourceCost(state, seat, 1);
      u.usedAbilitiesThisTurn.push(abilityKey);
      ask(h, state, seat, u.cardId, 'Choose 1 of your Unit tokens to strike with.',
        h.unitOptions(state, seat, x => x.isToken), 'TRN_FUNNEL_TARGET');
      return true;
    case 'ST13-006-BEAM':
      if (!u) return true;
      u.usedAbilitiesThisTurn.push(abilityKey);
      ask(h, state, seat, u.cardId, 'Choose 1 friendly Unit to rest.',
        h.unitOptions(state, seat, x => !x.rested), 'TRN_REST_ALLY_THEN', { then: 'damage', maxLv: 4 });
      return true;
    case 'GD04-122-REST':
      if (!b) return true;
      b.usedAbilitiesThisTurn.push(abilityKey);
      ask(h, state, seat, b.cardId, 'Choose 1 (Earth Federation) Unit to rest.',
        h.unitOptions(state, seat, x => !x.rested && unitHasTrait(x, 'Earth Federation', state, seat)),
        'TRN_REST_ALLY_THEN', { then: 'rest', maxLv: 3 });
      return true;
    case 'GD05-129-DEPLOY':
      if (!b) return true;
      b.rested = true;
      ask(h, state, seat, b.cardId, 'Choose 1 (Neo Zeon) Unit (Lv.3 or lower) from your hand to deploy.',
        h.handOptions(state, seat, isAxisDeploy), 'DEPLOY_FROM_HAND_FREE');
      return true;
    case 'ST04-016-BUFF':
      if (!b) return true;
      b.rested = true;
      ask(h, state, seat, b.cardId, 'Choose 1 friendly Unit to get AP+1 this turn.',
        h.unitOptions(state, seat), 'BUFF_FRIENDLY_AP', { amount: 1, scope: 'turn' });
      return true;
    default:
      return false;
  }
}

// ============================================================
// COMMANDS & BURSTS
// ============================================================

const G_TEAM_SEARCH = (d: CardDef) =>
  (d.type === 'UNIT' || d.type === 'PILOT') && (d.traits.includes('Operation Meteor') || d.traits.includes('G Team'));

const EARTH_ALLIANCE_TOKEN = (u: UnitInPlay) => u.isToken && getCardOrTokenMeta(u.cardId).traits.includes('Earth Alliance');

/** Whether playing the Command would do anything (Q100: a Command that needs a target can't be played without one). */
export function canTournamentCommandResolve(state: GameState, seat: Seat, cardId: string): boolean | null {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  const enemy = (pred: (s: EffectiveUnitStats) => boolean) =>
    state.players[oppSeat].units.some(u => pred(getEffectiveStats(state, oppSeat, u)));
  switch (cardId) {
    case 'GD01-109':
      return p.deck.length > 0;
    case 'GD04-109':
      return enemy(s => s.level <= 6);
    case 'GD04-117':
    case 'GD05-105':
      return enemy(s => s.level <= 3);
    case 'GD05-111':
      return p.hand.length >= 2; // this card plus one to discard
    case 'GD05-114':
      return ([0, 1] as Seat[]).some(s => state.players[s].units.some(u => getEffectiveStats(state, s, u).level <= 4));
    case 'GD05-120':
      return enemy(s => s.currentHp <= 4);
    case 'GD06-120':
      return enemy(() => true);
    case 'ST04-012':
      return p.units.length < 6 && !p.units.some(EARTH_ALLIANCE_TOKEN);
    default:
      return null;
  }
}

export function resolveTournamentCommand(state: GameState, seat: Seat, cardId: string, h: ExpansionHelpers): boolean {
  const p = state.players[seat];
  switch (cardId) {
    case 'GD01-109':
      h.startLookAndPick(state, seat, 5, cardId,
        `${CARDS[cardId].name}: You may add 1 (Operation Meteor)/(G Team) Unit or Pilot from the top 5 to your hand.`, G_TEAM_SEARCH, 'bottom');
      return true;
    case 'GD01-118':
      drawCards(state, seat, 2, true, cardId);
      ask(h, state, seat, cardId, 'Discard 1 card.', h.handOptions(state, seat), 'DISCARD_SELECTED', {}, { kind: 'DISCARD_CARDS' });
      return true;
    case 'GD04-109':
      ask(h, state, seat, cardId, 'Choose 1 enemy Unit (Lv.6 or lower) to deal 4 damage.',
        enemies(h, state, seat, s => s.level <= 6), 'DEAL_ENEMY_DAMAGE', { amount: 4 });
      return true;
    case 'GD04-117':
      ask(h, state, seat, cardId, 'Choose 1 to 2 enemy Units (Lv.3 or lower) to return to hand.',
        enemies(h, state, seat, s => s.level <= 3), 'BOUNCE_ENEMY_UNIT', {}, { max: 2 });
      return true;
    case 'GD05-105':
      ask(h, state, seat, cardId, 'Choose 1 enemy Unit (Lv.3 or lower) to return to hand.',
        enemies(h, state, seat, s => s.level <= 3), 'BOUNCE_ENEMY_UNIT');
      return true;
    case 'GD05-111':
      ask(h, state, seat, cardId, 'Discard 1 card to draw 2.', h.handOptions(state, seat), 'TRN_DISCARD_DRAW', { draw: 2 },
        { kind: 'DISCARD_CARDS' });
      return true;
    case 'GD05-114': {
      // Every Unit is chosen at once; the active player's losses resolve first.
      for (const s of [state.activeSeat, otherSeat(state.activeSeat)]) {
        const doomed = state.players[s].units.filter(u => getEffectiveStats(state, s, u).level <= 4).map(u => u.uid);
        for (const uid of doomed) destroyUnit(state, s, uid, 'effect', seat, CARDS[cardId].traits);
      }
      return true;
    }
    case 'GD05-120':
      ask(h, state, seat, cardId, 'Choose 1 enemy Unit with 4 or less HP to rest.',
        enemies(h, state, seat, s => s.currentHp <= 4), 'REST_ENEMY_UNITS');
      if (p.units.some(isShining)) pushTrigger(state, seat, 'TRN_SHINING_STRIKE', { via: cardId }, true);
      return true;
    case 'GD06-120':
      ask(h, state, seat, cardId, 'Choose 1 enemy Unit to rest.', enemies(h, state, seat), 'REST_ENEMY_UNITS');
      return true;
    case 'ST04-012':
      if (p.units.some(EARTH_ALLIANCE_TOKEN) || p.units.length >= 6) return true;
      ask(h, state, seat, cardId, 'Choose which Strike Gundam token to deploy.', [
        { id: 'T-SWORD-STRIKE', label: 'Sword Strike Gundam (4/2) <Blocker>', cardId: 'T-SWORD-STRIKE' },
        { id: 'T-LAUNCHER-STRIKE', label: 'Launcher Strike Gundam (2/4) <Blocker>', cardId: 'T-LAUNCHER-STRIKE' },
      ], 'EXP_DEPLOY_TOKEN_CHOICE');
      return true;
    default:
      return false;
  }
}

function isShining(u: UnitInPlay): boolean {
  return getCardOrTokenMeta(u.cardId).name.includes('Shining Gundam');
}

export function handleTournamentBurst(
  state: GameState,
  seat: Seat,
  cardUid: string,
  cardId: string,
  owner: Seat,
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];
  if (cardId === 'GD05-120') {
    p.hand.push(refreshHiddenUid(state, { uid: cardUid, cardId, owner }));
    return true;
  }
  if (cardId === 'GD06-120') {
    p.trash.push({ uid: cardUid, cardId, owner });
    ask(h, state, seat, cardId, 'Choose 1 enemy Unit with 5 or less HP to rest.',
      enemies(h, state, seat, s => s.currentHp <= 5), 'REST_ENEMY_UNITS');
    return true;
  }
  if (cardId === 'ST04-012') {
    p.trash.push({ uid: cardUid, cardId, owner });
    if (!p.units.some(EARTH_ALLIANCE_TOKEN)) deployUnitToken(state, seat, 'T-AILE-STRIKE', false);
    return true;
  }
  return false;
}

// ============================================================
// BOARD EVENTS
// ============================================================

export function onTournamentBaseDeployed(state: GameState, seat: Seat, cardId: string): void {
  const p = state.players[seat];
  if (state.activeSeat !== seat) return;
  if (cardId === 'ST02-016') {
    if (p.trash.some(c => CARDS[c.cardId]?.name.includes('Corsica Base'))) {
      deployUnitToken(state, seat, 'T-LEO', false);
      deployUnitToken(state, seat, 'T-LEO', false);
    } else {
      deployUnitToken(state, seat, 'T-TALLGEESE', false);
    }
  } else if (cardId === 'GD04-121' && p.units.some(u => unitHasTrait(u, 'League Militaire', state, seat))) {
    deployUnitToken(state, seat, 'T-PARTS', false);
  }
}

/** Cards already in play that react to a Unit being deployed. Runs before the deployed Unit's own effect. */
export function observeUnitDeployed(state: GameState, seat: Seat, deployed: UnitInPlay): void {
  if (!unitHasTrait(deployed, 'Orb', state, seat)) return;
  for (const u of state.players[seat].units) {
    // GD05-016 Murasame
    if (u.cardId === 'GD05-016' && u.uid !== deployed.uid && !u.tempKeywordsTurn.some(k => k.name === 'High-Maneuver')) {
      grantKeyword(state, seat, u, 'High-Maneuver', 'turn', u.cardId);
    }
  }
}

export function onTournamentUnitDeployed(state: GameState, seat: Seat, u: UnitInPlay, h: ExpansionHelpers): void {
  const src = u.cardId;
  switch (src) {
    case 'GD01-008':
    case 'GD05-015':
      ask(h, state, seat, src, 'Choose 1 rested enemy Unit to deal 1 damage.',
        enemies(h, state, seat, (_, x) => x.rested), 'DEAL_ENEMY_DAMAGE', { amount: 1 });
      return;
    case 'GD05-060':
      destroySmallUnit(state, seat, src, h);
      return;
    case 'GD06-009':
      ask(h, state, seat, src, 'You may return 1 enemy Unit with 1 HP to hand.',
        enemies(h, state, seat, s => s.currentHp === 1), 'BOUNCE_ENEMY_UNIT', {}, { min: 0 });
      return;
    case 'GD06-041':
      ask(h, state, seat, src, 'Choose 1 enemy Unit with 5 or less AP to deal 1 damage.',
        enemies(h, state, seat, s => s.ap <= 5), 'DEAL_ENEMY_DAMAGE', { amount: 1 });
      return;
    case 'GD06-068':
      ask(h, state, seat, src, 'Choose 1 enemy Unit (Lv.3 or lower) to rest.',
        enemies(h, state, seat, s => s.level <= 3), 'TRN_REST_AND_WEAKEN',
        { weaken: hasOtherWithTrait(state, seat, u, 'G Team', 'Preventer') ? 2 : 0 });
      return;
    case 'ST11-001':
      if (hasOtherWithTrait(state, seat, u, 'Marine')) {
        ask(h, state, seat, src, "Choose 1 enemy Unit (Lv.2 or lower) to return to the bottom of its owner's deck.",
          enemies(h, state, seat, s => s.level <= 2), 'DECK_BOTTOM_ENEMY_UNIT');
      }
      return;
    case 'ST14-005':
      ask(h, state, seat, src, 'Choose 1 enemy Unit (Lv.6 or lower) to rest.',
        enemies(h, state, seat, s => s.level <= 6), 'TRN_REST_AND_WEAKEN',
        { weaken: state.players[seat].trash.length >= 7 ? 2 : 0 });
      return;
    default:
      return;
  }
}

function destroySmallUnit(state: GameState, seat: Seat, src: string, h: ExpansionHelpers): void {
  ask(h, state, seat, src, 'Choose 1 enemy Unit (Lv.2 or lower) to destroy.',
    enemies(h, state, seat, s => s.level <= 2), 'DESTROY_ENEMY_UNIT');
}

/** Cards in play that react to any friendly Unit being paired or linked. */
export function observeUnitPaired(state: GameState, seat: Seat, linked: boolean): void {
  if (state.activeSeat !== seat) return;
  const p = state.players[seat];
  for (const u of p.units) {
    // ST13-001 Qubeley: once per turn, deploy 1 to 2 Bit / Funnel tokens
    if (u.cardId === 'ST13-001' && !u.usedAbilitiesThisTurn.includes('ST13-001-DEPLOY') && p.units.length < 6) {
      u.usedAbilitiesThisTurn.push('ST13-001-DEPLOY');
      pushTrigger(state, seat, 'TRN_QUBELEY_FUNNELS', { sourceCardId: u.cardId });
    }
  }
  // ST14-016 Gryphios 2
  const b = p.base;
  if (linked && b?.cardId === 'ST14-016' && !b.usedAbilitiesThisTurn.includes('ST14-016-LINK')) {
    b.usedAbilitiesThisTurn.push('ST14-016-LINK');
    pushTrigger(state, seat, 'TRN_GRYPHIOS_DEBUFF', { sourceCardId: b.cardId });
  }
}

export function onTournamentUnitPaired(state: GameState, seat: Seat, u: UnitInPlay, h: ExpansionHelpers): void {
  const linked = isUnitLinked(u);
  const oppSeat = otherSeat(seat);
  switch (u.cardId) {
    case 'GD03-035':
      if (linked) unlockActiveTargets(state, seat, u, { apAtMostOwn: true }, u.cardId, 'AP no higher than its own');
      return;
    case 'GD05-004':
      if (linked) {
        ask(h, state, seat, u.cardId, 'Choose 1 enemy Unit (Lv.4 or lower) to return to hand.',
          enemies(h, state, seat, s => s.level <= 4), 'BOUNCE_ENEMY_UNIT');
      }
      return;
    case 'GD05-046':
      if (pilotHasTrait(u, 'Phantom Pain') && state.players[oppSeat].hand.length >= 4) {
        ask(h, state, oppSeat, u.cardId, 'Your opponent makes you discard 1 card.', h.handOptions(state, oppSeat),
          'TRN_FORCED_DISCARD', { bySeat: seat }, { kind: 'DISCARD_CARDS' });
      }
      return;
    default:
      return;
  }
}

export function onTournamentPilotPaired(
  state: GameState,
  seat: Seat,
  u: UnitInPlay,
  pilotCardId: string,
  linked: boolean,
  h: ExpansionHelpers
): void {
  const p = state.players[seat];
  const stats = getEffectiveStats(state, seat, u);
  switch (pilotCardId) {
    case 'GD05-100':
      ask(h, state, seat, pilotCardId, 'Choose 1 enemy Unit (Lv.5 or lower) to rest.',
        enemies(h, state, seat, s => s.level <= 5), 'REST_ENEMY_UNITS');
      return;
    case 'GD06-092':
      if (unitHasTrait(u, 'Phantom Pain', state, seat) || unitHasTrait(u, 'Orb', state, seat)) {
        ask(h, state, seat, pilotCardId, `Choose 1 enemy Unit with ${stats.ap} or less AP to deal 1 damage.`,
          enemies(h, state, seat, s => s.ap <= stats.ap), 'DEAL_ENEMY_DAMAGE', { amount: 1 });
      }
      return;
    case 'ST04-011':
      if (linked) unlockActiveTargets(state, seat, u, { maxTargetLv: 5 }, pilotCardId, 'Lv.5 or lower');
      return;
    case 'ST11-011':
      for (const ally of p.units) {
        if (unitHasTrait(ally, 'Marine', state, seat)) buffAp(state, seat, ally, 1, 'turn', pilotCardId);
      }
      return;
    case 'ST12-012': {
      if (!linked || p.deck.length === 0) return;
      const top = p.deck.splice(0, Math.min(2, p.deck.length));
      const toHand = state.players.some(x => x.shields.length <= 3);
      ask(h, state, seat, pilotCardId, `Choose 1 card to ${toHand ? 'add to your hand' : 'return to the top of your deck'}; any other goes to the trash.`,
        top.map(c => ({ id: c.uid, label: CARDS[c.cardId].name, cardId: c.cardId })),
        'TRN_PLE_TWELVE_PICK', { top2: top, toHand }, { kind: 'ORDER_DECK' });
      return;
    }
    case 'ST13-011':
      h.startLookAndPick(state, seat, 5, pilotCardId,
        `Haman Karn: You may add 1 Pilot (Lv.${stats.level} or lower) from the top 5 to your hand.`,
        d => d.type === 'PILOT' && d.level <= stats.level, 'bottom');
      return;
    default:
      return;
  }
}

export function onTournamentAttack(state: GameState, seat: Seat, u: UnitInPlay, h: ExpansionHelpers): void {
  const stats = getEffectiveStats(state, seat, u);
  switch (u.cardId) {
    case 'GD01-015':
      ask(h, state, seat, u.cardId, 'Choose 1 of your damaged Units to recover 1 HP.',
        h.unitOptions(state, seat, x => x.damage > 0), 'RECOVER_FRIENDLY_HP', { amount: 1 });
      return;
    case 'GD05-039':
      ask(h, state, seat, u.cardId, 'Choose 1 of your (Phantom Pain) Link Units to gain <High-Maneuver> this turn.',
        h.unitOptions(state, seat, x => unitHasTrait(x, 'Phantom Pain', state, seat) && isUnitLinked(x)),
        'EXP_GRANT_KW_TURN', { keyword: { name: 'High-Maneuver' } });
      return;
    case 'GD05-060':
      destroySmallUnit(state, seat, u.cardId, h);
      return;
    case 'GD05-069': {
      // During Link: activate the 【Main】 of the Command card paired as this Unit's Pilot
      const paired = u.pilot ? CARDS[u.pilot.cardId] : null;
      if (stats.isLinked && paired?.type === 'COMMAND' && paired.timings.includes('Main')) {
        h.resolveCommand(state, seat, paired.id);
      }
      return;
    }
    case 'GD05-071':
      if (hasOtherWithTrait(state, seat, u, 'G Team', 'Preventer')) {
        ask(h, state, seat, u.cardId, 'Choose 1 enemy Unit to get AP-2 this turn.',
          enemies(h, state, seat), 'DEBUFF_ENEMY_AP', { amount: 2, scope: 'turn' });
      }
      return;
    case 'ST13-006':
      if (u.pilot !== null && state.battle?.target.kind === 'player') {
        ask(h, state, seat, u.cardId, 'Choose 1 enemy Unit to deal 2 damage.',
          enemies(h, state, seat), 'DEAL_ENEMY_DAMAGE', { amount: 2 });
      }
      return;
    default:
      return;
  }
}

export function onTournamentPilotAttack(
  state: GameState,
  seat: Seat,
  u: UnitInPlay,
  pilotCardId: string,
  h: ExpansionHelpers
): void {
  if (pilotCardId === 'GD05-092' && isUnitLinked(u) && state.battle?.target.kind === 'player') {
    buffAp(state, seat, u, 2, 'battle', pilotCardId);
  }
  if (pilotCardId === 'ST14-011') {
    const amount = state.players[otherSeat(seat)].units.filter(x => x.rested).length;
    if (amount > 0) {
      ask(h, state, seat, pilotCardId, `Choose 1 enemy Unit to get AP-${amount} this battle.`,
        enemies(h, state, seat), 'DEBUFF_ENEMY_AP', { amount, scope: 'battle' });
    }
  }
}

export function onTournamentUnitDestroyed(state: GameState, seat: Seat, data: Data): void {
  const p = state.players[seat];
  const cardId = data.cardId as string;
  // Queued rather than opened here, so the destroyed Unit's own choice is never overwritten.
  if (data.pilotCardId === 'GD05-090') {
    pushTrigger(state, seat, 'TRN_STELLAR_LOOK', { sourceCardId: 'GD05-090' }, true);
  }
  switch (cardId) {
    case 'GD05-003':
      if (p.units.some(u => pilotHasTrait(u, 'Orb'))) drawCards(state, seat, 1, true, cardId);
      return;
    case 'GD06-053':
      if (setResourcesActive(state, seat, 1) > 0) {
        logEvent(state, 'ACTIVE_UNIT', seat, `${CARDS[cardId].name} set 1 Resource as active.`, { cardId });
      }
      return;
    case 'ST11-009':
      if (state.activeSeat !== seat && p.units.some(u => unitHasTrait(u, 'Marine', state, seat))) {
        drawCards(state, seat, 1, true, cardId);
      }
      return;
    default:
      return;
  }
}

export function onTournamentBattleKo(state: GameState, seat: Seat, attacker: UnitInPlay): void {
  if (attacker.cardId === 'GD05-069' && state.activeSeat === seat) {
    pushTrigger(state, seat, 'TRN_MAXTER_LOOK', { sourceCardId: attacker.cardId });
  }
}

/** An enemy Base or Shield was destroyed by this Unit's damage. */
export function onTournamentShieldDestroyed(
  state: GameState,
  seat: Seat,
  snap: SourceUnitSnapshot,
  live: UnitInPlay | undefined,
  isBattle: boolean
): void {
  if (!isBattle || snap.pilotCardId === null) return;
  const handler = snap.cardId === 'GD05-034' ? 'TRN_GAIA_DEMAND' : snap.cardId === 'GD06-073' ? 'TRN_WING_REST' : null;
  const used = live?.usedAbilitiesThisTurn ?? snap.usedAbilitiesThisTurn;
  const key = `${snap.cardId}-shield`;
  if (!handler || used.includes(key)) return;
  used.push(key);
  pushTrigger(state, seat, handler, { sourceCardId: snap.cardId });
}

export function onTournamentBaseDestroyed(state: GameState, seat: Seat, cardId: string): void {
  if (cardId === 'GD02-126') pushTrigger(state, seat, 'TRN_HIDEOUT_PING', { sourceCardId: cardId });
}

/** ST13-012 Suletta Mercury: once per turn, draw when effect damage destroys an enemy while her Unit attacks. */
export function onTournamentEffectKo(state: GameState, destroyedSeat: Seat): void {
  const battle = state.battle;
  if (!battle || battle.attackerSeat === destroyedSeat) return;
  const attacker = state.players[battle.attackerSeat].units.find(u => u.uid === battle.attackerUid);
  if (attacker?.pilot?.cardId !== 'ST13-012' || attacker.usedAbilitiesThisTurn.includes('ST13-012-draw')) return;
  attacker.usedAbilitiesThisTurn.push('ST13-012-draw');
  drawCards(state, battle.attackerSeat, 1, true, 'ST13-012');
}

// ============================================================
// QUEUED TRIGGERS & FOLLOW-UP CHOICES
// ============================================================

export function handleTournamentTrigger(state: GameState, seat: Seat, handler: string, h: ExpansionHelpers): boolean {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  switch (handler) {
    case 'TRN_SHINING_STRIKE':
      ask(h, state, seat, 'GD05-120', 'You may choose 1 "Shining Gundam" Unit to gain <First Strike> this turn.',
        h.unitOptions(state, seat, isShining), 'GRANT_KEYWORD_TURN', { keyword: { name: 'First Strike' } }, { min: 0 });
      return true;
    case 'TRN_QUBELEY_FUNNELS': {
      const room = 6 - p.units.length;
      if (room <= 0) return true;
      ask(h, state, seat, 'ST13-001', 'Choose how many Bit / Funnel tokens to deploy.',
        [
          { id: '2', label: 'Deploy 2 Bit / Funnel (2/2)', cardId: 'T-FUNNEL' },
          { id: '1', label: 'Deploy 1 Bit / Funnel (2/2)', cardId: 'T-FUNNEL' },
        ].slice(room >= 2 ? 0 : 1), 'TRN_DEPLOY_FUNNELS');
      return true;
    }
    case 'TRN_GRYPHIOS_DEBUFF':
      ask(h, state, seat, 'ST14-016', 'Choose 1 enemy Unit (Lv.5 or lower) to get AP-1 this turn.',
        enemies(h, state, seat, s => s.level <= 5), 'DEBUFF_ENEMY_AP', { amount: 1, scope: 'turn' });
      return true;
    case 'TRN_STELLAR_LOOK':
      h.startLookAndPick(state, seat, 1, 'GD05-090', 'Stellar Loussier: You may add the top (Phantom Pain) card to your hand.',
        d => d.traits.includes('Phantom Pain'), 'bottom');
      return true;
    case 'TRN_MAXTER_LOOK':
      h.startLookAndPick(state, seat, 4, 'GD05-069', 'Gundam Maxter: You may add 1 (Special Move) Command from the top 4 to your hand.',
        d => d.type === 'COMMAND' && d.traits.includes('Special Move'), 'bottom');
      return true;
    case 'TRN_HIDEOUT_PING':
      ask(h, state, seat, 'GD02-126', 'Choose 1 enemy Unit (Lv.4 or lower) to deal 1 damage.',
        enemies(h, state, seat, s => s.level <= 4), 'DEAL_ENEMY_DAMAGE', { amount: 1 });
      return true;
    case 'TRN_WING_REST':
      ask(h, state, seat, 'GD06-073', 'Choose 1 enemy Unit (Lv.3 or lower) to rest.',
        enemies(h, state, seat, s => s.level <= 3), 'REST_ENEMY_UNITS');
      return true;
    case 'TRN_GAIA_DEMAND':
      if (
        !ask(h, state, oppSeat, 'GD05-034', 'You may discard 1 card. If you do not, your opponent may deploy a (Phantom Pain) Unit for free.',
          h.handOptions(state, oppSeat), 'TRN_GAIA_ANSWER', { bySeat: seat }, { kind: 'DISCARD_CARDS', min: 0 })
      ) {
        offerGaiaDeploy(state, seat, h);
      }
      return true;
    default:
      return false;
  }
}

function offerGaiaDeploy(state: GameState, seat: Seat, h: ExpansionHelpers): void {
  if (state.players[seat].units.length >= 6) return;
  ask(h, state, seat, 'GD05-034', 'You may deploy 1 (Phantom Pain) Unit (Lv.4 or lower) from your hand.',
    h.handOptions(state, seat, d => d.type === 'UNIT' && d.traits.includes('Phantom Pain') && d.level <= 4),
    'DEPLOY_FROM_HAND_FREE', {}, { min: 0 });
}

export function resolveTournamentChoice(
  state: GameState,
  seat: Seat,
  handler: string,
  data: Data,
  choiceIds: string[],
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  const via = data.via as string;
  const picked = choiceIds[0];
  switch (handler) {
    case 'TRN_GFRED_BURN':
      if (exileFromTrash(state, seat, choiceIds, via) === 0) return true;
      for (const uid of state.players[oppSeat].units.map(x => x.uid)) {
        dealDamageToUnit(state, oppSeat, uid, 1, { isBattle: false, sourceSeat: seat, via });
      }
      return true;
    case 'TRN_REST_ALLY_THEN': {
      if (!restFriendly(state, seat, picked, via)) return true;
      const maxHp = (data.maxHp as number | undefined) ?? Infinity;
      const maxLv = (data.maxLv as number | undefined) ?? Infinity;
      const limit = maxHp < Infinity ? `with ${maxHp} or less HP` : `(Lv.${maxLv} or lower)`;
      const rest = data.then === 'rest';
      ask(h, state, seat, via, `Choose 1 enemy Unit ${limit} to ${rest ? 'rest' : 'deal 1 damage'}.`,
        enemies(h, state, seat, s => s.currentHp <= maxHp && s.level <= maxLv),
        rest ? 'REST_ENEMY_UNITS' : 'DEAL_ENEMY_DAMAGE', rest ? {} : { amount: 1 });
      return true;
    }
    case 'TRN_BANSHEE_EXILE': {
      const u = p.units.find(x => x.uid === data.sourceUid);
      if (exileFromTrash(state, seat, choiceIds, via) < 4 || !u) return true;
      if (data.mode === 'strike') grantKeyword(state, seat, u, 'First Strike', 'turn', via);
      else grantKeyword(state, seat, u, 'Suppression', 'battle', via);
      return true;
    }
    case 'TRN_FUNNEL_TARGET':
      ask(h, state, seat, via, 'Choose 1 enemy Unit for your token to battle (damage step only).',
        enemies(h, state, seat), 'NU_DAMAGE_BATTLE', { sourceUid: picked });
      return true;
    case 'TRN_DISCARD_DRAW':
      if (discardFromHand(state, seat, picked, via)) drawCards(state, seat, data.draw as number, true, via);
      return true;
    case 'TRN_DEPLOY_FUNNELS':
      for (let i = 0; i < Number(picked); i++) deployUnitToken(state, seat, 'T-FUNNEL', false);
      return true;
    case 'TRN_REST_AND_WEAKEN': {
      const eu = state.players[oppSeat].units.find(x => x.uid === picked);
      if (!eu) return true;
      h.resolveShared(state, seat, 'REST_ENEMY_UNITS', { via }, choiceIds);
      if ((data.weaken as number) > 0) {
        h.resolveShared(state, seat, 'DEBUFF_ENEMY_AP', { via, amount: data.weaken, scope: 'turn' }, choiceIds);
      }
      return true;
    }
    case 'TRN_FORCED_DISCARD':
      // `seat` is the player who discards; the effect belongs to `bySeat`
      if (discardFromHand(state, seat, picked, via)) state.players[data.bySeat as Seat].madeEnemyDiscardThisTurn = true;
      return true;
    case 'TRN_GAIA_ANSWER': {
      const by = data.bySeat as Seat;
      if (discardFromHand(state, seat, picked, via)) state.players[by].madeEnemyDiscardThisTurn = true;
      else offerGaiaDeploy(state, by, h);
      return true;
    }
    case 'TRN_PLE_TWELVE_PICK': {
      for (const c of data.top2 as CardInstance[]) {
        if (c.uid !== picked) p.trash.push(c);
        else if (data.toHand) p.hand.push(refreshHiddenUid(state, c));
        else p.deck.unshift(c);
      }
      logEvent(state, data.toHand ? 'DRAW' : 'ABILITY_ACTIVATE', seat,
        data.toHand ? 'Ple-Twelve added 1 card to hand.' : 'Ple-Twelve set the next card to draw.', {
          cardId: via,
          sourceCardId: via,
          slotIndex: 0,
          detail: data.toHand ? 'Added top card to hand' : 'Set top card of deck',
        });
      if (p.deck.length === 0) endMatch(state, oppSeat, `Player ${seat + 1}'s deck was depleted`);
      return true;
    }
    default:
      return false;
  }
}
