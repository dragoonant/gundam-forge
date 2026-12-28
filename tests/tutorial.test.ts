import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/data/cards.ts';
import { apply, getActingSeat, legalActions, type GameState, type Seat } from '../src/engine/index.ts';
import { advanceStep, enemyMove, LESSONS } from '../src/tutorial/lessons.ts';

function deckOf(s: GameState, seat: Seat): string[] {
  const p = s.players[seat];
  const pilots = p.units.flatMap(u => (u.pilot ? [u.pilot] : []));
  const base = p.base && !p.base.isToken ? [p.base] : [];
  // A revealed Burst card is held by the question on screen until it is answered
  const held = s.pending?.kind === 'BURST_DECISION' && s.pending.seat === seat ? [{ cardId: s.pending.sourceCardId! }] : [];
  return [...held, ...p.hand, ...p.deck, ...p.shields, ...p.trash, ...p.exile, ...p.units.filter(u => !u.isToken), ...pilots, ...base]
    .map(c => c.cardId)
    .sort();
}

/** Every way of doing only what the coach asks must reach the end. */
function playAll(lesson: (typeof LESSONS)[number], pick: (n: number) => number) {
  let s = lesson.build();
  let step = advanceStep(lesson, s, 0);
  for (let i = 0; i < 80 && step < lesson.steps.length; i++) {
    const legal = legalActions(s);
    if (getActingSeat(s) === 1) s = apply(s, enemyMove(lesson, s));
    else {
      const allowed = legal.filter(a => lesson.steps[step].allow(a, s));
      expect(allowed.length, `${lesson.id} step ${step + 1} leaves the player something to do (phase ${s.phase})`).toBeGreaterThan(0);
      s = apply(s, allowed[pick(allowed.length)]);
    }
    for (const seat of [0, 1] as Seat[]) {
      expect(deckOf(s, seat), `${lesson.id}: seat ${seat} keeps exactly its 50 cards`).toEqual([...lesson.config.decks[seat]].sort());
      const p = s.players[seat];
      expect(p.resources.filter(r => !r.isEx).length + p.resourceDeckCount).toBe(10);
    }
    step = advanceStep(lesson, s, step);
  }
  return { s, step };
}

describe('Tutorial Dojo lessons run on the real engine (Rule 38)', () => {
  it('numbers lessons 2 to 8 with unique ids', () => {
    expect(LESSONS.map(l => l.num)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(new Set(LESSONS.map(l => l.id)).size).toBe(7);
  });

  for (const lesson of LESSONS) {
    describe(`${lesson.num}. ${lesson.title}`, () => {
      it('starts legal, unsolved and identical every time', () => {
        const s = lesson.build();
        expect(lesson.config.decks.map(d => d.length)).toEqual([50, 50]);
        expect(lesson.build()).toEqual(s);
        expect(advanceStep(lesson, s, 0)).toBe(0);
        // No surprise Burst except the one a lesson is about
        const bursts = s.players.flatMap(p => p.shields.filter(c => CARDS[c.cardId].timings.includes('Burst')).map(c => c.cardId));
        expect(bursts).toEqual(lesson.id === 'shields' ? ['ST01-010'] : []);
      });

      it('finishes on cue, with the first and the last allowed move at every step', () => {
        for (const pick of [() => 0, (n: number) => n - 1]) {
          const { s, step } = playAll(lesson, pick);
          expect(step).toBe(lesson.steps.length);
          expect(s.winner).toBe(lesson.id === 'finish' ? 0 : null);
        }
      });
    });
  }
});
