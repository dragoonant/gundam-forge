import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/data/cards.ts';
import { DECKS, expandDeck } from '../src/data/decks.ts';
import { TOKENS } from '../src/data/tokens.ts';
import { apply, createMatch, legalActions, nextRand, type GameState, type LogEvent, type Seat } from '../src/engine/index.ts';

function playRandomGame(g: number): GameState {
  const d0 = DECKS[g % DECKS.length];
  const d1 = DECKS[(g + 7) % DECKS.length];
  let state = createMatch({
    seed: 400 + g * 17,
    decks: [expandDeck(d0.entries), expandDeck(d1.entries)],
    deckIds: [d0.id, d1.id],
    deckNames: [d0.name, d1.name],
    firstSeat: (g % 2) as Seat,
  });
  let seed = 77 + g;
  for (let i = 0; i < 500 && state.winner === null; i++) {
    const acts = legalActions(state);
    const nonEnd = acts.filter(a => a.type !== 'END_MAIN_PHASE');
    const r = nextRand(seed);
    seed = r.nextSeed;
    const pool = nonEnd.length > 0 && r.value < 0.85 ? nonEnd : acts;
    const r2 = nextRand(seed);
    seed = r2.nextSeed;
    state = apply(state, pool[Math.floor(r2.value * pool.length)]);
  }
  return state;
}

describe('Rule 40: every effect event says which card did it and where', () => {
  const events: LogEvent[] = [];
  for (let g = 0; g < DECKS.length; g++) events.push(...playRandomGame(g).log);
  const of = (type: LogEvent['type']) => events.filter(e => e.type === type);

  it('activated abilities carry a readable label and a board position, never the internal key', () => {
    const acts = of('ABILITY_ACTIVATE');
    expect(acts.length).toBeGreaterThan(20);
    for (const e of acts) {
      expect(e.detail, e.message).toBeTruthy();
      expect(e.message).not.toMatch(/[A-Z]{2}\d{2}-\d{3}|activated SUPPORT/);
      expect(e.slotIndex !== undefined || e.targetZone === 'base', e.message).toBe(true);
    }
  });

  it('discards from hand, exiles and set-active effects name the acting card', () => {
    const named = (e: LogEvent) => e.sourceCardId ?? (e.type === 'ACTIVE_UNIT' ? e.cardId : undefined);
    const discards = of('CARD_DISCARD').filter(e => !/hand limit/i.test(e.message));
    const checked = [...discards, ...of('EXILE'), ...of('ACTIVE_UNIT')];
    expect(checked.length).toBeGreaterThan(20);
    for (const e of checked) {
      const id = named(e);
      expect(id && (CARDS[id] ?? TOKENS[id]), `${e.type}: ${e.message}`).toBeTruthy();
    }
  });

  it('Base and Breach damage always point at the damaged side', () => {
    expect(of('DAMAGE_BASE').length).toBeGreaterThan(20);
    for (const e of of('DAMAGE_BASE')) expect(e.targetZone === 'base' && e.targetSeat !== undefined, e.message).toBe(true);
    for (const e of of('BREACH_DAMAGE')) expect(e.targetSeat, e.message).toBe(e.seat === 0 ? 1 : 0);
  });
});
