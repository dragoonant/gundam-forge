import { CARDS, type CardDef } from '../data/cards.ts';
import {
  bounceUnitToHand,
  dealDamageToUnit,
  deployUnitToken,
  destroyBase,
  destroyUnit,
  drawCards,
  logEvent,
  millCards,
  pushTrigger,
  recoverUnitHp,
  refreshHiddenUid,
} from './combat.ts';
import {
  getCardOrTokenMeta,
  getEffectiveStats,
  isUnitLinked,
  otherSeat,
  pilotHasTrait,
  unitHasTrait,
} from './query.ts';
import { canPayCost, countTotalResources, payResourceCost, placeExResource, placeResourceFromDeck } from './resources.ts';
import { shuffleDeterministic } from './rng.ts';
import type { ChoiceOption, GameState, PendingChoice, Seat, UnitInPlay } from './types.ts';
import type { ActivateOption } from './effects.ts';

export interface ExpansionHelpers {
  setPending: (state: GameState, choice: Omit<PendingChoice, 'id'>) => void;
  deployUnitInstance: (
    state: GameState,
    seat: Seat,
    cardInst: { uid: string; cardId: string; owner: Seat },
    fromZone: 'hand' | 'trash' | 'deck',
    slotIndex?: number
  ) => UnitInPlay;
  unitOptions: (state: GameState, seat: Seat, filter?: (u: UnitInPlay) => boolean) => ChoiceOption[];
  trashOptions: (state: GameState, seat: Seat, filter: (c: CardDef) => boolean) => ChoiceOption[];
  handOptions: (state: GameState, seat: Seat, filter?: (c: CardDef) => boolean) => ChoiceOption[];
  startLookAndPick: (
    state: GameState,
    seat: Seat,
    count: number,
    sourceCardId: string,
    prompt: string,
    filter: (c: CardDef) => boolean,
    restDestination?: 'bottom' | 'trash'
  ) => void;
  /** Runs a Command's 【Main】 effect without playing the card. */
  resolveCommand: (state: GameState, seat: Seat, cardId: string) => void;
  /** Runs one of the shared follow-up handlers straight away on the given targets. */
  resolveShared: (state: GameState, seat: Seat, handler: string, data: Record<string, unknown>, ids: string[]) => void;
}

// ============================================================
// 1. ACTIVATED ABILITIES (Main & Battle Action)
// ============================================================

export function getExpansionActivates(state: GameState, seat: Seat): ActivateOption[] {
  const out: ActivateOption[] = [];
  const p = state.players[seat];
  const isMain = state.phase === 'main' && state.activeSeat === seat;
  const isBattleAction = state.phase === 'battle_action' && state.battle?.actionPrioritySeat === seat;

  if (isMain) {
    for (const u of p.units) {
      // ST02-006 Tallgeese: 【Activate･Main】【Once per Turn】④：Set this Unit as active.
      if (
        u.cardId === 'ST02-006' &&
        u.rested &&
        !u.usedAbilitiesThisTurn.includes('ST02-006-unrest') &&
        canPayCost(state, seat, 0, 4)
      ) {
        out.push({
          sourceUid: u.uid,
          sourceCardId: u.cardId,
          abilityKey: 'ST02-006-UNREST',
          label: '④: Set Tallgeese active',
          cost: 4,
        });
      }

      // GD01-023 Char's Gelgoog: Discard 1 (Zeon)/(Neo Zeon) Unit -> if unpaired, pair Lv<=3 (Newtype) Pilot from trash.
      if (
        u.cardId === 'GD01-023' &&
        u.pilot === null &&
        p.hand.some(c => {
          const d = CARDS[c.cardId];
          return d && d.type === 'UNIT' && (d.traits.includes('Zeon') || d.traits.includes('Neo Zeon'));
        }) &&
        p.trash.some(c => {
          const d = CARDS[c.cardId];
          return d && d.type === 'PILOT' && d.level <= 3 && d.traits.includes('Newtype');
        })
      ) {
        out.push({
          sourceUid: u.uid,
          sourceCardId: u.cardId,
          abilityKey: 'GD01-023-PAIR',
          label: 'Discard Zeon Unit: Pair Lv≤3 Newtype Pilot from trash',
          cost: 0,
        });
      }

      // GD04-067 Turn A Gundam: 【Activate･Main】【Once per Turn】①：Copy keywords from 1 Unit in any trash & AP+1.
      if (
        u.cardId === 'GD04-067' &&
        !u.usedAbilitiesThisTurn.includes('GD04-067-copy') &&
        canPayCost(state, seat, 0, 1) &&
        [...state.players[0].trash, ...state.players[1].trash].some(c => {
          const d = CARDS[c.cardId];
          return d && d.type === 'UNIT' && d.keywords.length > 0;
        })
      ) {
        out.push({
          sourceUid: u.uid,
          sourceCardId: u.cardId,
          abilityKey: 'GD04-067-COPY',
          label: '①: Copy keywords from Trash Unit & AP+1',
          cost: 1,
        });
      }

      // GD04-073 Turn A Gundam (Lv4): 【Activate･Main】【Once per Turn】①：AP+2 this turn.
      if (
        u.cardId === 'GD04-073' &&
        !u.usedAbilitiesThisTurn.includes('GD04-073-buff') &&
        canPayCost(state, seat, 0, 1)
      ) {
        out.push({
          sourceUid: u.uid,
          sourceCardId: u.cardId,
          abilityKey: 'GD04-073-BUFF',
          label: '①: AP+2 this turn',
          cost: 1,
        });
      }

      // GD05-001 V2 Gundam: 【Activate･Main】【Once per Turn】Rest 2 of your Units：Set this Unit as active.
      if (
        u.cardId === 'GD05-001' &&
        u.rested &&
        !u.usedAbilitiesThisTurn.includes('GD05-001-unrest') &&
        p.units.filter(x => !x.rested).length >= 2
      ) {
        out.push({
          sourceUid: u.uid,
          sourceCardId: u.cardId,
          abilityKey: 'GD05-001-UNREST',
          label: 'Rest 2 allies: Set V2 Gundam active',
          cost: 0,
        });
      }

      // GD06-065 SUMO Gold Type: 【Activate･Main】【Once per Turn】④：Set all (Dianna Counter)/(Militia) Blockers active (can't attack).
      if (
        u.cardId === 'GD06-065' &&
        !u.usedAbilitiesThisTurn.includes('GD06-065-unrest') &&
        canPayCost(state, seat, 0, 4) &&
        p.units.some(
          x =>
            x.rested &&
            (unitHasTrait(x, 'Dianna Counter', state, seat) || unitHasTrait(x, 'Militia', state, seat)) &&
            getEffectiveStats(state, seat, x).keywords.blocker
        )
      ) {
        out.push({
          sourceUid: u.uid,
          sourceCardId: u.cardId,
          abilityKey: 'GD06-065-UNREST',
          label: '④: Unrest Dianna/Militia Blockers',
          cost: 4,
        });
      }
    }

    // ST08-015 Davao Base: 【Activate･Main】【Once per Turn】②：1 friendly Unit recovers 2 HP.
    const b = p.base;
    if (
      b &&
      b.cardId === 'ST08-015' &&
      !b.usedAbilitiesThisTurn.includes('ST08-015-heal') &&
      canPayCost(state, seat, 0, 2) &&
      p.units.some(u => u.damage > 0)
    ) {
      out.push({
        sourceUid: b.uid,
        sourceCardId: b.cardId,
        abilityKey: 'ST08-015-HEAL',
        label: '②: Friendly Unit recovers 2 HP',
        cost: 2,
      });
    }
  }

  if (isBattleAction && state.battle) {
    const b = p.base;
    // GD01-127 Gamow: 【Activate･Action】Rest this Base：1 friendly (ZAFT) Unit AP>=5 gains <Breach 3> this battle.
    if (
      b &&
      b.cardId === 'GD01-127' &&
      !b.rested &&
      p.units.some(u => unitHasTrait(u, 'ZAFT', state, seat) && getEffectiveStats(state, seat, u).ap >= 5)
    ) {
      out.push({
        sourceUid: b.uid,
        sourceCardId: b.cardId,
        abilityKey: 'GD01-127-BREACH',
        label: 'Rest Base: ZAFT Unit (5+ AP) gains <Breach 3>',
        cost: 0,
      });
    }

    for (const u of p.units) {
      const inBattle =
        state.battle.attackerUid === u.uid ||
        (state.battle.target.kind === 'unit' && state.battle.target.unitUid === u.uid);
      if (!inBattle) continue;

      // GD05-021 Gundam AGE-2 Double Bullet: 【Activate･Action】【Once per Turn】①：AP+4 this battle.
      if (
        u.cardId === 'GD05-021' &&
        !u.usedAbilitiesThisTurn.includes('GD05-021-ap') &&
        canPayCost(state, seat, 0, 1)
      ) {
        out.push({
          sourceUid: u.uid,
          sourceCardId: u.cardId,
          abilityKey: 'GD05-021-AP',
          label: '①: AP+4 this battle',
          cost: 1,
        });
      }

      // GD05-022 Gundam Schwarzette: 【Activate･Action】Exile 2 Commands from trash：reduce enemy dmg by 2 this battle.
      if (
        u.cardId === 'GD05-022' &&
        p.trash.filter(c => CARDS[c.cardId]?.type === 'COMMAND').length >= 2
      ) {
        out.push({
          sourceUid: u.uid,
          sourceCardId: u.cardId,
          abilityKey: 'GD05-022-SHIELD',
          label: 'Exile 2 Commands: Reduce dmg by 2 this battle',
          cost: 0,
        });
      }

      // GD06-018 Elpeo Ple's Qubeley Mk-II: 【During Pair】【Activate･Action】【Once per Turn】Redirect battle dmg to Neo Zeon Unit/Base.
      if (
        u.cardId === 'GD06-018' &&
        u.pilot !== null &&
        !u.usedAbilitiesThisTurn.includes('GD06-018-redir') &&
        (p.units.some(
          x =>
            x.uid !== u.uid &&
            (unitHasTrait(x, 'Neo Zeon', state, seat) || unitHasTrait(x, 'Long-Range Weapon', state, seat))
        ) ||
          (p.base && CARDS[p.base.cardId]?.traits.includes('Neo Zeon')))
      ) {
        out.push({
          sourceUid: u.uid,
          sourceCardId: u.cardId,
          abilityKey: 'GD06-018-REDIR',
          label: 'Redirect battle damage to Neo Zeon ally/Base',
          cost: 0,
        });
      }
    }
  }

  return out;
}

export function executeExpansionActivate(
  state: GameState,
  seat: Seat,
  sourceUid: string,
  abilityKey: string,
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];
  const u = p.units.find(x => x.uid === sourceUid);

  if (u) {
    if (abilityKey === 'ST02-006-UNREST') {
      payResourceCost(state, seat, 4);
      u.usedAbilitiesThisTurn.push('ST02-006-unrest');
      u.rested = false;
      logEvent(state, 'ACTIVE_UNIT', seat, 'Tallgeese paid ④ and set itself active!', { cardId: u.cardId, unitUid: u.uid });
      return true;
    }

    if (abilityKey === 'GD01-023-PAIR') {
      const opts = h.handOptions(
        state,
        seat,
        d => d.type === 'UNIT' && (d.traits.includes('Zeon') || d.traits.includes('Neo Zeon'))
      );
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'DISCARD_CARDS',
          prompt: "Char's Gelgoog: Discard 1 (Zeon)/(Neo Zeon) Unit to pair a Lv.3 or lower (Newtype) Pilot from trash.",
          sourceCardId: u.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'EXP_GD01_023_DISCARD', data: { unitUid: u.uid } },
        });
      }
      return true;
    }

    if (abilityKey === 'GD04-067-COPY') {
      payResourceCost(state, seat, 1);
      u.usedAbilitiesThisTurn.push('GD04-067-copy');
      const allOpts: ChoiceOption[] = [];
      for (const s of [0, 1] as Seat[]) {
        for (const inst of state.players[s].trash) {
          const d = CARDS[inst.cardId];
          if (d && d.type === 'UNIT' && d.keywords.length > 0) {
            allOpts.push({
              id: `${s}:${inst.uid}`,
              label: `${d.name} (${d.keywords.map(k => (k.amount ? `${k.name} ${k.amount}` : k.name)).join(', ')})`,
              cardId: d.id,
              detail: s === seat ? 'Your Trash' : 'Enemy Trash',
            });
          }
        }
      }
      if (allOpts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: '∀ Gundam: Choose 1 keyword Unit from any trash to copy its keywords & gain AP+1 this turn.',
          sourceCardId: u.cardId,
          min: 1,
          max: 1,
          options: allOpts,
          continuation: { handler: 'EXP_GD04_067_COPY', data: { unitUid: u.uid } },
        });
      }
      return true;
    }

    if (abilityKey === 'GD04-073-BUFF') {
      payResourceCost(state, seat, 1);
      u.usedAbilitiesThisTurn.push('GD04-073-buff');
      u.tempApTurn += 2;
      logEvent(state, 'BUFF_STAT', seat, '∀ Gundam paid ① and gained AP+2 this turn!', {
        cardId: u.cardId,
        unitUid: u.uid,
        slotIndex: u.slotIndex,
        targetSeat: seat,
        targetZone: 'unit',
        detail: 'AP+2 this turn',
      });
      return true;
    }

    if (abilityKey === 'GD05-001-UNREST') {
      const opts = h.unitOptions(state, seat, x => !x.rested);
      if (opts.length >= 2) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'V2 Gundam: Choose 2 active friendly Units to rest to set V2 Gundam active.',
          sourceCardId: u.cardId,
          min: 2,
          max: 2,
          options: opts,
          continuation: { handler: 'EXP_GD05_001_UNREST', data: { unitUid: u.uid } },
        });
      }
      return true;
    }

    if (abilityKey === 'GD06-065-UNREST') {
      payResourceCost(state, seat, 4);
      u.usedAbilitiesThisTurn.push('GD06-065-unrest');
      for (const x of p.units) {
        if (
          (unitHasTrait(x, 'Dianna Counter', state, seat) || unitHasTrait(x, 'Militia', state, seat)) &&
          getEffectiveStats(state, seat, x).keywords.blocker
        ) {
          x.rested = false;
          x.cantAttackThisTurn = true;
        }
      }
      logEvent(state, 'ACTIVE_UNIT', seat, 'SUMO Gold Type set all Dianna Counter / Militia Blockers active!', {
        cardId: u.cardId,
        unitUid: u.uid,
      });
      return true;
    }

    if (abilityKey === 'GD05-021-AP') {
      payResourceCost(state, seat, 1);
      u.usedAbilitiesThisTurn.push('GD05-021-ap');
      u.tempApBattle += 4;
      logEvent(state, 'BUFF_STAT', seat, 'Gundam AGE-2 Double Bullet paid ① for AP+4 this battle!', {
        cardId: u.cardId,
        unitUid: u.uid,
        slotIndex: u.slotIndex,
        targetSeat: seat,
        targetZone: 'unit',
        detail: 'AP+4 this battle',
      });
      return true;
    }

    if (abilityKey === 'GD05-022-SHIELD') {
      const opts = h.trashOptions(state, seat, d => d.type === 'COMMAND');
      if (opts.length >= 2) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Gundam Schwarzette: Choose 2 Command cards in trash to exile for -2 battle damage.',
          sourceCardId: u.cardId,
          min: 2,
          max: 2,
          options: opts,
          continuation: { handler: 'EXP_GD05_022_EXILE', data: { unitUid: u.uid } },
        });
      }
      return true;
    }

    if (abilityKey === 'GD06-018-REDIR') {
      u.usedAbilitiesThisTurn.push('GD06-018-redir');
      const opts: ChoiceOption[] = h.unitOptions(
        state,
        seat,
        x =>
          x.uid !== u.uid &&
          (unitHasTrait(x, 'Neo Zeon', state, seat) || unitHasTrait(x, 'Long-Range Weapon', state, seat))
      );
      if (p.base && CARDS[p.base.cardId]?.traits.includes('Neo Zeon')) {
        opts.push({
          id: 'BASE',
          label: `${CARDS[p.base.cardId].name} (Base)`,
          cardId: p.base.cardId,
          detail: 'Redirect battle damage to Base',
        });
      }
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: "Elpeo Ple's Qubeley Mk-II: Choose a (Neo Zeon) Unit/Base to absorb this battle's damage.",
          sourceCardId: u.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'EXP_GD06_018_REDIR', data: { unitUid: u.uid } },
        });
      }
      return true;
    }
  }

  const b = p.base;
  if (b && b.uid === sourceUid) {
    if (abilityKey === 'ST08-015-HEAL') {
      payResourceCost(state, seat, 2);
      b.usedAbilitiesThisTurn.push('ST08-015-heal');
      const opts = h.unitOptions(state, seat, x => x.damage > 0);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Davao: Choose 1 friendly Unit to recover 2 HP.',
          sourceCardId: b.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'EXP_RECOVER_HP', data: { amount: 2 } },
        });
      }
      return true;
    }

    if (abilityKey === 'GD01-127-BREACH') {
      b.rested = true;
      const opts = h.unitOptions(
        state,
        seat,
        x => unitHasTrait(x, 'ZAFT', state, seat) && getEffectiveStats(state, seat, x).ap >= 5
      );
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Gamow: Choose 1 friendly (ZAFT) Unit with 5+ AP to gain <Breach 3> this battle.',
          sourceCardId: b.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'EXP_GRANT_KW_BATTLE', data: { keyword: { name: 'Breach', amount: 3 }, via: b.cardId } },
        });
      }
      return true;
    }
  }

  return false;
}

// ============================================================
// 2. COMMANDS & BURSTS
// ============================================================

export function resolveExpansionCommand(
  state: GameState,
  seat: Seat,
  cardId: string,
  viaBurst: boolean,
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);

  switch (cardId) {
    case 'GD01-107': {
      // First Contact: 【Burst】Place 1 EX Resource. 【Main】Place 1 rested Resource.
      if (viaBurst) {
        placeExResource(state, seat, false);
        logEvent(state, 'RESOURCE_ADD', seat, 'First Contact 【Burst】 placed 1 EX Resource!', { cardId });
      } else {
        placeResourceFromDeck(state, seat, true);
        logEvent(state, 'RESOURCE_ADD', seat, 'First Contact placed 1 rested Resource!', { cardId });
      }
      return true;
    }
    case 'GD01-113': {
      // The Desert Tiger: Choose 1 friendly (ZAFT) Unit. It gets AP+3 during this turn.
      const opts = h.unitOptions(state, seat, u => unitHasTrait(u, 'ZAFT', state, seat));
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'The Desert Tiger: Choose 1 friendly (ZAFT) Unit to gain AP+3 this turn.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'BUFF_FRIENDLY_AP', data: { amount: 3, scope: 'turn', via: cardId } },
        });
      }
      return true;
    }
    case 'GD01-117': {
      // The Witch and the Bride: Choose 1 enemy Unit with 5 or less HP. Return it to its owner's hand.
      const opts = h.unitOptions(state, oppSeat, u => getEffectiveStats(state, oppSeat, u).currentHp <= 5);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'The Witch and the Bride: Choose 1 enemy Unit with 5 or less HP to bounce to hand.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'BOUNCE_ENEMY_UNIT', data: { via: cardId } },
        });
      }
      return true;
    }
    case 'GD02-103': {
      // AGE Device: 【Main】If you have an (AGE System) Unit in play, place 1 EX Resource.
      if (p.units.some(u => unitHasTrait(u, 'AGE System', state, seat))) {
        placeExResource(state, seat, false);
        logEvent(state, 'RESOURCE_ADD', seat, 'AGE Device placed 1 EX Resource!', { cardId });
      }
      return true;
    }
    case 'GD06-109': {
      // God of War Ghingnham: Deploy 1 rested Turn X (Arms) or Turn X (Legs) token.
      if (p.units.length < 6) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'God of War Ghingnham: Choose which rested Turn X Unit token to deploy.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: [
            { id: 'T-TURN-X-ARMS', label: 'Turn X (Arms) (2/3)', cardId: 'GD06-019', detail: 'Ghingnham Fleet • Rested' },
            { id: 'T-TURN-X-LEGS', label: 'Turn X (Legs) (3/2)', cardId: 'GD06-019', detail: 'Ghingnham Fleet • Rested' },
          ],
          continuation: { handler: 'EXP_DEPLOY_TOKEN_CHOICE', data: { rested: true } },
        });
      }
      return true;
    }
    case 'GD06-110': {
      // Familial Love: Choose 1 friendly Unit -> AP+2 this battle. Then if <=3 cards in hand, draw 1.
      const opts = h.unitOptions(state, seat);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Familial Love: Choose 1 friendly Unit to gain AP+2 this battle.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'EXP_GD06_110_BUFF', data: { via: cardId } },
        });
      }
      return true;
    }
    case 'ST02-014': {
      // Siege Ploy: Choose 1 enemy Unit with 5 or less HP. Rest it.
      const opts = h.unitOptions(state, oppSeat, u => getEffectiveStats(state, oppSeat, u).currentHp <= 5);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Siege Ploy: Choose 1 enemy Unit with 5 or less HP to rest.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'REST_ENEMY_UNITS', data: { via: cardId } },
        });
      }
      return true;
    }
    case 'ST08-013': {
      // Lady Luck: Deal 1 damage to 1 enemy Unit (2 if friendly (Mafty) Link Unit in play).
      const hasMaftyLink = p.units.some(u => unitHasTrait(u, 'Mafty', state, seat) && isUnitLinked(u));
      const amt = hasMaftyLink ? 2 : 1;
      const opts = h.unitOptions(state, oppSeat);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: `Lady Luck: Choose 1 enemy Unit to deal ${amt} damage.`,
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: amt, via: cardId } },
        });
      }
      return true;
    }
    default:
      return false;
  }
}

export function handleExpansionBurst(
  state: GameState,
  seat: Seat,
  cardUid: string,
  cardId: string,
  owner: Seat,
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];
  if (cardId === 'GD03-017') {
    // Kämpfer (UNIT Burst!): Choose 1 (Cyclops Team) Pilot card from trash -> add to hand. (Unit itself goes to trash.)
    p.trash.push({ uid: cardUid, cardId, owner });
    const opts = h.trashOptions(state, seat, d => d.type === 'PILOT' && d.traits.includes('Cyclops Team'));
    if (opts.length > 0) {
      h.setPending(state, {
        seat,
        kind: 'SELECT_TARGET',
        prompt: 'Kämpfer 【Burst】: Choose 1 (Cyclops Team) Pilot from your trash to add to hand.',
        sourceCardId: cardId,
        min: 1,
        max: 1,
        options: opts,
        continuation: { handler: 'ADD_TRASH_TO_HAND', data: { via: cardId } },
      });
    }
    return true;
  }
  if (cardId === 'GD02-103') {
    // AGE Device 【Burst】: Choose 1 (Asuno Family) Pilot card from trash -> add to hand.
    p.trash.push({ uid: cardUid, cardId, owner });
    const opts = h.trashOptions(state, seat, d => d.type === 'PILOT' && d.traits.includes('Asuno Family'));
    if (opts.length > 0) {
      h.setPending(state, {
        seat,
        kind: 'SELECT_TARGET',
        prompt: 'AGE Device 【Burst】: Choose 1 (Asuno Family) Pilot from trash to add to hand.',
        sourceCardId: cardId,
        min: 1,
        max: 1,
        options: opts,
        continuation: { handler: 'ADD_TRASH_TO_HAND', data: { via: cardId } },
      });
    }
    return true;
  }
  if (cardId === 'GD06-110') {
    // Familial Love 【Burst】: Add this card to your hand.
    p.hand.push(refreshHiddenUid(state, { uid: cardUid, cardId, owner }));
    return true;
  }
  return false;
}

// ============================================================
// 3. BASE DEPLOY, UNIT DEPLOY, PAIR/LINK, ATTACK, DESTROYED
// ============================================================

export function onExpansionBaseDeployed(
  state: GameState,
  seat: Seat,
  cardId: string,
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);

  if (cardId === 'GD01-125') {
    // Zanzibar: If your turn, may deploy 1 (Zeon) Unit Lv<=4 from hand.
    if (state.activeSeat === seat && p.units.length < 6) {
      const opts = h.handOptions(state, seat, d => d.type === 'UNIT' && d.traits.includes('Zeon') && d.level <= 4);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Zanzibar: You may deploy 1 Lv.4 or lower (Zeon) Unit from your hand.',
          sourceCardId: cardId,
          min: 0,
          max: 1,
          options: opts,
          continuation: { handler: 'DEPLOY_FROM_HAND_FREE', data: {} },
        });
      }
    }
    return true;
  }

  if (cardId === 'GD04-127') {
    // Freeden II: If >=7 (Vulture) cards in trash, destroy 1 enemy Unit AP<=2.
    const vCount = p.trash.filter(c => CARDS[c.cardId]?.traits.includes('Vulture')).length;
    if (vCount >= 7) {
      const opts = h.unitOptions(state, oppSeat, u => getEffectiveStats(state, oppSeat, u).ap <= 2);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Freeden II: Choose 1 enemy Unit with 2 or less AP to destroy.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DESTROY_ENEMY_UNIT', data: { via: cardId } },
        });
      }
    }
    return true;
  }

  if (cardId === 'GD06-126') {
    // Skipjack-class Warship: If friendly (Gjallarhorn) Unit in play, deal 1 dmg to 1 damaged enemy Unit.
    if (p.units.some(u => unitHasTrait(u, 'Gjallarhorn', state, seat))) {
      const opts = h.unitOptions(state, oppSeat, u => u.damage > 0);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Skipjack-class Warship: Choose 1 damaged enemy Unit to deal 1 damage.',
          sourceCardId: cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: cardId } },
        });
      }
    }
    return true;
  }

  return false;
}

export function onExpansionUnitDeployed(
  state: GameState,
  seat: Seat,
  u: UnitInPlay,
  h: ExpansionHelpers
): void {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);

  // Observer: GD04-033 Neo Zeong — when Neo Zeong or any friendly (Neo Zeon) Unit is deployed, deal 3 dmg to 1 enemy Unit!
  if (u.cardId === 'GD04-033' || unitHasTrait(u, 'Neo Zeon', state, seat)) {
    for (const nz of p.units) {
      if (nz.cardId === 'GD04-033') {
        pushTrigger(state, seat, 'EXP_GD04_033_PING', { sourceUid: nz.uid });
      }
    }
  }

  switch (u.cardId) {
    case 'GD01-049': {
      // Blitz Gundam: Choose 1 friendly (ZAFT) Unit AP>=5 -> gains <First Strike> this turn.
      const opts = h.unitOptions(
        state,
        seat,
        x => unitHasTrait(x, 'ZAFT', state, seat) && getEffectiveStats(state, seat, x).ap >= 5
      );
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Blitz Gundam: Choose 1 friendly (ZAFT) Unit with 5+ AP to gain <First Strike> this turn.',
          sourceCardId: u.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'EXP_GRANT_KW_TURN', data: { keyword: { name: 'First Strike' }, via: u.cardId } },
        });
      }
      return;
    }
    case 'GD01-075': {
      // Darilbalde: Choose 1 enemy Unit with 1 HP -> bounce to hand.
      const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp === 1);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Darilbalde: Choose 1 enemy Unit with 1 HP to return to hand.',
          sourceCardId: u.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'BOUNCE_ENEMY_UNIT', data: { via: u.cardId } },
        });
      }
      return;
    }
    case 'GD02-020': {
      // Elmeth: Look top 5 -> reveal 1 green (Zeon) Pilot to hand.
      h.startLookAndPick(
        state,
        seat,
        5,
        u.cardId,
        'Elmeth: Reveal 1 green (Zeon) Pilot card from the top 5 cards to add to hand.',
        d => d.type === 'PILOT' && d.color === 'Green' && d.traits.includes('Zeon'),
        'bottom'
      );
      return;
    }
    case 'GD02-021': {
      // Gundam AGE-1 Normal: May discard 1 green (Earth Federation) Unit -> place 1 EX Resource, then if Lv>=7 draw 1.
      const opts = h.handOptions(
        state,
        seat,
        d => d.type === 'UNIT' && d.color === 'Green' && d.traits.includes('Earth Federation')
      );
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'DISCARD_CARDS',
          prompt: 'Gundam AGE-1 Normal: You may discard 1 green (Earth Federation) Unit to place 1 EX Resource (and draw 1 at Lv.7+).',
          sourceCardId: u.cardId,
          min: 0,
          max: 1,
          options: opts,
          continuation: { handler: 'EXP_GD02_021_RAMP', data: {} },
        });
      }
      return;
    }
    case 'GD02-060': {
      // Gundam Leopard: If >=7 cards in trash, rest 1 enemy Unit Lv<=4.
      if (p.trash.length >= 7) {
        const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= 4);
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: 'Gundam Leopard: Choose 1 enemy Unit Lv.4 or lower to rest.',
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
    case 'GD02-070': {
      // Gundam Kimaris: If >=4 (Gjallarhorn) cards in trash, draw 2 then discard 2.
      const gjCount = p.trash.filter(c => CARDS[c.cardId]?.traits.includes('Gjallarhorn')).length;
      if (gjCount >= 4) {
        drawCards(state, seat, 2, true);
        if (state.winner === null && p.hand.length > 0) {
          const n = Math.min(2, p.hand.length);
          h.setPending(state, {
            seat,
            kind: 'DISCARD_CARDS',
            prompt: `Gundam Kimaris: Choose ${n} card${n > 1 ? 's' : ''} to discard.`,
            sourceCardId: u.cardId,
            min: n,
            max: n,
            options: h.handOptions(state, seat),
            continuation: { handler: 'DISCARD_SELECTED', data: {} },
          });
        }
      }
      return;
    }
    case 'GD04-002': {
      // Penelope (Flight Form): During this turn when EF Unit destroys enemy Unit with battle dmg, rest enemy Unit HP<=5.
      p.penelopeRestOnKillThisTurn = true;
      return;
    }
    case 'GD04-024': {
      // Gundam Aerial Rebuild (Green): Look top 3 -> reveal 1 (Academy) Unit or Command to hand.
      h.startLookAndPick(
        state,
        seat,
        3,
        u.cardId,
        'Gundam Aerial Rebuild: Reveal 1 (Academy) Unit or Command card from top 3 to add to hand.',
        d => (d.type === 'UNIT' || d.type === 'COMMAND') && d.traits.includes('Academy'),
        'bottom'
      );
      return;
    }
    case 'GD05-018': {
      // Gundam Calibarn: 【Deploy】Place 3 EX Resources!
      let placed = 0;
      for (let i = 0; i < 3; i++) {
        if (placeExResource(state, seat, false)) placed++;
      }
      if (placed > 0) {
        logEvent(state, 'RESOURCE_ADD', seat, `Gundam Calibarn placed ${placed} EX Resource${placed > 1 ? 's' : ''}!`, {
          cardId: u.cardId,
          unitUid: u.uid,
        });
      }
      return;
    }
    case 'GD06-033': {
      // ZZ Gundam: 【Deploy】Deal 2 damage to ALL enemy Units (boosted to 3 by ZZ's own AEUG +1 passive!).
      const targets = [...state.players[oppSeat].units];
      for (const eu of targets) {
        dealDamageToUnit(state, oppSeat, eu.uid, 2, {
          isBattle: false,
          sourceSeat: seat,
          sourceUnitUid: u.uid,
          sourceCardId: u.cardId,
          sourceTraits: getCardOrTokenMeta(u.cardId).traits,
          via: u.cardId,
        });
      }
      return;
    }
    case 'GD06-034': {
      // Gundam Bael: If >=4 (Gjallarhorn) in trash, look top 4 -> may deploy 1 Lv<=6 (Gjallarhorn)/(Tekkadan) Unit!
      const gjCount = p.trash.filter(c => CARDS[c.cardId]?.traits.includes('Gjallarhorn')).length;
      if (gjCount >= 4 && p.deck.length > 0 && p.units.length < 6) {
        const looked = p.deck.splice(0, Math.min(4, p.deck.length));
        const matching = looked.filter(inst => {
          const d = CARDS[inst.cardId];
          return (
            d &&
            d.type === 'UNIT' &&
            d.level <= 6 &&
            (d.traits.includes('Gjallarhorn') || d.traits.includes('Tekkadan'))
          );
        });
        if (matching.length === 0) {
          const sh = shuffleDeterministic(looked, state.rngSeed);
          state.rngSeed = sh.nextSeed;
          p.deck.push(...sh.items);
        } else {
          h.setPending(state, {
            seat,
            kind: 'LOOK_AND_PICK',
            prompt: 'Gundam Bael: You may deploy 1 Lv.6 or lower (Gjallarhorn)/(Tekkadan) Unit from the top 4 cards.',
            sourceCardId: u.cardId,
            min: 0,
            max: 1,
            options: matching.map(inst => ({
              id: inst.uid,
              label: CARDS[inst.cardId].name,
              cardId: inst.cardId,
              detail: `Lv.${CARDS[inst.cardId].level} • Deploy Free`,
            })),
            continuation: { handler: 'EXP_LOOK_AND_DEPLOY', data: { lookedCards: looked } },
          });
        }
      }
      return;
    }
    default:
      return;
  }
}

export function onExpansionUnitPaired(
  state: GameState,
  seat: Seat,
  u: UnitInPlay,
  _pilotCardId: string,
  h: ExpansionHelpers
): void {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  const linked = isUnitLinked(u);

  // Unit 【When Paired】 / 【When Linked】 triggers
  switch (u.cardId) {
    case 'GD01-012': {
      // Zechs' Leo: Rest 1 enemy Unit HP<=3
      const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp <= 3);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: "Zechs' Leo: Choose 1 enemy Unit with 3 or less HP to rest.",
          sourceCardId: u.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'REST_ENEMY_UNITS', data: { via: u.cardId } },
        });
      }
      break;
    }
    case 'GD01-045': {
      // Duel Gundam (Assault Shroud): Look top 3 -> may deploy 1 Lv<=4 (ZAFT) Unit!
      if (p.deck.length > 0 && p.units.length < 6) {
        const looked = p.deck.splice(0, Math.min(3, p.deck.length));
        const matching = looked.filter(inst => {
          const d = CARDS[inst.cardId];
          return d && d.type === 'UNIT' && d.level <= 4 && d.traits.includes('ZAFT');
        });
        if (matching.length === 0) {
          const sh = shuffleDeterministic(looked, state.rngSeed);
          state.rngSeed = sh.nextSeed;
          p.deck.push(...sh.items);
        } else {
          h.setPending(state, {
            seat,
            kind: 'LOOK_AND_PICK',
            prompt: 'Duel Gundam (Assault Shroud): You may deploy 1 Lv.4 or lower (ZAFT) Unit from top 3.',
            sourceCardId: u.cardId,
            min: 0,
            max: 1,
            options: matching.map(inst => ({
              id: inst.uid,
              label: CARDS[inst.cardId].name,
              cardId: inst.cardId,
              detail: `Lv.${CARDS[inst.cardId].level} • Deploy Free`,
            })),
            continuation: { handler: 'EXP_LOOK_AND_DEPLOY', data: { lookedCards: looked } },
          });
        }
      }
      break;
    }
    case 'GD03-001': {
      // Gundam NT-1: Deal 1 dmg to 1 rested enemy Unit; if destroyed, draw 1.
      const opts = h.unitOptions(state, oppSeat, x => x.rested);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Gundam NT-1: Choose 1 rested enemy Unit to deal 1 damage (draw 1 if destroyed).',
          sourceCardId: u.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'EXP_GD03_001_PING', data: { sourceUid: u.uid } },
        });
      }
      break;
    }
    case 'GD03-017': {
      // Kämpfer: 【When Paired･(Cyclops Team) Pilot】All (Cyclops Team) Units may attack active AP<=5 this turn.
      if (pilotHasTrait(u, 'Cyclops Team')) {
        for (const ally of p.units) {
          if (unitHasTrait(ally, 'Cyclops Team', state, seat)) {
            ally.canAttackActiveThisTurn = { maxTargetAp: 5 };
          }
        }
        logEvent(state, 'BUFF_STAT', seat, 'Kämpfer allowed all (Cyclops Team) Units to target active Units (AP≤5)!', {
          cardId: u.cardId,
          unitUid: u.uid,
        });
      }
      break;
    }
    case 'GD03-019': {
      // Gundam AGE-2 Normal: 【When Linked】Place 1 EX Resource.
      if (linked) {
        placeExResource(state, seat, false);
        logEvent(state, 'RESOURCE_ADD', seat, 'Gundam AGE-2 Normal placed 1 EX Resource!', { cardId: u.cardId });
      }
      break;
    }
    case 'GD03-036': {
      // Xi Gundam (Flight Form): 【When Linked】Deal 1 damage to ALL enemy Units.
      if (linked) {
        const targets = [...state.players[oppSeat].units];
        for (const eu of targets) {
          dealDamageToUnit(state, oppSeat, eu.uid, 1, {
            isBattle: false,
            sourceSeat: seat,
            sourceUnitUid: u.uid,
            sourceCardId: u.cardId,
            via: u.cardId,
          });
        }
      }
      break;
    }
    case 'GD03-054': {
      // Zeydra: 【When Paired･(X-Rounder) Pilot】May exile 4 (Vagan) cards from trash -> destroy enemy Unit Lv<=4.
      if (pilotHasTrait(u, 'X-Rounder')) {
        const vOpts = h.trashOptions(state, seat, d => d.traits.includes('Vagan'));
        const eOpts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= 4);
        if (vOpts.length >= 4 && eOpts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: 'Zeydra: You may exile 4 (Vagan) cards from trash to destroy 1 enemy Unit Lv.4 or lower.',
            sourceCardId: u.cardId,
            min: 0,
            max: 4,
            allowedCounts: [0, 4],
            options: vOpts,
            continuation: { handler: 'EXP_GD03_054_EXILE', data: {} },
          });
        }
      }
      break;
    }
    case 'GD04-017': {
      // Zeong: 【When Paired･(Newtype) Pilot】Deploy 2 Wire-Guided Arm (2/1) tokens.
      if (pilotHasTrait(u, 'Newtype')) {
        deployUnitToken(state, seat, 'T-WIRE-ARM', false);
        deployUnitToken(state, seat, 'T-WIRE-ARM', false);
      }
      break;
    }
    case 'GD06-036': {
      // Gundam Vidar: 【When Linked】Deal 1 damage to 1 enemy Unit.
      if (linked) {
        const opts = h.unitOptions(state, oppSeat);
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: 'Gundam Vidar: Choose 1 enemy Unit to deal 1 damage.',
            sourceCardId: u.cardId,
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: u.cardId } },
          });
        }
      }
      break;
    }
    case 'GD06-038':
    case 'ST08-001': {
      // Gundam Kimaris Vidar & Xi Gundam (LR): 【When Paired】Choose 1 enemy Unit with highest Lv -> deal 3 damage!
      const enemies = state.players[oppSeat].units;
      if (enemies.length > 0) {
        const maxLv = Math.max(...enemies.map(e => getEffectiveStats(state, oppSeat, e).level));
        const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level === maxLv);
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: `${CARDS[u.cardId].name}: Choose 1 highest-Lv enemy Unit (Lv.${maxLv}) to deal 3 damage.`,
            sourceCardId: u.cardId,
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 3, via: u.cardId } },
          });
        }
      }
      break;
    }
    default:
      break;
  }
}

export function onExpansionAttack(
  state: GameState,
  seat: Seat,
  u: UnitInPlay,
  h: ExpansionHelpers
): void {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);
  const stats = getEffectiveStats(state, seat, u);

  switch (u.cardId) {
    case 'GD02-005': {
      // Tallgeese R: 【During Link】【Attack】Rest 1 enemy Unit HP<=2.
      if (stats.isLinked) {
        const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp <= 2);
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: 'Tallgeese: Choose 1 enemy Unit with 2 or less HP to rest.',
            sourceCardId: u.cardId,
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'REST_ENEMY_UNITS', data: { via: u.cardId } },
          });
        }
      }
      break;
    }
    case 'GD03-018': {
      // Altron Gundam: 【Attack】Choose 1 enemy Unit with <Blocker> -> deal 5 damage!
      const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).keywords.blocker);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Altron Gundam: Choose 1 enemy Unit with <Blocker> to deal 5 damage.',
          sourceCardId: u.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 5, via: u.cardId } },
        });
      }
      break;
    }
    case 'GD03-033': {
      // Providence Gundam: 【Attack】Deal 1 damage to 1 enemy Unit for each 4 AP this Unit has.
      const amt = Math.floor(stats.ap / 4);
      if (amt > 0) {
        const opts = h.unitOptions(state, oppSeat);
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: `Providence Gundam: Choose 1 enemy Unit to deal ${amt} damage.`,
            sourceCardId: u.cardId,
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: amt, via: u.cardId } },
          });
        }
      }
      break;
    }
    case 'GD03-059': {
      // Zedas R: 【Attack】May exile 1 (Vagan) card from trash -> 1 (Vagan) Unit AP+2 this turn.
      const vOpts = h.trashOptions(state, seat, d => d.traits.includes('Vagan'));
      if (vOpts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Zedas R: You may exile 1 (Vagan) card from trash to give 1 (Vagan) Unit AP+2 this turn.',
          sourceCardId: u.cardId,
          min: 0,
          max: 1,
          options: vOpts,
          continuation: { handler: 'EXP_GD03_059_EXILE', data: {} },
        });
      }
      break;
    }
    case 'GD04-003': {
      // Victory Gundam: 【Attack】If >=3 (League Militaire) Units in play, draw 1.
      if (p.units.filter(x => unitHasTrait(x, 'League Militaire', state, seat)).length >= 3) {
        drawCards(state, seat, 1, true);
      }
      break;
    }
    case 'GD04-049': {
      // Gundam DX: 【During Pair】【Attack】Attacking player: may exile 7 (Vulture) from trash -> destroy enemy Unit/Base Lv<=8!
      if (u.pilot !== null && state.battle?.target.kind === 'player') {
        const vOpts = h.trashOptions(state, seat, d => d.traits.includes('Vulture'));
        const opp = state.players[oppSeat];
        const hasTarget =
          opp.units.some(x => getEffectiveStats(state, oppSeat, x).level <= 8) ||
          (opp.base !== null && getCardOrTokenMeta(opp.base.cardId).level <= 8);
        if (vOpts.length >= 7 && hasTarget) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: 'Gundam DX Satellite Cannon: Exile 7 (Vulture) cards from trash to destroy 1 enemy Unit/Base Lv.8 or lower?',
            sourceCardId: u.cardId,
            min: 0,
            max: 7,
            allowedCounts: [0, 7],
            options: vOpts,
            continuation: { handler: 'EXP_GD04_049_SATELLITE', data: {} },
          });
        }
      }
      break;
    }
    case 'GD06-019': {
      // Turn X: 【Attack】If no (Ghingnham Fleet) Unit tokens in play, deploy rested Turn X Arms & Legs!
      const hasToken = p.units.some(x => x.isToken && unitHasTrait(x, 'Ghingnham Fleet', state, seat));
      if (!hasToken) {
        deployUnitToken(state, seat, 'T-TURN-X-ARMS', true);
        deployUnitToken(state, seat, 'T-TURN-X-LEGS', true);
      }
      break;
    }
    case 'GD06-046': {
      // Hyaku-Shiki: 【Attack】Choose 1 other (Gundam Team) Unit -> AP+2 this turn.
      const opts = h.unitOptions(state, seat, x => x.uid !== u.uid && unitHasTrait(x, 'Gundam Team', state, seat));
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Hyaku-Shiki: Choose 1 other (Gundam Team) Unit to gain AP+2 this turn.',
          sourceCardId: u.cardId,
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'BUFF_FRIENDLY_AP', data: { amount: 2, scope: 'turn', via: u.cardId } },
        });
      }
      break;
    }
    case 'ST08-004': {
      // Messer Type-F01: 【Attack】If attacking an enemy Unit, deal 1 damage to 1 enemy Unit.
      if (state.battle?.target.kind === 'unit') {
        const opts = h.unitOptions(state, oppSeat);
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: 'Messer Type-F01: Choose 1 enemy Unit to deal 1 damage.',
            sourceCardId: u.cardId,
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: u.cardId } },
          });
        }
      }
      break;
    }
    case 'ST08-006': {
      // Penelope: 【During Pair】【Attack】【Once per Turn】Attacking player: bottom-deck 1 (Earth Federation) Unit from hand -> draw 2.
      if (
        u.pilot !== null &&
        state.battle?.target.kind === 'player' &&
        !u.usedAbilitiesThisTurn.includes('ST08-006-draw')
      ) {
        const opts = h.handOptions(state, seat, d => d.type === 'UNIT' && d.traits.includes('Earth Federation'));
        if (opts.length > 0) {
          u.usedAbilitiesThisTurn.push('ST08-006-draw');
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: 'Penelope: Reveal 1 (Earth Federation) Unit from hand to bottom-deck and draw 2.',
            sourceCardId: u.cardId,
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'EXP_ST08_006_DRAW', data: {} },
          });
        }
      }
      break;
    }
    default:
      break;
  }
}

export function onExpansionUnitDestroyed(
  state: GameState,
  seat: Seat,
  data: Record<string, unknown>,
  h: ExpansionHelpers
): void {
  const cardId = data.cardId as string;
  const wasLinked = Boolean(data.wasLinked);
  const wasPaired = Boolean(data.wasPaired);
  const pilotCardId = data.pilotCardId as string | null;

  if (cardId === 'GD02-056' && wasPaired && pilotCardId && CARDS[pilotCardId]?.traits.includes('Vulture')) {
    // Gundam X (Lv4): Return 1 Lv>=5 (Vulture) Unit from trash to hand.
    const opts = h.trashOptions(state, seat, d => d.type === 'UNIT' && d.traits.includes('Vulture') && d.level >= 5);
    if (opts.length > 0) {
      h.setPending(state, {
        seat,
        kind: 'SELECT_TARGET',
        prompt: 'Gundam X: Choose 1 Lv.5 or higher (Vulture) Unit from trash to add to hand.',
        sourceCardId: cardId,
        min: 1,
        max: 1,
        options: opts,
        continuation: { handler: 'ADD_TRASH_TO_HAND', data: { via: cardId } },
      });
    }
  }

  if (cardId === 'GD04-017') {
    // Zeong: 【Destroyed】Deploy 1 rested Zeong (Head) (3/1) token!
    deployUnitToken(state, seat, 'T-ZEONG-HEAD', true);
  }

  if (cardId === 'GD04-019') {
    // GN Armor Type-D (Trans-Am): 【Destroyed】Look top 3 -> reveal 1 Lv<=5 (CB) Unit to hand.
    h.startLookAndPick(
      state,
      seat,
      3,
      cardId,
      'GN Armor Type-D (Trans-Am): Reveal 1 Lv.5 or lower (CB) Unit from top 3 to add to hand.',
      d => d.type === 'UNIT' && d.traits.includes('CB') && d.level <= 5,
      'bottom'
    );
  }

  if (pilotCardId === 'GD06-088' && wasLinked) {
    // Judau Ashta: 【During Link】【Destroyed】Return 1 Lv<=2 (Gundam Team) Unit from trash to hand.
    const opts = h.trashOptions(state, seat, d => d.type === 'UNIT' && d.traits.includes('Gundam Team') && d.level <= 2);
    if (opts.length > 0) {
      h.setPending(state, {
        seat,
        kind: 'SELECT_TARGET',
        prompt: 'Judau Ashta: Choose 1 Lv.2 or lower (Gundam Team) Unit from trash to add to hand.',
        sourceCardId: pilotCardId,
        min: 1,
        max: 1,
        options: opts,
        continuation: { handler: 'ADD_TRASH_TO_HAND', data: { via: pilotCardId } },
      });
    }
  }
}

export function onExpansionAttackerDestroyedEnemyUnit(
  state: GameState,
  attackerSeat: Seat,
  attacker: UnitInPlay,
  isBattleDamage: boolean
): void {
  if (!isBattleDamage || state.activeSeat !== attackerSeat) return;
  const p = state.players[attackerSeat];

  // GD02-002 Gundam Epyon: 【During Link】【Once per Turn】When ANY of your Units destroys an enemy Unit with battle dmg, set Epyon active!
  for (const u of p.units) {
    if (u.cardId === 'GD02-002' && isUnitLinked(u) && !u.usedAbilitiesThisTurn.includes('GD02-002-unrest')) {
      u.usedAbilitiesThisTurn.push('GD02-002-unrest');
      u.rested = false;
      logEvent(state, 'ACTIVE_UNIT', attackerSeat, 'Gundam Epyon set itself active after a battle KO!', {
        cardId: u.cardId,
        unitUid: u.uid,
      });
    }
  }

  // ST02-011 Zechs Merquise: 【During Link】When this Unit destroys an enemy Unit with battle damage, draw 1.
  if (attacker.pilot?.cardId === 'ST02-011' && isUnitLinked(attacker)) {
    drawCards(state, attackerSeat, 1, true, 'ST02-011');
  }

  // GD01-094 Yzak Jule: 【Once per Turn】When enemy Link Unit destroyed with damage while attacking, draw 1.
  if (attacker.pilot?.cardId === 'GD01-094' && !attacker.usedAbilitiesThisTurn.includes('GD01-094-draw')) {
    attacker.usedAbilitiesThisTurn.push('GD01-094-draw');
    drawCards(state, attackerSeat, 1, true, 'GD01-094');
  }

  // GD06-035 Zeta Gundam (Red): 【Once per Turn】When destroying enemy Unit with battle dmg, deal 2 dmg to 1 enemy Unit AP<=3.
  if (attacker.cardId === 'GD06-035' && !attacker.usedAbilitiesThisTurn.includes('GD06-035-burn')) {
    attacker.usedAbilitiesThisTurn.push('GD06-035-burn');
    pushTrigger(state, attackerSeat, 'EXP_GD06_035_BURN', { sourceUid: attacker.uid });
  }

  // GD04-002 Penelope (Flight Form): During deploy turn, when EF Unit destroys enemy Unit with battle dmg, rest enemy Unit HP<=5.
  if (p.penelopeRestOnKillThisTurn && unitHasTrait(attacker, 'Earth Federation', state, attackerSeat)) {
    pushTrigger(state, attackerSeat, 'EXP_GD04_002_REST', {});
  }
}

// ============================================================
// 4. EXPANSION TRIGGER & PENDING-CHOICE DISPATCHERS
// ============================================================

export function handleExpansionTrigger(
  state: GameState,
  seat: Seat,
  handler: string,
  data: Record<string, unknown>,
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);

  switch (handler) {
    case 'GD04_124_EX_BUFF': {
      const opts = h.unitOptions(state, seat, x => unitHasTrait(x, 'Academy', state, seat));
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: '9th Tactical Testing Sector: Choose 1 friendly (Academy) Unit to gain AP+2 this turn.',
          sourceCardId: 'GD04-124',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'BUFF_FRIENDLY_AP', data: { amount: 2, scope: 'turn', via: 'GD04-124' } },
        });
      }
      return true;
    }
    case 'GD05_018_EX_SHIELD': {
      const opts = h.unitOptions(state, seat);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Gundam Calibarn: You may choose 1 friendly Unit to reduce enemy damage by 3 this turn.',
          sourceCardId: 'GD05-018',
          min: 0,
          max: 1,
          options: opts,
          continuation: { handler: 'EXP_GD05_018_SHIELD', data: {} },
        });
      }
      return true;
    }
    case 'GD04_018_PLACE_EX': {
      placeExResource(state, seat, false);
      logEvent(state, 'RESOURCE_ADD', seat, 'Gundam Pharact placed 1 EX Resource!', { cardId: 'GD04-018' });
      return true;
    }
    case 'GD06_125_RETALIATE': {
      const opts = h.unitOptions(state, oppSeat);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Argama: Choose 1 enemy Unit to deal 1 damage.',
          sourceCardId: 'GD06-125',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: 'GD06-125' } },
        });
      }
      return true;
    }
    case 'GD03_049_SHIELD_KILL': {
      const enemies = state.players[oppSeat].units;
      if (enemies.length > 0) {
        const minHp = Math.min(...enemies.map(e => getEffectiveStats(state, oppSeat, e).currentHp));
        const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp === minHp);
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: `Gundam Exia (Trans-Am): Choose 1 lowest-HP enemy Unit (${minHp} HP) to destroy.`,
            sourceCardId: 'GD03-049',
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'DESTROY_ENEMY_UNIT', data: { via: 'GD03-049' } },
          });
        }
      }
      return true;
    }
    case 'GD06_089_ACTIVE_UNLOCK': {
      const opts = h.unitOptions(state, seat, x => unitHasTrait(x, 'Gjallarhorn', state, seat));
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'McGillis Fareed: Choose 1 (Gjallarhorn) Unit to attack active enemy Units Lv.5 or lower this turn.',
          sourceCardId: 'GD06-089',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'EXP_GRANT_ACTIVE_ATTACK', data: { rule: { maxTargetLv: 5 }, via: 'GD06-089' } },
        });
      }
      return true;
    }
    case 'EXP_GD04_033_PING': {
      const opts = h.unitOptions(state, oppSeat);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Neo Zeong: Choose 1 enemy Unit to deal 3 damage.',
          sourceCardId: 'GD04-033',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 3, via: 'GD04-033' } },
        });
      }
      return true;
    }
    case 'EXP_GD06_035_BURN': {
      const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).ap <= 3);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Zeta Gundam: Choose 1 enemy Unit with 3 or less AP to deal 2 damage.',
          sourceCardId: 'GD06-035',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 2, via: 'GD06-035' } },
        });
      }
      return true;
    }
    case 'EXP_GD04_002_REST': {
      const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp <= 5);
      if (opts.length > 0) {
        h.setPending(state, {
          seat,
          kind: 'SELECT_TARGET',
          prompt: 'Penelope (Flight Form): Choose 1 enemy Unit with 5 or less HP to rest.',
          sourceCardId: 'GD04-002',
          min: 1,
          max: 1,
          options: opts,
          continuation: { handler: 'REST_ENEMY_UNITS', data: { via: 'GD04-002' } },
        });
      }
      return true;
    }
    case 'EXP_PILOT_PAIR_TRIGGER': {
      const unitUid = data.unitUid as string;
      const pilotCardId = data.pilotCardId as string;
      const linked = Boolean(data.linked);
      const u = p.units.find(x => x.uid === unitUid);
      if (!u) return true;

      switch (pilotCardId) {
        case 'GD01-095': {
          // Dearka Elthman: 【When Linked】Discard 1. If you do, draw 1.
          if (linked && p.hand.length > 0) {
            h.setPending(state, {
              seat,
              kind: 'DISCARD_CARDS',
              prompt: 'Dearka Elthman: Discard 1 card to draw 1.',
              sourceCardId: pilotCardId,
              min: 1,
              max: 1,
              options: h.handOptions(state, seat),
              continuation: { handler: 'EXP_DISCARD_THEN_DRAW', data: { drawCount: 1 } },
            });
          }
          break;
        }
        case 'GD02-088': {
          // Flit Asuno: 【When Linked】Look top 3 -> reveal green (Earth Federation) Unit or "AGE Device" to hand.
          if (linked) {
            h.startLookAndPick(
              state,
              seat,
              3,
              pilotCardId,
              'Flit Asuno: Reveal 1 green (Earth Federation) Unit or AGE Device from top 3 to add to hand.',
              d => (d.type === 'UNIT' && d.color === 'Green' && d.traits.includes('Earth Federation')) || d.name.includes('AGE Device'),
              'bottom'
            );
          }
          break;
        }
        case 'GD02-089': {
          // Lalah Sune: 【When Paired】Choose 1 other (Zeon) Link Unit -> gains <Breach 1> this turn.
          const opts = h.unitOptions(
            state,
            seat,
            x => x.uid !== u.uid && unitHasTrait(x, 'Zeon', state, seat) && isUnitLinked(x)
          );
          if (opts.length > 0) {
            h.setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Lalah Sune: Choose 1 other (Zeon) Link Unit to gain <Breach 1> this turn.',
              sourceCardId: pilotCardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'EXP_GRANT_KW_TURN', data: { keyword: { name: 'Breach', amount: 1 }, via: pilotCardId } },
            });
          }
          break;
        }
        case 'GD02-094': {
          // Garrod Ran & Tiffa Adill: 【When Paired】May discard 1 -> look top 3, reveal 1 (Vulture) Unit to hand.
          if (p.hand.length > 0 && p.deck.length > 0) {
            h.setPending(state, {
              seat,
              kind: 'DISCARD_CARDS',
              prompt: 'Garrod Ran & Tiffa Adill: You may discard 1 card to look at top 3 for a (Vulture) Unit.',
              sourceCardId: pilotCardId,
              min: 0,
              max: 1,
              options: h.handOptions(state, seat),
              continuation: { handler: 'EXP_GD02_094_DISCARD', data: {} },
            });
          }
          break;
        }
        case 'GD03-091': {
          // Rau Le Creuset: 【When Linked】Choose 1 (ZAFT) Base from trash -> add to hand.
          if (linked) {
            const opts = h.trashOptions(state, seat, d => d.type === 'BASE' && d.traits.includes('ZAFT'));
            if (opts.length > 0) {
              h.setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Rau Le Creuset: Choose 1 (ZAFT) Base from trash to add to hand.',
                sourceCardId: pilotCardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'ADD_TRASH_TO_HAND', data: { via: pilotCardId } },
              });
            }
          }
          break;
        }
        case 'GD03-094': {
          // Zeheart Galette: 【When Paired】Mill 2; if a (Vagan) card milled, 1 enemy Unit AP-2 this turn.
          const milled = millCards(state, seat, 2);
          if (state.winner === null && milled.some(c => CARDS[c.cardId]?.traits.includes('Vagan'))) {
            const opts = h.unitOptions(state, oppSeat);
            if (opts.length > 0) {
              h.setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Zeheart Galette: Choose 1 enemy Unit to get AP-2 this turn.',
                sourceCardId: pilotCardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'DEBUFF_ENEMY_AP', data: { amount: 2, scope: 'turn', via: pilotCardId } },
              });
            }
          }
          break;
        }
        case 'GD04-081': {
          // Uso Ewin: 【When Paired】If (League Militaire) Unit, deploy 1 Parts (1/1) token.
          if (unitHasTrait(u, 'League Militaire', state, seat)) {
            deployUnitToken(state, seat, 'T-PARTS', false);
          }
          break;
        }
        case 'GD04-097': {
          // Loran Cehack: 【When Linked】Choose 1 enemy Unit HP<=3 -> return to hand.
          if (linked) {
            const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).currentHp <= 3);
            if (opts.length > 0) {
              h.setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Loran Cehack: Choose 1 enemy Unit with 3 or less HP to bounce to hand.',
                sourceCardId: pilotCardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'BOUNCE_ENEMY_UNIT', data: { via: pilotCardId } },
              });
            }
          }
          break;
        }
        case 'GD06-084': {
          // Elpeo Ple: 【When Paired】Gains <Breach 1> × count of (Neo Zeon)/(Long-Range Weapon) Units!
          const cnt = p.units.filter(
            x => unitHasTrait(x, 'Neo Zeon', state, seat) || unitHasTrait(x, 'Long-Range Weapon', state, seat)
          ).length;
          if (cnt > 0) {
            u.tempKeywordsTurn.push({ name: 'Breach', amount: cnt });
            logEvent(state, 'BUFF_STAT', seat, `Elpeo Ple granted <Breach ${cnt}> this turn!`, {
              cardId: pilotCardId,
              unitUid: u.uid,
              slotIndex: u.slotIndex,
              targetSeat: seat,
              targetZone: 'unit',
              detail: `Gained <Breach ${cnt}>`,
            });
          }
          break;
        }
        case 'ST08-010': {
          // Hathaway Noa: 【When Paired】If (Mafty) Unit, choose 1 (Mafty) Unit to attack damaged active enemies this turn.
          if (unitHasTrait(u, 'Mafty', state, seat)) {
            const opts = h.unitOptions(state, seat, x => unitHasTrait(x, 'Mafty', state, seat));
            if (opts.length > 0) {
              h.setPending(state, {
                seat,
                kind: 'SELECT_TARGET',
                prompt: 'Hathaway Noa: Choose 1 (Mafty) Unit to target damaged active enemy Units this turn.',
                sourceCardId: pilotCardId,
                min: 1,
                max: 1,
                options: opts,
                continuation: { handler: 'EXP_GRANT_ACTIVE_ATTACK', data: { rule: { damagedOnly: true }, via: pilotCardId } },
              });
            }
          }
          break;
        }
        default:
          break;
      }
      return true;
    }
    case 'EXP_PILOT_ATTACK_TRIGGER': {
      const pilotCardId = data.pilotCardId as string;
      if (pilotCardId === 'GD03-090') {
        const opts = h.unitOptions(state, seat, x => unitHasTrait(x, 'Cyclops Team', state, seat));
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: 'Mikhail Kaminsky: Choose 1 (Cyclops Team) Unit to gain <Breach 1> this turn.',
            sourceCardId: pilotCardId,
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'EXP_GRANT_KW_TURN', data: { keyword: { name: 'Breach', amount: 1 }, via: pilotCardId } },
          });
        }
      } else if (pilotCardId === 'GD06-090') {
        if (p.units.filter(x => unitHasTrait(x, 'Gjallarhorn', state, seat)).length >= 2) {
          const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).ap <= 5);
          if (opts.length > 0) {
            h.setPending(state, {
              seat,
              kind: 'SELECT_TARGET',
              prompt: 'Vidar: Choose 1 enemy Unit with 5 or less AP to deal 1 damage.',
              sourceCardId: pilotCardId,
              min: 1,
              max: 1,
              options: opts,
              continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: pilotCardId } },
            });
          }
        }
      }
      return true;
    }
    default:
      return false;
  }
}

export function resolveExpansionPendingChoice(
  state: GameState,
  seat: Seat,
  handler: string,
  data: Record<string, unknown>,
  choiceIds: string[],
  h: ExpansionHelpers
): boolean {
  const p = state.players[seat];
  const oppSeat = otherSeat(seat);

  switch (handler) {
    case 'EXP_GD01_023_DISCARD': {
      const unitUid = data.unitUid as string;
      const cid = choiceIds[0];
      const idx = p.hand.findIndex(c => c.uid === cid);
      if (idx >= 0) {
        const [disc] = p.hand.splice(idx, 1);
        p.trash.push(disc);
        const opts = h.trashOptions(state, seat, d => d.type === 'PILOT' && d.level <= 3 && d.traits.includes('Newtype'));
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: "Char's Gelgoog: Choose 1 Lv.3 or lower (Newtype) Pilot from trash to pair.",
            sourceCardId: 'GD01-023',
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'EXP_GD01_023_ATTACH', data: { unitUid } },
          });
        }
      }
      return true;
    }
    case 'EXP_GD01_023_ATTACH': {
      const unitUid = data.unitUid as string;
      const u = p.units.find(x => x.uid === unitUid);
      const tIdx = p.trash.findIndex(c => c.uid === choiceIds[0]);
      if (u && u.pilot === null && tIdx >= 0) {
        const [pilot] = p.trash.splice(tIdx, 1);
        u.pilot = pilot;
        const linked = isUnitLinked(u);
        logEvent(state, linked ? 'LINK_ACTIVATE' : 'PILOT_PAIR', seat, `Char's Gelgoog paired ${CARDS[pilot.cardId].name} from trash!`, {
          cardId: pilot.cardId,
          unitUid: u.uid,
          targetCardId: u.cardId,
          slotIndex: u.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
        });
        pushTrigger(state, seat, 'ON_UNIT_PAIRED', { unitUid: u.uid, pilotCardId: pilot.cardId });
      }
      return true;
    }
    case 'EXP_GD04_067_COPY': {
      const unitUid = data.unitUid as string;
      const u = p.units.find(x => x.uid === unitUid);
      const [sStr, instUid] = (choiceIds[0] || '').split(':');
      const srcSeat = Number(sStr) as Seat;
      const found = state.players[srcSeat]?.trash.find(c => c.uid === instUid);
      if (u && found) {
        const def = CARDS[found.cardId];
        u.tempApTurn += 1;
        for (const kw of def.keywords) u.tempKeywordsTurn.push({ ...kw });
        logEvent(state, 'BUFF_STAT', seat, `∀ Gundam copied ${def.name}'s keywords and gained AP+1 this turn!`, {
          cardId: u.cardId,
          unitUid: u.uid,
          slotIndex: u.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
        });
      }
      return true;
    }
    case 'EXP_GD05_001_UNREST': {
      const unitUid = data.unitUid as string;
      const u = p.units.find(x => x.uid === unitUid);
      for (const uid of choiceIds) {
        const ally = p.units.find(x => x.uid === uid);
        if (ally) ally.rested = true;
      }
      if (u) {
        u.usedAbilitiesThisTurn.push('GD05-001-unrest');
        u.rested = false;
        logEvent(state, 'ACTIVE_UNIT', seat, 'V2 Gundam rested 2 allies and set itself active!', { cardId: u.cardId, unitUid: u.uid });
      }
      return true;
    }
    case 'EXP_GD05_022_EXILE': {
      const unitUid = data.unitUid as string;
      const u = p.units.find(x => x.uid === unitUid);
      for (const uid of choiceIds) {
        const idx = p.trash.findIndex(c => c.uid === uid);
        if (idx >= 0) p.exile.push(p.trash.splice(idx, 1)[0]);
      }
      if (u) {
        u.damageReductionBattle = (u.damageReductionBattle ?? 0) + 2;
        logEvent(state, 'BUFF_STAT', seat, 'Gundam Schwarzette exiled 2 Commands for -2 battle damage!', { cardId: u.cardId, unitUid: u.uid });
      }
      return true;
    }
    case 'EXP_GD06_018_REDIR': {
      const unitUid = data.unitUid as string;
      const u = p.units.find(x => x.uid === unitUid);
      if (u && choiceIds[0]) {
        u.redirectBattleDmgTo = choiceIds[0] === 'BASE' ? { kind: 'base' } : { kind: 'unit', uid: choiceIds[0] };
      }
      return true;
    }
    case 'EXP_RECOVER_HP': {
      const amt = data.amount as number;
      for (const uid of choiceIds) recoverUnitHp(state, seat, uid, amt);
      return true;
    }
    case 'EXP_GRANT_KW_BATTLE':
    case 'EXP_GRANT_KW_TURN': {
      const kw = data.keyword as { name: CardDef['keywords'][number]['name']; amount?: number };
      const via = data.via as string | undefined;
      for (const uid of choiceIds) {
        const fu = p.units.find(x => x.uid === uid);
        if (fu) {
          if (handler === 'EXP_GRANT_KW_BATTLE') fu.tempKeywordsBattle.push({ ...kw });
          else fu.tempKeywordsTurn.push({ ...kw });
          logEvent(
            state,
            'BUFF_STAT',
            seat,
            `${getCardOrTokenMeta(fu.cardId).name} gained <${kw.name}${kw.amount ? ` ${kw.amount}` : ''}>!`,
            { cardId: fu.cardId, sourceCardId: via, unitUid: fu.uid, slotIndex: fu.slotIndex, targetSeat: seat, targetZone: 'unit' }
          );
        }
      }
      return true;
    }
    case 'EXP_GRANT_ACTIVE_ATTACK': {
      const rule = data.rule as { maxTargetLv?: number; maxTargetAp?: number; damagedOnly?: boolean };
      for (const uid of choiceIds) {
        const fu = p.units.find(x => x.uid === uid);
        if (fu) fu.canAttackActiveThisTurn = { ...rule };
      }
      return true;
    }
    case 'EXP_DEPLOY_TOKEN_CHOICE': {
      const tokenId = choiceIds[0];
      if (tokenId) deployUnitToken(state, seat, tokenId, Boolean(data.rested));
      return true;
    }
    case 'EXP_GD06_110_BUFF': {
      const fu = p.units.find(x => x.uid === choiceIds[0]);
      if (fu) {
        fu.tempApBattle += 2;
        logEvent(state, 'BUFF_STAT', seat, `Familial Love → ${getCardOrTokenMeta(fu.cardId).name} gained AP+2 this battle!`, {
          cardId: fu.cardId,
          sourceCardId: 'GD06-110',
          unitUid: fu.uid,
          slotIndex: fu.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
        });
      }
      if (p.hand.length <= 3) drawCards(state, seat, 1, true);
      return true;
    }
    case 'EXP_GD02_021_RAMP': {
      if (choiceIds.length > 0) {
        const idx = p.hand.findIndex(c => c.uid === choiceIds[0]);
        if (idx >= 0) {
          p.trash.push(p.hand.splice(idx, 1)[0]);
          placeExResource(state, seat, false);
          logEvent(state, 'RESOURCE_ADD', seat, 'Gundam AGE-1 Normal placed 1 EX Resource!', { cardId: 'GD02-021' });
          if (countTotalResources(state, seat) >= 7) {
            drawCards(state, seat, 1, true);
          }
        }
      }
      return true;
    }
    case 'EXP_LOOK_AND_DEPLOY': {
      const looked = data.lookedCards as Array<{ uid: string; cardId: string; owner: Seat }>;
      const chosenUid = choiceIds[0];
      const rest: Array<{ uid: string; cardId: string; owner: Seat }> = [];
      for (const inst of looked) {
        if (inst.uid === chosenUid && p.units.length < 6) {
          h.deployUnitInstance(state, seat, inst, 'deck');
        } else {
          rest.push(inst);
        }
      }
      if (rest.length > 0) {
        const sh = shuffleDeterministic(rest, state.rngSeed);
        state.rngSeed = sh.nextSeed;
        p.deck.push(...sh.items);
      }
      return true;
    }
    case 'EXP_GD03_001_PING': {
      const targetUid = choiceIds[0];
      const res = dealDamageToUnit(state, oppSeat, targetUid, 1, {
        isBattle: false,
        sourceSeat: seat,
        sourceUnitUid: data.sourceUid as string,
        sourceCardId: 'GD03-001',
        via: 'GD03-001',
      });
      if (res.destroyed) drawCards(state, seat, 1, true);
      return true;
    }
    case 'EXP_GD03_054_EXILE': {
      if (choiceIds.length === 4) {
        for (const uid of choiceIds) {
          const idx = p.trash.findIndex(c => c.uid === uid);
          if (idx >= 0) p.exile.push(p.trash.splice(idx, 1)[0]);
        }
        const opts = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= 4);
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: 'Zeydra: Choose 1 enemy Unit Lv.4 or lower to destroy.',
            sourceCardId: 'GD03-054',
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'DESTROY_ENEMY_UNIT', data: { via: 'GD03-054' } },
          });
        }
      }
      return true;
    }
    case 'EXP_GD03_059_EXILE': {
      if (choiceIds.length === 1) {
        const idx = p.trash.findIndex(c => c.uid === choiceIds[0]);
        if (idx >= 0) p.exile.push(p.trash.splice(idx, 1)[0]);
        const opts = h.unitOptions(state, seat, x => unitHasTrait(x, 'Vagan', state, seat));
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: 'Zedas R: Choose 1 friendly (Vagan) Unit to gain AP+2 this turn.',
            sourceCardId: 'GD03-059',
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'BUFF_FRIENDLY_AP', data: { amount: 2, scope: 'turn', via: 'GD03-059' } },
          });
        }
      }
      return true;
    }
    case 'EXP_GD04_049_SATELLITE': {
      if (choiceIds.length === 7) {
        for (const uid of choiceIds) {
          const idx = p.trash.findIndex(c => c.uid === uid);
          if (idx >= 0) p.exile.push(p.trash.splice(idx, 1)[0]);
        }
        const opp = state.players[oppSeat];
        const opts: ChoiceOption[] = h.unitOptions(state, oppSeat, x => getEffectiveStats(state, oppSeat, x).level <= 8);
        if (opp.base && getCardOrTokenMeta(opp.base.cardId).level <= 8) {
          opts.push({
            id: 'ENEMY_BASE',
            label: `${getCardOrTokenMeta(opp.base.cardId).name} (Enemy Base)`,
            cardId: opp.base.cardId,
            detail: 'Destroy Enemy Base',
          });
        }
        if (opts.length > 0) {
          h.setPending(state, {
            seat,
            kind: 'SELECT_TARGET',
            prompt: 'Gundam DX Satellite Cannon: Choose 1 enemy Unit or Base Lv.8 or lower to destroy!',
            sourceCardId: 'GD04-049',
            min: 1,
            max: 1,
            options: opts,
            continuation: { handler: 'EXP_DESTROY_UNIT_OR_BASE', data: { via: 'GD04-049' } },
          });
        }
      }
      return true;
    }
    case 'EXP_DESTROY_UNIT_OR_BASE': {
      const tid = choiceIds[0];
      if (tid === 'ENEMY_BASE') {
        destroyBase(state, oppSeat, 'effect');
      } else if (tid) {
        destroyUnit(state, oppSeat, tid, 'effect', seat);
      }
      return true;
    }
    case 'EXP_ST08_006_DRAW': {
      const idx = p.hand.findIndex(c => c.uid === choiceIds[0]);
      if (idx >= 0) {
        const [card] = p.hand.splice(idx, 1);
        p.deck.push(refreshHiddenUid(state, card));
        drawCards(state, seat, 2, true);
      }
      return true;
    }
    case 'EXP_GD05_018_SHIELD': {
      const fu = p.units.find(x => x.uid === choiceIds[0]);
      if (fu) {
        fu.damageReductionTurn = (fu.damageReductionTurn ?? 0) + 3;
        logEvent(state, 'BUFF_STAT', seat, `Gundam Calibarn granted -3 enemy damage this turn to ${getCardOrTokenMeta(fu.cardId).name}!`, {
          cardId: fu.cardId,
          sourceCardId: 'GD05-018',
          unitUid: fu.uid,
          slotIndex: fu.slotIndex,
          targetSeat: seat,
          targetZone: 'unit',
        });
      }
      return true;
    }
    case 'EXP_DISCARD_THEN_DRAW': {
      const idx = p.hand.findIndex(c => c.uid === choiceIds[0]);
      if (idx >= 0) {
        p.trash.push(p.hand.splice(idx, 1)[0]);
        drawCards(state, seat, (data.drawCount as number) || 1, true);
      }
      return true;
    }
    case 'EXP_GD02_094_DISCARD': {
      if (choiceIds.length > 0) {
        const idx = p.hand.findIndex(c => c.uid === choiceIds[0]);
        if (idx >= 0) {
          p.trash.push(p.hand.splice(idx, 1)[0]);
          h.startLookAndPick(
            state,
            seat,
            3,
            'GD02-094',
            'Garrod Ran & Tiffa Adill: Reveal 1 (Vulture) Unit from top 3 to add to hand.',
            d => d.type === 'UNIT' && d.traits.includes('Vulture'),
            'bottom'
          );
        }
      }
      return true;
    }
    default:
      return false;
  }
}

// Re-export bounce helper reference so imports stay clean if needed
export { bounceUnitToHand };
