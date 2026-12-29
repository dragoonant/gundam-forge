import { describe, expect, it } from 'vitest';
import { chooseAiAction } from '../src/ai/index.ts';
import { buildNotices, planBeats, type Beat } from '../src/client/battleBeats.ts';
import { DECKS, expandDeck } from '../src/data/decks.ts';
import { apply, createMatch, type GameState, type LogEvent, type Seat, type UnitInPlay } from '../src/engine/index.ts';

const match = (seed: number, a: (typeof DECKS)[number], b: (typeof DECKS)[number]) =>
  createMatch({
    seed,
    decks: [expandDeck(a.entries), expandDeck(b.entries)],
    deckIds: [a.id, b.id],
    deckNames: [a.name, b.name],
    autoPassActionSteps: true,
  });

let uid = 0;
const unit = (cardId: string, owner: Seat, slotIndex: number, rested = false): UnitInPlay =>
  ({
    uid: `t${uid++}`, cardId, owner, slotIndex, rested, isToken: false, damage: 0, deployedTurn: 0, pilot: null,
    cantUnrestNextStart: false, cantAttackThisTurn: false, cantAttackPlayerThisTurn: false, canAttackActiveThisTurn: null,
    canAttackOnDeployTurn: false, usedAbilitiesThisTurn: [], tempApTurn: 0, tempApBattle: 0, tempApEnemyDebuffTurn: 0,
    tempApEnemyDebuffBattle: 0, tempKeywordsTurn: [], tempKeywordsBattle: [], damageReductionNextTurn: 0, drawOnDestroyThisTurn: false,
  }) as UnitInPlay;

function board(active: Seat, mine: UnitInPlay[], foe: UnitInPlay[]): GameState {
  const s = match(5, DECKS[0], DECKS[1]);
  Object.assign(s, { phase: 'main', activeSeat: active, pending: null, battle: null, turn: 6 });
  s.players.forEach((p, i) => {
    p.hand = [];
    p.units = i === 0 ? mine : foe;
    p.resources = Array.from({ length: 6 }, (_, n) => ({ uid: `r${i}${n}`, isEx: false, rested: false }));
  });
  return s;
}

const kinds = (b: Beat[]) => b.map(x => x.kind);

describe('Battle beats: everything is shown, in order', () => {
  it('shows an attack first, with both Units still on the board, and the damage after it', () => {
    const [a, d] = [unit('ST01-001', 0, 0), unit('ST03-008', 1, 3, true)];
    const prev = board(0, [a], [d]);
    const next = apply(prev, { type: 'DECLARE_ATTACK', attackerUid: a.uid, target: { kind: 'unit', unitUid: d.uid } });
    expect(next.players[1].units).toHaveLength(0);
    const { beats } = planBeats(prev, next, [], 0);
    expect(kinds(beats)).toEqual(['attack', 'settle']);
    expect(beats[0].state.players[1].units[0].uid).toBe(d.uid);
    expect(beats[0].state.battle).toMatchObject({ attackerUid: a.uid, target: { kind: 'unit', unitUid: d.uid } });
    expect(beats[0].state.log.at(-1)!.type).toBe('ATTACK_DECLARE');
    expect(beats[1].state).toBe(next);
  });

  it('shows the Blocker stepping in before the hit', () => {
    const [a, b] = [unit('ST03-008', 1, 0), unit('ST01-008', 0, 2)];
    const prev = board(1, [b], [a]);
    const mid = apply(prev, { type: 'DECLARE_ATTACK', attackerUid: a.uid, target: { kind: 'player' } });
    expect(mid.phase).toBe('battle_block');
    const next = apply(mid, { type: 'DECLARE_BLOCK', blockerUid: b.uid });
    const { beats } = planBeats(mid, next, [], 0);
    expect(kinds(beats)).toEqual(['block', 'settle']);
    expect(beats[0].state.battle).toMatchObject({ blockedByUid: b.uid, target: { kind: 'unit', unitUid: b.uid } });
  });

  for (const seat of [0, 1] as Seat[]) {
    it(`Close Combat played by seat ${seat} names the card and its target, even when that Unit is destroyed`, () => {
      const victim = unit('ST03-008', seat === 0 ? 1 : 0, 4);
      const prev = board(seat, seat === 0 ? [] : [victim], seat === 0 ? [victim] : []);
      prev.players[seat].hand = [{ uid: 'cc', cardId: 'ST03-013', owner: seat }];
      const asked = apply(prev, { type: 'PLAY_COMMAND', cardUid: 'cc' });
      expect(asked.pending?.sourceCardId).toBe('ST03-013');
      const first = planBeats(prev, asked, [], 0);
      expect(kinds(first.beats)).toEqual(['settle']); // the target is not known yet: held, not dropped
      expect(first.held.some(e => e.type === 'COMMAND_PLAY')).toBe(true);

      const done = apply(asked, { type: 'ANSWER_CHOICE', choiceIds: [asked.pending!.options[0].id] });
      const { beats, held } = planBeats(asked, done, first.held, 0);
      expect(kinds(beats)).toEqual(['play', 'settle']);
      expect(held).toEqual([]);
      expect(beats[0].notices).toHaveLength(1);
      expect(beats[0].notices[0]).toMatchObject({
        cardId: 'ST03-013',
        actorLabel: seat === 0 ? 'YOUR PLAY' : 'ENEMY PLAY',
        targets: [{ cardId: 'ST03-008', slotIndex: 4, zone: 'unit' }],
      });
      expect(beats[0].notices[0].targets[0].effect).toContain('Destroyed');
      // The notice is up while its target is still standing
      expect(beats[0].state.players[victim.owner].units).toHaveLength(1);
    });
  }

  it('loses nothing over whole matches: every attack gets its beat and every Command or Burst its notice', () => {
    for (let n = 0; n < 6; n++) {
      let s = match(90 + n, DECKS[(n * 3) % DECKS.length], DECKS[(n * 5 + 1) % DECKS.length]);
      const start = s.log.length;
      let held: LogEvent[] = [];
      const shown = { attack: 0, block: 0, play: 0 };
      for (let i = 0; i < 700 && s.winner === null; i++) {
        const next = apply(s, chooseAiAction(s, 'easy'));
        const plan = planBeats(s, next, held, 0);
        expect(plan.beats.at(-1)).toMatchObject({ kind: 'settle' });
        expect(plan.beats.at(-1)!.state).toBe(next);
        for (const b of plan.beats) {
          if (b.kind === 'attack' || b.kind === 'block') shown[b.kind]++;
          shown.play += b.notices.filter(x => ['COMMAND PLAYED', 'SHIELD BURST!'].includes(x.actionKind)).length;
        }
        held = plan.held;
        s = next;
      }
      const events = s.log.slice(start).filter(e => !held.includes(e));
      const count = (...t: string[]) => events.filter(e => t.includes(e.type)).length;
      expect(shown).toEqual({ attack: count('ATTACK_DECLARE'), block: count('BLOCK_DECLARE'), play: count('COMMAND_PLAY', 'BURST_TRIGGER') });
      expect(shown.attack).toBeGreaterThan(0);
    }
  });

  it("keeps the player's own quiet effects out of the center of the screen (PLAN D11)", () => {
    const heal = { seq: 1, turn: 1, seat: 0, type: 'UNIT_RECOVER', message: 'x', sourceCardId: 'ST01-001', cardId: 'ST01-001', amount: 1 } as LogEvent;
    expect(buildNotices([heal], 0)).toEqual([]);
  });
});
