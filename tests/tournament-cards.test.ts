import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/data/cards.ts';
import { DECKS, expandDeck } from '../src/data/decks.ts';
import {
  apply,
  createMatch,
  dealDamageToShieldArea,
  dealDamageToUnit,
  getEffectiveStats,
  legalActions,
  type GameState,
  type Seat,
} from '../src/engine/index.ts';
import { canAttackTarget, getEffectivePlayCost } from '../src/engine/query.ts';
import { getLegalActivates } from '../src/engine/effects.ts';

type Unit = GameState['players'][0]['units'][number];

let n = 0;

/** Seat 0's Main Phase with 10 Resources, empty hands and an EX Base each. */
function board(turn = 5): GameState {
  let s = createMatch({
    seed: 7,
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
    uid: `u${n++}`, cardId, isToken: cardId.startsWith('T-'), owner: seat, rested: false, damage: 0, deployedTurn: 1,
    slotIndex: s.players[seat].units.length, pilot: pilotId ? { uid: `p${n++}`, cardId: pilotId, owner: seat } : null,
    cantUnrestNextStart: false, cantAttackThisTurn: false, cantAttackPlayerThisTurn: false, canAttackActiveThisTurn: null,
    canAttackOnDeployTurn: false, usedAbilitiesThisTurn: [], tempApTurn: 0, tempApBattle: 0, tempApEnemyDebuffTurn: 0,
    tempApEnemyDebuffBattle: 0, tempKeywordsTurn: [], tempKeywordsBattle: [], damageReductionNextTurn: 0,
    drawOnDestroyThisTurn: false, ...rest,
  };
  s.players[seat].units.push(u);
  return u;
}

const give = (s: GameState, seat: Seat, cardId: string, zone: 'hand' | 'trash' = 'hand'): string => {
  const uid = `c${n++}`;
  s.players[seat][zone].push({ uid, cardId, owner: seat });
  return uid;
};
const top = (s: GameState, seat: Seat, ...ids: string[]) =>
  s.players[seat].deck.unshift(...ids.map(cardId => ({ uid: `d${n++}`, cardId, owner: seat })));
const pick = (s: GameState, ...choiceIds: string[]) => apply(s, { type: 'ANSWER_CHOICE', choiceIds });
const find = (s: GameState, uid: string) => [...s.players[0].units, ...s.players[1].units].find(u => u.uid === uid);
const deploy = (s: GameState, cardId: string) => apply(s, { type: 'DEPLOY_UNIT', cardUid: give(s, 0, cardId) });
const base = (s: GameState, cardId: string) => apply(s, { type: 'DEPLOY_BASE', cardUid: give(s, 0, cardId) });
const pair = (s: GameState, u: Unit, pilotId: string) =>
  apply(s, { type: 'PAIR_PILOT', cardUid: give(s, 0, pilotId), targetUnitUid: u.uid });
const command = (s: GameState, cardId: string) => apply(s, { type: 'PLAY_COMMAND', cardUid: give(s, 0, cardId) });
const attack = (s: GameState, u: Unit, target?: Unit) =>
  apply(s, { type: 'DECLARE_ATTACK', attackerUid: u.uid, target: target ? { kind: 'unit', unitUid: target.uid } : { kind: 'player' } });
const use = (s: GameState, sourceUid: string, abilityKey: string) => {
  expect(getLegalActivates(s, 0).map(a => a.abilityKey)).toContain(abilityKey);
  return apply(s, { type: 'ACTIVATE_ABILITY', sourceUid, abilityKey });
};
const optionIds = (s: GameState) => s.pending?.options.map(o => o.id) ?? [];
const stats = (s: GameState, seat: Seat, u: Unit) => getEffectiveStats(s, seat, find(s, u.uid)!);
/** Leaves seat 1 with neither Base nor Burst Shields, so an attack on the player breaks one plain Shield. */
const openShields = (s: GameState, count = 5) => {
  s.players[1].base = null;
  s.players[1].shields = Array.from({ length: count }, () => ({ uid: `s${n++}`, cardId: 'GD01-051', owner: 1 as Seat }));
};

describe('Tournament decks: deploy effects', () => {
  it.each(['GD01-008', 'GD05-015'])('%s hits a rested enemy for 1 and ignores active ones', id => {
    const s = board();
    const rested = unit(s, 1, 'GD01-051', { rested: true });
    unit(s, 1, 'GD01-051');
    const a = deploy(s, id);
    expect(optionIds(a)).toEqual([rested.uid]);
    expect(find(pick(a, rested.uid), rested.uid)!.damage).toBe(1);
  });

  it('GD03-056 damages one Unit on each side', () => {
    const s = board();
    const mine = unit(s, 0, 'GD01-051');
    const foe = unit(s, 1, 'GD01-051');
    const b = pick(pick(deploy(s, 'GD03-056'), mine.uid), foe.uid);
    expect([find(b, mine.uid)!.damage, find(b, foe.uid)!.damage]).toEqual([1, 1]);
  });

  it('GD05-060 destroys a Lv.2 enemy on deploy and on attack', () => {
    const s = board();
    const small = unit(s, 1, 'GD05-077');
    const small2 = unit(s, 1, 'GD05-077');
    const a = deploy(s, 'GD05-060');
    const b = pick(a, small.uid);
    expect(find(b, small.uid)).toBeUndefined();
    const f = b.players[0].units[0];
    f.deployedTurn = 1;
    expect(optionIds(attack(b, f))).toEqual([small2.uid]);
  });

  it('GD06-009 may bounce an enemy on exactly 1 HP', () => {
    const s = board();
    unit(s, 1, 'GD01-051');
    const weak = unit(s, 1, 'GD01-051', { damage: 3 });
    const a = deploy(s, 'GD06-009');
    expect(a.pending!.min).toBe(0);
    expect(optionIds(a)).toEqual([weak.uid]);
    expect(pick(a, weak.uid).players[1].hand).toHaveLength(1);
  });

  it('GD06-041 only reaches enemies with AP 5 or less', () => {
    const s = board();
    unit(s, 1, 'GD01-051', { tempApTurn: 3 });
    const ok = unit(s, 1, 'GD01-051');
    const a = deploy(s, 'GD06-041');
    expect(optionIds(a)).toEqual([ok.uid]);
    expect(find(pick(a, ok.uid), ok.uid)!.damage).toBe(1);
  });

  it('GD06-068 rests a Lv.3 enemy, and weakens it only beside a (G Team) ally', () => {
    for (const ally of [false, true]) {
      const s = board();
      const foe = unit(s, 1, 'ST05-006');
      if (ally) unit(s, 0, 'GD05-077');
      const b = pick(deploy(s, 'GD06-068'), foe.uid);
      expect(find(b, foe.uid)!.rested).toBe(true);
      expect(stats(b, 1, foe).ap).toBe(ally ? 2 : 4);
    }
  });

  it('ST14-005 weakens its target only with seven cards in trash', () => {
    for (const count of [6, 7]) {
      const s = board();
      const foe = unit(s, 1, 'GD03-003');
      for (let i = 0; i < count; i++) give(s, 0, 'GD01-051', 'trash');
      const b = pick(deploy(s, 'ST14-005'), foe.uid);
      expect(find(b, foe.uid)!.rested).toBe(true);
      expect(stats(b, 1, foe).ap).toBe(count === 7 ? 3 : 5);
    }
  });

  it('ST11-001 needs a (Marine) ally to send a Lv.2 enemy under the deck', () => {
    const s = board();
    const foe = unit(s, 1, 'GD05-077');
    expect(deploy(structuredClone(s), 'ST11-001').pending).toBeNull();
    unit(s, 0, 'ST11-008');
    const b = pick(deploy(s, 'ST11-001'), foe.uid);
    expect(find(b, foe.uid)).toBeUndefined();
    expect(b.players[1].deck.at(-1)!.cardId).toBe('GD05-077');
  });

  it('GD05-016 gains High-Maneuver when another (Orb) Unit arrives', () => {
    const s = board();
    const m = unit(s, 0, 'GD05-016');
    expect(stats(deploy(structuredClone(s), 'GD05-077'), 0, m).keywords.highManeuver).toBe(false);
    expect(stats(deploy(s, 'GD06-016'), 0, m).keywords.highManeuver).toBe(true);
  });
});

describe('Tournament decks: pairing and linking', () => {
  it('GD05-004 bounces a Lv.4 enemy when linked', () => {
    const s = board();
    const foe = unit(s, 1, 'GD01-051');
    const b = pick(pair(s, unit(s, 0, 'GD05-004'), 'GD05-082'), foe.uid);
    expect(b.players[1].hand).toHaveLength(1);
  });

  it('GD03-035 only reaches active enemies whose AP does not exceed its own', () => {
    // Its Link Pilot is not in the card pool, so the linked state is set directly.
    const s = board();
    const g = unit(s, 0, 'GD03-035', { canAttackActiveThisTurn: { apAtMostOwn: true } });
    const weak = unit(s, 1, 'GD01-051');
    const strong = unit(s, 1, 'GD01-051', { tempApTurn: 2 });
    expect(canAttackTarget(s, 0, g, { kind: 'unit', unitUid: weak.uid }).ok).toBe(true);
    expect(canAttackTarget(s, 0, g, { kind: 'unit', unitUid: strong.uid }).ok).toBe(false);
    g.canAttackActiveThisTurn = null;
    expect(canAttackTarget(s, 0, g, { kind: 'unit', unitUid: weak.uid }).ok).toBe(false);
  });

  it('GD05-046 makes a full-handed enemy discard, which then discounts GD05-041', () => {
    const s = board();
    const a = unit(s, 0, 'GD05-046');
    for (let i = 0; i < 4; i++) give(s, 1, 'GD01-051');
    expect(getEffectivePlayCost(s, 0, 'GD05-041').cost).toBe(3);
    const b = pair(s, a, 'GD05-092');
    expect(b.pending!.seat).toBe(1);
    const c = pick(b, optionIds(b)[0]);
    expect(c.players[1].hand).toHaveLength(3);
    expect(getEffectivePlayCost(c, 0, 'GD05-041').cost).toBe(1);
  });

  it('GD05-100 rests a Lv.5 enemy; GD06-092 pings one with no more AP than its Unit', () => {
    const s = board();
    const foe = unit(s, 1, 'GD01-051');
    expect(find(pick(pair(s, unit(s, 0, 'GD05-077'), 'GD05-100'), foe.uid), foe.uid)!.rested).toBe(true);
    const s2 = board();
    const foe2 = unit(s2, 1, 'GD01-051');
    const b = pick(pair(s2, unit(s2, 0, 'GD06-047'), 'GD06-092'), foe2.uid);
    expect(find(b, foe2.uid)!.damage).toBe(1);
  });

  it('ST04-011 unlocks active Lv.5 targets when linked', () => {
    const host = Object.values(CARDS).find(c => c.type === 'UNIT' && c.linkReqs.some(r => r.value === 'Athrun Zala'))!;
    const s = board();
    const foe = unit(s, 1, 'GD01-051');
    const u = unit(s, 0, host.id);
    let b = pair(s, u, 'ST04-011');
    while (b.pending) b = pick(b, ...optionIds(b).slice(0, b.pending.min));
    expect(find(b, u.uid)!.canAttackActiveThisTurn?.maxTargetLv).toBeGreaterThanOrEqual(5);
    expect(canAttackTarget(b, 0, find(b, u.uid)!, { kind: 'unit', unitUid: foe.uid }).ok).toBe(true);
  });

  it('ST11-011 gives every (Marine) Unit AP+1 for the turn', () => {
    const s = board();
    const z = unit(s, 0, 'ST11-008');
    const other = unit(s, 0, 'GD05-077');
    const b = pair(s, unit(s, 0, 'ST11-003'), 'ST11-011');
    expect([stats(b, 0, z).ap, stats(b, 0, other).ap]).toEqual([3, 2]);
  });

  it('ST12-012 keeps one of two cards: on top normally, in hand when Shields are low', () => {
    for (const low of [false, true]) {
      const s = board();
      top(s, 0, 'GD01-051', 'GD05-077');
      if (low) s.players[1].shields.length = 3;
      const a = pair(s, unit(s, 0, 'ST12-006'), 'ST12-012');
      const b = pick(a, optionIds(a)[1]);
      expect(b.players[0].trash.at(-1)!.cardId).toBe('GD01-051');
      expect(low ? b.players[0].hand[0].cardId : b.players[0].deck[0].cardId).toBe('GD05-077');
    }
  });

  it('ST13-011 fetches a Pilot no higher than its Unit; ST13-001 launches Funnels on any pairing', () => {
    const s = board();
    const q = unit(s, 0, 'ST13-001');
    top(s, 0, 'GD05-092', 'GD01-051', 'GD01-051', 'GD01-051', 'GD01-051');
    let b = pair(s, q, 'ST13-011');
    const seen: string[] = [];
    while (b.pending) {
      seen.push(b.pending.sourceCardId!);
      b = pick(b, optionIds(b)[0]);
    }
    expect(seen.sort()).toEqual(['ST13-001', 'ST13-011']);
    expect(b.players[0].hand.map(c => c.cardId)).toEqual(['GD05-092']);
    const funnels = b.players[0].units.filter(u => u.cardId === 'T-FUNNEL');
    expect(funnels).toHaveLength(2);
    expect(funnels.every(f => f.cantPairPilot)).toBe(true);
    funnels[0].deployedTurn = 1;
    expect(canAttackTarget(b, 0, funnels[0], { kind: 'player' }).ok).toBe(false);
  });

  it('ST14-016 weakens a Lv.5 enemy once when a Unit links', () => {
    const s = board();
    s.players[0].base = { uid: 'b', cardId: 'ST14-016', isToken: false, owner: 0, rested: false, damage: 0, usedAbilitiesThisTurn: [] };
    const foe = unit(s, 1, 'GD01-051');
    const b = pair(s, unit(s, 0, 'GD05-010'), 'GD05-082');
    expect(b.pending!.sourceCardId).toBe('ST14-016');
    expect(stats(pick(b, foe.uid), 1, foe).ap).toBe(2);
  });
});

describe('Tournament decks: attacks', () => {
  it('GD01-015 repairs a damaged ally', () => {
    const s = board();
    const hurt = unit(s, 0, 'GD01-051', { damage: 2 });
    const a = attack(s, unit(s, 0, 'GD01-015'));
    expect(find(pick(a, hurt.uid), hurt.uid)!.damage).toBe(1);
  });

  it('GD05-039 gives a linked (Phantom Pain) Unit High-Maneuver', () => {
    const s = board();
    const gaia = unit(s, 0, 'GD05-034', { pilotId: 'GD05-090' });
    unit(s, 0, 'GD06-047');
    const a = attack(s, unit(s, 0, 'GD05-039'));
    expect(optionIds(a)).toEqual([gaia.uid]);
    expect(stats(pick(a, gaia.uid), 0, gaia).keywords.highManeuver).toBe(true);
  });

  it('GD05-071 needs a (G Team) ally to weaken an enemy', () => {
    const s = board();
    const foe = unit(s, 1, 'GD01-051');
    const w = unit(s, 0, 'GD05-071');
    expect(attack(structuredClone(s), w).pending).toBeNull();
    unit(s, 0, 'GD05-077');
    expect(stats(pick(attack(s, w), foe.uid), 1, foe).ap).toBe(1);
  });

  it('ST13-006 shoots for 2 when attacking the player; ST13-012 draws if that destroys something', () => {
    const s = board();
    const foe = unit(s, 1, 'GD05-077');
    const a = attack(s, unit(s, 0, 'ST13-006', { pilotId: 'ST13-012' }));
    const b = pick(a, foe.uid);
    expect(find(b, foe.uid)).toBeUndefined();
    expect(b.players[0].hand).toHaveLength(1);
  });

  it('GD05-092 adds AP+2 against the player only while linked', () => {
    for (const host of ['GD05-040', 'GD06-047']) {
      const s = board();
      const b = attack(s, unit(s, 0, host, { pilotId: 'GD05-092' }));
      expect(b.log.some(e => e.type === 'BUFF_STAT' && e.via === 'GD05-092')).toBe(host === 'GD05-040');
    }
  });

  it('ST14-011 lowers AP by the number of rested enemies', () => {
    const s = board();
    const foe = unit(s, 1, 'GD01-051', { rested: true });
    unit(s, 1, 'GD05-077', { rested: true });
    const a = attack(s, unit(s, 0, 'GD03-003', { pilotId: 'ST14-011' }));
    const b = pick(a, foe.uid);
    expect(b.log.some(e => e.type === 'BUFF_STAT' && e.unitUid === foe.uid)).toBe(true);
    expect(a.pending!.prompt).toContain('AP-2');
  });

  it('GD05-069 digs for a (Special Move) Command after a battle win', () => {
    const s = board();
    const foe = unit(s, 1, 'GD05-077', { rested: true });
    top(s, 0, 'GD05-120', 'GD01-051', 'GD01-051', 'GD01-051');
    const a = attack(s, unit(s, 0, 'GD05-069'), foe);
    expect(a.pending!.options.map(o => o.cardId)).toEqual(['GD05-120']);
    expect(pick(a, optionIds(a)[0]).players[0].hand.map(c => c.cardId)).toEqual(['GD05-120']);
  });
});

describe('Tournament decks: destroyed and Shield-break effects', () => {
  const kill = (s: GameState, seat: Seat, u: Unit) => {
    dealDamageToUnit(s, seat, u.uid, 20, { isBattle: false, sourceSeat: seat === 0 ? 1 : 0 });
    // any legal action drains the trigger queue; pairing is the least intrusive
    return pair(s, unit(s, 0, 'GD05-058'), 'GD05-092');
  };

  it('GD05-003 draws with an (Orb) Pilot in play', () => {
    for (const pilotId of [undefined, 'GD05-082']) {
      const s = board();
      unit(s, 0, 'GD05-010', { pilotId });
      expect(kill(s, 0, unit(s, 0, 'GD05-003')).players[0].hand).toHaveLength(pilotId ? 1 : 0);
    }
  });

  it('GD06-053 readies a Resource', () => {
    const s = board();
    s.players[0].resources.forEach(r => (r.rested = true));
    s.players[0].resources.slice(0, 1).forEach(r => (r.rested = false));
    const b = kill(s, 0, unit(s, 0, 'GD06-053'));
    expect(b.players[0].resources.filter(r => !r.rested)).toHaveLength(1); // 1 ready, 1 paid, 1 readied
  });

  it("ST11-009 draws only on the opponent's turn with a (Marine) Unit left", () => {
    const s = board();
    unit(s, 1, 'ST11-008');
    expect(kill(s, 1, unit(s, 1, 'ST11-009')).players[1].hand).toHaveLength(1);
    const own = board();
    unit(own, 0, 'ST11-008');
    expect(kill(own, 0, unit(own, 0, 'ST11-009')).players[0].hand).toHaveLength(0);
  });

  it('GD05-090 may keep a (Phantom Pain) top card', () => {
    const s = board();
    top(s, 0, 'GD06-047');
    const b = kill(s, 0, unit(s, 0, 'GD05-034', { pilotId: 'GD05-090' }));
    expect(pick(b, optionIds(b)[0]).players[0].hand.map(c => c.cardId)).toEqual(['GD06-047']);
  });

  it('GD02-126 pings a Lv.4 enemy when destroyed', () => {
    const s = board();
    s.players[1].base = { uid: 'b', cardId: 'GD02-126', isToken: false, owner: 1, rested: false, damage: 4, usedAbilitiesThisTurn: [] };
    const mine = unit(s, 0, 'GD01-051');
    const b = attack(s, mine);
    expect(b.pending!.seat).toBe(1);
    expect(find(pick(b, mine.uid), mine.uid)!.damage).toBe(1);
  });

  it('GD05-034: the enemy discards, or a (Phantom Pain) Unit comes out free', () => {
    const s = board();
    openShields(s);
    give(s, 1, 'GD01-051');
    const windam = give(s, 0, 'GD06-047');
    const a = attack(s, unit(s, 0, 'GD05-034', { pilotId: 'GD05-090' }));
    expect(a.pending!.seat).toBe(1);
    const paid = pick(structuredClone(a), optionIds(a)[0]);
    expect(paid.pending).toBeNull();
    expect(paid.players[1].madeEnemyDiscardThisTurn ?? false).toBe(false);
    expect(paid.players[0].madeEnemyDiscardThisTurn).toBe(true);
    const refused = pick(a);
    expect(refused.pending!.seat).toBe(0);
    expect(pick(refused, windam).players[0].units.map(u => u.cardId)).toContain('GD06-047');
  });

  it('GD06-073 rests a Lv.3 enemy after breaking a Shield while paired', () => {
    for (const pilotId of [undefined, 'GD05-100']) {
      const s = board();
      openShields(s);
      const foe = unit(s, 1, 'ST05-006');
      const a = attack(s, unit(s, 0, 'GD06-073', { pilotId }));
      expect(optionIds(a)).toEqual(pilotId ? [foe.uid] : []);
    }
  });
});

describe('Tournament decks: Commands and Bursts', () => {
  it('GD01-109 fetches a (G Team) card, GD01-118 and GD05-111 cycle cards', () => {
    const s = board();
    top(s, 0, 'GD01-051', 'GD05-077');
    const a = command(s, 'GD01-109');
    expect(a.pending!.options.map(o => o.cardId)).toContain('GD05-077');
    const b = command(board(), 'GD01-118');
    expect(pick(b, optionIds(b)[0]).players[0].hand).toHaveLength(1);
    const c = board();
    const junk = give(c, 0, 'GD01-051');
    expect(pick(command(c, 'GD05-111'), junk).players[0].hand).toHaveLength(2);
    expect(() => command(board(), 'GD05-111')).toThrow();
  });

  it('GD04-109 deals 4, GD05-105 bounces, GD06-120 rests', () => {
    const s = board();
    const big = unit(s, 1, 'GD03-003');
    const small = unit(s, 1, 'GD05-077');
    expect(find(pick(command(structuredClone(s), 'GD04-109'), small.uid), small.uid)).toBeUndefined();
    expect(optionIds(command(structuredClone(s), 'GD05-105'))).toEqual([small.uid]);
    expect(find(pick(command(s, 'GD06-120'), big.uid), big.uid)!.rested).toBe(true);
  });

  it('GD04-117 returns up to two Lv.3 enemies during an attack', () => {
    const s = board();
    const attacker = unit(s, 0, 'GD05-077');
    const other = unit(s, 0, 'GD05-077');
    const g = give(s, 1, 'GD04-117');
    const a = apply(attack(s, attacker), { type: 'PLAY_COMMAND', cardUid: g });
    expect(a.pending!.max).toBe(2);
    expect(pick(a, attacker.uid, other.uid).players[0].units).toHaveLength(0);
  });

  it('GD05-114 clears every Lv.4 or lower Unit on both sides', () => {
    const s = board();
    unit(s, 0, 'GD01-051');
    const big = unit(s, 0, 'GD03-003');
    unit(s, 1, 'GD05-077');
    const b = command(s, 'GD05-114');
    expect(b.players[0].units.map(u => u.uid)).toEqual([big.uid]);
    expect(b.players[1].units).toHaveLength(0);
  });

  it('GD05-120 rests a weak enemy, then may arm Shining Gundam', () => {
    const shining = Object.values(CARDS).find(c => c.type === 'UNIT' && c.name.includes('Shining Gundam'))!;
    const s = board();
    const foe = unit(s, 1, 'GD01-051');
    const sg = unit(s, 0, shining.id);
    const a = pick(command(s, 'GD05-120'), foe.uid);
    expect(find(a, foe.uid)!.rested).toBe(true);
    expect(stats(pick(a, sg.uid), 0, sg).keywords.firstStrike).toBe(true);
  });

  it('ST04-012 launches one Strike token at a time', () => {
    const a = command(board(), 'ST04-012');
    const b = pick(a, 'T-LAUNCHER-STRIKE');
    expect(stats(b, 0, b.players[0].units[0])).toMatchObject({ ap: 2, maxHp: 4 });
    expect(() => command(b, 'ST04-012')).toThrow();
  });

  it('Bursts: GD05-120 goes to hand, GD06-120 rests, ST04-012 launches Aile Strike', () => {
    for (const id of ['GD05-120', 'GD06-120', 'ST04-012']) {
      const s = board();
      s.players[1].base = null;
      s.players[1].shields = [{ uid: 'burst', cardId: id, owner: 1 }, { uid: 'x', cardId: 'GD01-051', owner: 1 }];
      const u = unit(s, 0, 'GD01-051');
      const idle = unit(s, 0, 'GD05-077');
      const b = pick(attack(s, u), 'YES');
      if (id === 'GD05-120') expect(b.players[1].hand.map(c => c.cardId)).toEqual([id]);
      if (id === 'GD06-120') expect(find(pick(b, idle.uid), idle.uid)!.rested).toBe(true);
      if (id === 'ST04-012') expect(b.players[1].units.map(x => x.cardId)).toEqual(['T-AILE-STRIKE']);
    }
  });
});

describe('Tournament decks: Bases', () => {
  it('ST02-016 launches Tallgeese first, then two Leos', () => {
    expect(base(board(), 'ST02-016').players[0].units.map(u => u.cardId)).toEqual(['T-TALLGEESE']);
    const s = board();
    give(s, 0, 'ST02-016', 'trash');
    expect(base(s, 'ST02-016').players[0].units.map(u => u.cardId)).toEqual(['T-LEO', 'T-LEO']);
  });

  it('GD04-121 builds Parts beside a (League Militaire) Unit', () => {
    expect(base(board(), 'GD04-121').players[0].units).toHaveLength(0);
    const s = board();
    unit(s, 0, 'GD04-016');
    expect(base(s, 'GD04-121').players[0].units.map(u => u.cardId)).toContain('T-PARTS');
  });

  it('GD02-129 ignores enemy effect damage but not battle damage', () => {
    const s = board();
    s.players[1].base = { uid: 'b', cardId: 'GD02-129', isToken: false, owner: 1, rested: false, damage: 0, usedAbilitiesThisTurn: [] };
    dealDamageToShieldArea(s, 1, 3, { isBattle: false, sourceSeat: 0, via: 'Breach' });
    expect(s.players[1].base!.damage).toBe(0);
    dealDamageToShieldArea(s, 1, 3, { isBattle: true, sourceSeat: 0 });
    expect(s.players[1].base!.damage).toBe(3);
  });

  it("GD05-123 shields (Orb) Units from 2 or less effect damage on the enemy's turn", () => {
    const s = board();
    s.players[1].base = { uid: 'b', cardId: 'GD05-123', isToken: false, owner: 1, rested: false, damage: 0, usedAbilitiesThisTurn: [] };
    const orb = unit(s, 1, 'GD05-010');
    dealDamageToUnit(s, 1, orb.uid, 2, { isBattle: false, sourceSeat: 0 });
    expect(orb.damage).toBe(0);
    dealDamageToUnit(s, 1, orb.uid, 3, { isBattle: false, sourceSeat: 0 });
    expect(orb.damage).toBe(3);
  });

  it('GD04-122, ST04-016 and GD05-129 activate from the Base', () => {
    const s = board();
    const fed = unit(s, 0, 'GD06-013');
    const foe = unit(s, 1, 'GD05-077');
    let b = base(structuredClone(s), 'GD04-122');
    b = pick(pick(use(b, b.players[0].base!.uid, 'GD04-122-REST'), fed.uid), foe.uid);
    expect([find(b, fed.uid)!.rested, find(b, foe.uid)!.rested]).toEqual([true, true]);

    let c = base(structuredClone(s), 'ST04-016');
    c = pick(use(c, c.players[0].base!.uid, 'ST04-016-BUFF'), fed.uid);
    expect(stats(c, 0, fed).ap).toBe(2);

    const d = base(s, 'GD05-129');
    const geara = give(d, 0, 'GD05-061');
    expect(getLegalActivates(d, 0)).toHaveLength(0);
    dealDamageToUnit(d, 0, fed.uid, 9, { isBattle: false, sourceSeat: 0, via: 'GD05-129' });
    const e = pick(use(d, d.players[0].base!.uid, 'GD05-129-DEPLOY'), geara);
    expect(e.players[0].units.map(u => u.cardId)).toContain('GD05-061');
  });
});

describe('Tournament decks: activated abilities', () => {
  it('GD03-035 exiles a Pilot to burn every enemy, once per turn', () => {
    const s = board();
    const g = unit(s, 0, 'GD03-035');
    const foes = [unit(s, 1, 'GD01-051'), unit(s, 1, 'GD01-051')];
    const p = give(s, 0, 'GD05-092', 'trash');
    give(s, 0, 'GD05-092', 'trash');
    const b = pick(use(s, g.uid, 'GD03-035-BURN'), p);
    expect(foes.map(f => find(b, f.uid)!.damage)).toEqual([1, 1]);
    expect(b.players[0].exile).toHaveLength(1);
    expect(getLegalActivates(b, 0)).toHaveLength(0);
  });

  it('GD04-006 rests an ally to rest a 4 HP enemy; GD05-079 weakens beside an ally', () => {
    const s = board();
    const v = unit(s, 0, 'GD04-006');
    const ally = unit(s, 0, 'GD04-016');
    const foe = unit(s, 1, 'GD01-051');
    const b = pick(pick(use(s, v.uid, 'GD04-006-REST'), ally.uid), foe.uid);
    expect(find(b, foe.uid)!.rested).toBe(true);
    const s2 = board();
    const h = unit(s2, 0, 'GD05-079');
    unit(s2, 0, 'GD05-077');
    const foe2 = unit(s2, 1, 'GD01-051');
    expect(stats(pick(use(s2, h.uid, 'GD05-079-DEBUFF'), foe2.uid), 1, foe2).ap).toBe(2);
  });

  it('ST12-006 exiles four cards for First Strike, or for Suppression mid-attack', () => {
    const s = board();
    openShields(s);
    const u = unit(s, 0, 'ST12-006', { pilotId: 'ST12-012' });
    const ids = [1, 2, 3, 4].map(() => give(s, 0, 'GD01-051', 'trash'));
    expect(stats(pick(use(structuredClone(s), u.uid, 'ST12-006-STRIKE'), ...ids), 0, u).keywords.firstStrike).toBe(true);
    const a = attack(s, u);
    expect(a.phase).toBe('battle_action');
    const b = pick(use(a, u.uid, 'ST12-006-SUPPRESS'), ...ids);
    expect(b.players[1].shields).toHaveLength(3);
  });

  it('ST13-001 sends a token to trade battle damage', () => {
    const s = board();
    const q = unit(s, 0, 'ST13-001');
    const f = unit(s, 0, 'T-FUNNEL');
    const foe = unit(s, 1, 'GD05-077');
    const b = pick(pick(use(s, q.uid, 'ST13-001-FUNNEL'), f.uid), foe.uid);
    expect([find(b, f.uid), find(b, foe.uid)]).toEqual([undefined, undefined]);
  });

  it('ST13-006 can shoot in the End Phase action step too', () => {
    const s = board();
    const a = unit(s, 0, 'ST13-006');
    const foe = unit(s, 1, 'GD01-051');
    let b = apply(s, { type: 'END_MAIN_PHASE' });
    expect(b.phase).toBe('end_action');
    expect(legalActions(b)).toContainEqual({ type: 'ACTIVATE_ABILITY', sourceUid: a.uid, abilityKey: 'ST13-006-BEAM' });
    b = pick(pick(use(b, a.uid, 'ST13-006-BEAM'), a.uid), foe.uid);
    expect(find(b, foe.uid)!.damage).toBe(1);
  });
});

describe('Tournament decks: always-on rules', () => {
  it('keywords that switch on with the board', () => {
    const s = board();
    const zock = unit(s, 0, 'ST11-003');
    const gm = unit(s, 0, 'GD06-014');
    expect(stats(s, 0, zock).keywords.blocker).toBe(false);
    unit(s, 0, 'ST11-008');
    for (let i = 0; i < 3; i++) unit(s, 1, 'GD05-077');
    expect([stats(s, 0, zock).keywords.blocker, stats(s, 0, gm).keywords.blocker]).toEqual([true, true]);
    expect(stats(s, 0, unit(s, 0, 'GD03-008', { pilotId: 'ST14-011' })).keywords.repair).toBe(2);
    expect(stats(s, 0, unit(s, 0, 'GD05-010', { pilotId: 'GD05-082' })).keywords.repair).toBe(2);
  });

  it('play costs drop as printed', () => {
    const s = board();
    unit(s, 0, 'GD06-013');
    expect(getEffectivePlayCost(s, 0, 'GD01-016').cost).toBe(2);
    unit(s, 0, 'GD06-013');
    expect(getEffectivePlayCost(s, 0, 'GD01-016').cost).toBe(1);
    unit(s, 0, 'GD05-010');
    unit(s, 0, 'GD05-010');
    expect(getEffectivePlayCost(s, 0, 'GD05-004')).toEqual({ level: 4, cost: 4 });
    unit(s, 0, 'GD03-003');
    expect(getEffectivePlayCost(s, 0, 'GD05-004')).toEqual({ level: 6, cost: 6 });
  });

  it('attack limits: GD04-016 cannot hit the player, ST11-001 hides behind two (Marine) allies', () => {
    const s = board();
    expect(canAttackTarget(s, 0, unit(s, 0, 'GD04-016'), { kind: 'player' }).ok).toBe(false);
    const z = unit(s, 1, 'ST11-001', { rested: true, pilotId: 'ST11-011' });
    const me = unit(s, 0, 'GD01-051');
    unit(s, 1, 'ST11-008');
    expect(canAttackTarget(s, 0, me, { kind: 'unit', unitUid: z.uid }).ok).toBe(true);
    unit(s, 1, 'ST11-008');
    expect(canAttackTarget(s, 0, me, { kind: 'unit', unitUid: z.uid }).ok).toBe(false);
  });

  it('GD04-068 takes 3 less from enemy effects', () => {
    const s = board();
    const sb = unit(s, 1, 'GD04-068');
    dealDamageToUnit(s, 1, sb.uid, 4, { isBattle: false, sourceSeat: 0 });
    expect(sb.damage).toBe(1);
  });

  it('second names count for linking', () => {
    const s = board();
    const mu = Object.values(CARDS).find(c => c.type === 'UNIT' && c.linkReqs.some(r => r.value === 'Mu La Flaga'));
    if (mu) expect(stats(s, 0, unit(s, 0, mu.id, { pilotId: 'GD06-092' })).isLinked).toBe(true);
    expect(stats(s, 0, unit(s, 0, 'ST12-006', { pilotId: 'ST12-012' })).isLinked).toBe(true);
  });
});

describe('Regression: three older cards whose destroy effect did nothing', () => {
  it('GD04-127 destroys an enemy with AP 2 or less', () => {
    const s = board();
    for (let i = 0; i < 7; i++) give(s, 0, 'ST11-008', 'trash');
    const foe = unit(s, 1, 'GD05-077');
    expect(find(pick(base(s, 'GD04-127'), foe.uid), foe.uid)).toBeUndefined();
  });

  it('GD03-049 destroys the weakest enemy after breaking a Shield', () => {
    const s = board();
    openShields(s);
    for (let i = 0; i < 10; i++) give(s, 0, 'GD03-063', 'trash');
    const foe = unit(s, 1, 'GD05-077');
    let b = attack(s, unit(s, 0, 'GD03-049'));
    while (b.pending && !optionIds(b).includes(foe.uid)) b = pick(b, ...optionIds(b).slice(0, b.pending.min));
    expect(find(pick(b, foe.uid), foe.uid)).toBeUndefined();
  });

  it('GD03-054 destroys a Lv.4 enemy after exiling four cards', () => {
    const s = board();
    const foe = unit(s, 1, 'GD01-051');
    const ids = [1, 2, 3, 4].map(() => give(s, 0, 'GD01-051', 'trash'));
    s.pending = {
      id: 'x', seat: 0, kind: 'SELECT_TARGET', prompt: '', min: 4, max: 4, sourceCardId: 'GD03-054',
      options: ids.map(id => ({ id, label: id })), continuation: { handler: 'EXP_GD03_054_EXILE', data: {} },
    };
    expect(find(pick(pick(s, ...ids), foe.uid), foe.uid)).toBeUndefined();
  });
});
