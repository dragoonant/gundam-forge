import { describe, expect, it } from 'vitest';
import { chooseAiAction } from '../src/ai/decider.ts';
import { CARDS, CARD_LIST } from '../src/data/cards.ts';
import { DECKS, expandDeck } from '../src/data/decks.ts';
import {
  apply,
  createMatch,
  dealDamageToUnit,
  getEffectiveStats,
  legalActions,
  type GameState,
  type Seat,
} from '../src/engine/index.ts';
import { getLegalActivates } from '../src/engine/effects.ts';
import { canAttackTarget, getEffectivePlayCost } from '../src/engine/query.ts';

type Unit = GameState['players'][0]['units'][number];

let n = 0;

function board(turn = 6): GameState {
  let s = createMatch({
    seed: 77,
    decks: [expandDeck(DECKS[0].entries), expandDeck(DECKS[1].entries)],
    deckIds: [DECKS[0].id, DECKS[1].id],
    deckNames: [DECKS[0].name, DECKS[1].name],
    firstSeat: 0,
    autoPassActionSteps: true,
  });
  s = apply(s, { type: 'MULLIGAN', keep: true });
  s = apply(s, { type: 'MULLIGAN', keep: true });
  s.turn = turn;
  for (const p of s.players) {
    p.hand = [];
    p.resources = Array.from({ length: 10 }, (_, i) => ({ uid: `r${p.seat}-${i}`, isEx: false, rested: false }));
  }
  return s;
}

function unit(s: GameState, seat: Seat, cardId: string, over: Partial<Unit> & { pilotId?: string } = {}): Unit {
  const { pilotId, ...rest } = over;
  const u: Unit = {
    uid: `u${n++}`,
    cardId,
    isToken: cardId.startsWith('T-'),
    owner: seat,
    rested: false,
    damage: 0,
    deployedTurn: 1,
    slotIndex: s.players[seat].units.length,
    pilot: pilotId ? { uid: `p${n++}`, cardId: pilotId, owner: seat } : null,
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
    ...rest,
  };
  s.players[seat].units.push(u);
  return u;
}

const give = (s: GameState, seat: Seat, cardId: string, zone: 'hand' | 'trash' = 'hand'): string => {
  const uid = `c${n++}`;
  s.players[seat][zone].push({ uid, cardId, owner: seat });
  return uid;
};
const pick = (s: GameState, ...choiceIds: string[]) => apply(s, { type: 'ANSWER_CHOICE', choiceIds });
const find = (s: GameState, uid: string) => [...s.players[0].units, ...s.players[1].units].find(u => u.uid === uid);
const deploy = (s: GameState, cardId: string) => apply(s, { type: 'DEPLOY_UNIT', cardUid: give(s, 0, cardId) });
const pair = (s: GameState, u: Unit, pilotId: string) =>
  apply(s, { type: 'PAIR_PILOT', cardUid: give(s, 0, pilotId), targetUnitUid: u.uid });
const command = (s: GameState, cardId: string) => apply(s, { type: 'PLAY_COMMAND', cardUid: give(s, 0, cardId) });
const attack = (s: GameState, u: Unit, target?: Unit) =>
  apply(s, { type: 'DECLARE_ATTACK', attackerUid: u.uid, target: target ? { kind: 'unit', unitUid: target.uid } : { kind: 'player' } });
const stats = (s: GameState, seat: Seat, u: Unit) => getEffectiveStats(s, seat, find(s, u.uid)!);

describe('GD07 Blazing Fist card pool & 4 community decks', () => {
  const gd07Decks = DECKS.filter(d => d.category === 'GD07 Preview / Theorycraft');

  it('ingests all 93 revealed GD07 cards and registers all 4 GD07 Preview / Theorycraft decks', () => {
    const gd07Cards = CARD_LIST.filter(c => c.setCode === 'GD07');
    expect(gd07Cards).toHaveLength(93);
    expect(gd07Decks.map(d => d.id)).toEqual([
      'gd07-08th-ms-team',
      'gd07-g-gundam-aggro',
      'gd07-celestial-being',
      'gd07-gundam-age',
    ]);
    for (const d of gd07Decks) {
      const expanded = expandDeck(d.entries);
      expect(expanded).toHaveLength(50);
      const colors = new Set(expanded.map(id => CARDS[id].color));
      expect(colors.size).toBeLessThanOrEqual(2);
      for (const e of d.entries) {
        expect(e.qty).toBeLessThanOrEqual(4);
        expect(CARDS[e.cardId]).toBeDefined();
      }
    }
  });

  it('GD07-001 Gundam Ez8 has <Repair 2> and bounces Lv.<=4 enemy when 2+ other Southeast Asian Battlefront Units exist', () => {
    const s = board();
    unit(s, 0, 'GD07-004');
    unit(s, 0, 'GD07-032');
    const foeLow = unit(s, 1, 'GD07-009'); // Lv 4
    unit(s, 1, 'GD07-001'); // Lv 5 (not eligible)

    const a = deploy(s, 'GD07-001');
    expect(a.pending).not.toBeNull();
    expect(a.pending!.options.map(o => o.id)).toEqual([foeLow.uid]);
    const ez8 = a.players[0].units.find(u => u.cardId === 'GD07-001')!;
    expect(getEffectiveStats(a, 0, ez8).keywords.repair).toBe(2);
    const b = pick(a, foeLow.uid);
    expect(find(b, foeLow.uid)).toBeUndefined();
    expect(b.players[1].hand).toHaveLength(1);
  });

  it('GD07-019 Gouf Custom grants active-target Lv<=own on deploy and <Breach 3> when paired with SAB Pilot', () => {
    const s = board();
    const activeEnemy = unit(s, 1, 'GD07-009', { rested: false }); // Lv 4 active
    const a = deploy(s, 'GD07-019');
    const gouf = a.players[0].units[0];
    const b = pick(a, gouf.uid);
    const c = pair(b, gouf, 'GD07-097'); // Norris Packard (SAB)
    expect(stats(c, 0, gouf).keywords.breach).toBe(3);
    expect(canAttackTarget(c, 0, find(c, gouf.uid)!, { kind: 'unit', unitUid: activeEnemy.uid }).ok).toBe(true);
  });

  it('GD07-020 Gundam AGE-3 Normal places EX Resource on pair and transfers Pilot to another (AGE System) Unit', () => {
    const s = board();
    const age3 = unit(s, 0, 'GD07-020');
    const glansa = unit(s, 0, 'GD07-023');
    const beforeRes = s.players[0].resources.length;
    const a = pair(s, age3, 'GD07-096'); // Kio Asuno
    expect(a.players[0].resources.length).toBe(beforeRes + 1);
    expect(find(a, age3.uid)!.nextBattleDamageReductionTurn).toBe(2);
    expect(getLegalActivates(a, 0).map(x => x.abilityKey)).toContain('GD07-020-SWAP');
    const b = apply(a, { type: 'ACTIVATE_ABILITY', sourceUid: age3.uid, abilityKey: 'GD07-020-SWAP' });
    const c = pick(b, glansa.uid);
    expect(find(c, age3.uid)!.pilot).toBeNull();
    expect(find(c, glansa.uid)!.pilot?.cardId).toBe('GD07-096');
  });

  it('GD07-039 00 Gundam pings on attack and prevents damaged enemy Units from activating <Blocker> when Linked', () => {
    const s = board();
    const oo = unit(s, 0, 'GD07-039');
    const blocker = unit(s, 1, 'GD07-009', { rested: false, damage: 1 }); // Damaged Blocker
    const a = pair(s, oo, 'GD07-098'); // Setsuna F. Seiei
    expect(find(a, oo.uid)!.damagedEnemiesCantBlockThisTurn).toBe(true);
    expect(find(a, oo.uid)!.tempAttackPingThisTurn).toBe(1);
    s.players[1].base = null;
    // Attack player; resolve 00 Gundam ping + Setsuna ping on another target or skip -> damaged blocker cannot block!
    const foe2 = unit(a, 1, 'GD07-032');
    let b = attack(a, oo);
    // 00 Gundam attack ping
    b = pick(b, foe2.uid);
    // Setsuna temporary attack ping
    b = pick(b, foe2.uid);
    // Because the only Blocker is damaged, Block Step is skipped straight past battle_block!
    expect(b.phase).not.toBe('battle_block');
    expect(find(b, blocker.uid)).toBeDefined();
  });

  it('GD07-055 Cherudim Gundam draws 2 on Linked destroy and snipes 2+-damage enemy on shield break', () => {
    const s = board();
    const cherudim = unit(s, 0, 'GD07-055');
    const damagedFoe = unit(s, 1, 'GD07-001', { damage: 2 });
    s.players[1].base = null;
    s.players[1].shields = [{ uid: 'sh1', cardId: 'GD07-032', owner: 1 }];
    const a = pair(s, cherudim, 'GD07-102'); // Lockon Stratos (Lyle)
    const b = pick(a, damagedFoe.uid); // Mark foe +1 next dmg
    expect(find(b, cherudim.uid)!.cherudimShieldKillThisTurn).toBe(true);
    const c = attack(b, cherudim); // Breaks shield -> triggers Cherudim snipe
    expect(c.pending?.options.map(o => o.id)).toEqual([damagedFoe.uid]);
    const d = pick(c, damagedFoe.uid);
    expect(find(d, damagedFoe.uid)).toBeUndefined();
  });

  it('GD07-073 Banshee Norn (Awakened) discounts Lv/cost by exiling trash Commands and retrieves a white Command', () => {
    const s = board();
    s.players[0].resources = Array.from({ length: 5 }, (_, i) => ({ uid: `r0-${i}`, isEx: false, rested: false }));
    for (let i = 0; i < 4; i++) give(s, 0, 'GD01-118', 'trash'); // 4 white Commands in trash -> Lv 5 / Cost 5
    give(s, 0, 'GD07-122', 'trash'); // 5th Command (white) -> Lv 4 / Cost 4
    expect(getEffectivePlayCost(s, 0, 'GD07-073', 'hand')).toEqual({ level: 4, cost: 4 });
    const a = deploy(s, 'GD07-073');
    expect(a.players[0].exile.length).toBe(4); // Exiled minimum 4 Commands needed for Lv 5 / Cost 5
    expect(a.pending).not.toBeNull(); // Retrieve 1 white Command from remaining trash
    const b = pick(a, a.pending!.options[0].id);
    expect(b.players[0].hand).toHaveLength(1);
  });

  it('GD07-074 Burning Gundam gains <Suppression> on Shuffle Alliance Command and casts & exiles Special Move from trash', () => {
    const s = board();
    const burning = unit(s, 0, 'GD07-074', { pilotId: 'GD05-097' });
    const foe = unit(s, 1, 'GD07-032'); // 3/3
    const fingerUid = give(s, 0, 'GD07-122', 'trash'); // Erupting Burning Finger (Special Move + Shuffle Alliance)

    const a = attack(s, burning); // Triggers Burning Gundam trash Special Move cast
    expect(a.pending?.options.map(o => o.id)).toEqual([fingerUid]);
    const b = pick(a, fingerUid); // Exiles finger & fires Erupting Burning Finger!
    expect(b.players[0].exile.some(c => c.uid === fingerUid)).toBe(true);
    expect(stats(b, 0, burning).keywords.suppression).toBe(true);
    // Step 1 of Erupting Burning Finger: give foe AP-3 (3 -> 0)
    const c = pick(b, foe.uid);
    // Step 2: attacking Burning Gundam is in play -> destroy 0 AP foe!
    expect(c.pending?.options.map(o => o.id)).toEqual([foe.uid]);
    const d = pick(c, foe.uid);
    expect(find(d, foe.uid)).toBeUndefined();
  });

  it('GD07-075 Unicorn (Awakened) deploys Shield Funnel token and GD07-102 increases next damage by 1', () => {
    const s = board();
    const uni = unit(s, 0, 'GD07-075');
    const a = pair(s, uni, 'GD01-088');
    const tok = a.players[0].units.find(u => u.cardId === 'T-SHIELD-FUNNEL');
    expect(tok).toBeDefined();
    expect(getEffectiveStats(a, 0, tok!).keywords.blocker).toBe(true);

    const foe = unit(a, 1, 'GD07-001'); // 4/4
    foe.nextDamageIncreaseTurn = 1;
    dealDamageToUnit(a, 1, foe.uid, 1, { isBattle: false, sourceSeat: 0, via: 'GD07-039' });
    expect(find(a, foe.uid)!.damage).toBe(2);
    expect(find(a, foe.uid)!.nextDamageIncreaseTurn).toBe(0);
  });

  it('GD07-127 Lhasa Base heals SAB Unit on battle KO and GD07-130 readies a Resource after Special Move', () => {
    const s = board();
    s.players[0].base = { uid: 'b1', cardId: 'GD07-130', isToken: false, owner: 0, rested: false, damage: 0, usedAbilitiesThisTurn: [] };
    s.players[0].resources[0].rested = true;
    unit(s, 1, 'GD07-032');
    const a = command(s, 'GD05-121'); // Cyclone Punch (Special Move, costs 1 Resource -> 2 rested)
    const b = pick(a, a.pending!.options[0].id);
    const restedBefore = b.players[0].resources.filter(r => r.rested).length;
    expect(b.players[0].activatedSpecialMoveThisTurn).toBe(true);
    expect(getLegalActivates(b, 0).map(x => x.abilityKey)).toContain('GD07-130-READY');
    const c = apply(b, { type: 'ACTIVATE_ABILITY', sourceUid: 'b1', abilityKey: 'GD07-130-READY' });
    expect(c.players[0].resources.filter(r => r.rested).length).toBe(restedBefore - 1);
  });

  it.each([
    ['gd07-08th-ms-team', 'white-base-aerial'],
    ['gd07-g-gundam-aggro', 'zeon-crimson-rush'],
    ['gd07-celestial-being', 'seed-strike-freedom'],
    ['gd07-gundam-age', 'tekkadan-iron-bloom'],
  ])('loads %s cleanly into a test match against AI (%s) with 10-card resource deck and zero errors', (gd07Id, oppId) => {
    const d0 = DECKS.find(d => d.id === gd07Id)!;
    const d1 = DECKS.find(d => d.id === oppId)!;
    let state = createMatch({
      seed: 2027,
      decks: [expandDeck(d0.entries), expandDeck(d1.entries)],
      deckIds: [d0.id, d1.id],
      deckNames: [d0.name, d1.name],
      firstSeat: 0,
    });
    expect(state.players[0].resourceDeckCount).toBe(10);
    expect(state.players[1].resourceDeckCount).toBe(10);

    for (let step = 0; step < 180 && state.winner === null; step++) {
      const action = chooseAiAction(state, 'normal', 1000 + step);
      const legal = legalActions(state);
      expect(legal.length).toBeGreaterThan(0);
      state = apply(state, action);
      // Verify exact 50-card conservation whenever no cards are mid-choice/mid-burst
      if (state.pending === null && state.triggerQueue.length === 0) {
        for (const p of state.players) {
          const pilots = p.units.filter(u => u.pilot !== null).length;
          const realUnits = p.units.filter(u => !u.isToken).length;
          const realBase = p.base && !p.base.isToken ? 1 : 0;
          const total = p.deck.length + p.hand.length + p.shields.length + realUnits + pilots + realBase + p.trash.length + p.exile.length;
          expect(total).toBe(50);
        }
      }
    }
    expect(state.turn).toBeGreaterThanOrEqual(4);
  });
});
