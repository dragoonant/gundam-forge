import { describe, expect, it } from 'vitest';
import { chooseAiAction } from '../src/ai/decider.ts';
import { DECKS, expandDeck } from '../src/data/decks.ts';
import { apply, createMatch, type GameState, type UnitInPlay } from '../src/engine/index.ts';

function makeBaseMatch(seed = 42): GameState {
  const d0 = DECKS[0];
  const d1 = DECKS[1];
  let st = createMatch({
    seed,
    decks: [expandDeck(d0.entries), expandDeck(d1.entries)],
    deckIds: [d0.id, d1.id],
    deckNames: [d0.name, d1.name],
    firstSeat: 0,
    autoPassActionSteps: true,
  });
  st = apply(st, { type: 'MULLIGAN', keep: true });
  st = apply(st, { type: 'MULLIGAN', keep: true });
  return st;
}

function makeUnit(uid: string, cardId: string, owner: 0 | 1, slotIndex: number, rested = false): UnitInPlay {
  return {
    uid,
    cardId,
    isToken: false,
    owner,
    rested,
    damage: 0,
    deployedTurn: 0,
    slotIndex,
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
  };
}

describe('Hard AI Tactical Defense, Threat Targeting & Counter Holding', () => {
  it('holds upright Blocker when low on shields and facing opponent alpha-strike lethal', () => {
    const st = makeBaseMatch(101);
    st.turn = 6;
    st.activeSeat = 1;
    st.phase = 'main';
    const ai = st.players[1];
    const human = st.players[0];

    // AI has 0 shields, no base, 1 active Blocker (Altron Gundam EW, 3/4 Blocker), empty hand
    ai.shields = [];
    ai.base = null;
    ai.hand = [];
    ai.units = [makeUnit('ai-blk', 'GD06-064', 1, 0, false)];

    // Human has 4 shields, EX Base, and 1 active attacker (threatening lethal if AI taps its Blocker!)
    human.units = [makeUnit('hu-atk', 'GD01-001', 0, 0, false)];

    const act = chooseAiAction(st, 'hard');
    // Hard AI must NOT tap its only Blocker to attack face when opponent threatens lethal!
    expect(act.type).toBe('END_MAIN_PHASE');
  });

  it('prioritizes eliminating high-value boss threats cleanly over blind face pokes or fodder', () => {
    const st = makeBaseMatch(102);
    st.turn = 7;
    st.activeSeat = 1;
    st.phase = 'main';
    const ai = st.players[1];
    const human = st.players[0];

    ai.shields = ai.shields.slice(0, 2);
    ai.hand = [];
    // AI has a sturdy ready attacker (GD04-066 Unicorn Awakened: 4/6)
    ai.units = [makeUnit('ai-ace', 'GD04-066', 1, 0, false)];
    // Human has 2 rested units: a 1/1 Demi Trainer AND a rested high-value Sinanju (5/4, damaged to 4 HP)
    // Wait: Sinanju has 5 AP / 4 HP -> Unicorn Awakened (4/6) kills Sinanju AND survives at 1 HP!
    const fodder = makeUnit('hu-fodder', 'ST01-008', 0, 0, true);
    const boss = makeUnit('hu-boss', 'ST03-001', 0, 1, true);
    human.units = [fodder, boss];

    const act = chooseAiAction(st, 'hard');
    expect(act.type).toBe('DECLARE_ATTACK');
    if (act.type === 'DECLARE_ATTACK') {
      expect(act.target).toEqual({ kind: 'unit', unitUid: 'hu-boss' });
    }
  });

  it('saves Unforeseen Incident (Action counter) + open resources on Main Phase instead of wasting it', () => {
    const st = makeBaseMatch(103);
    st.turn = 5;
    st.activeSeat = 1;
    st.phase = 'main';
    const ai = st.players[1];
    const human = st.players[0];

    ai.shields = ai.shields.slice(0, 1);
    ai.base = null;
    ai.resources = [
      { uid: 'r1', isEx: false, rested: false },
      { uid: 'r2', isEx: false, rested: false },
      { uid: 'r3', isEx: false, rested: false },
    ];
    // AI holds Unforeseen Incident (Lv3 C1 Action: enemy AP-3 this turn) and no ready attackers
    ai.hand = [{ uid: 'cmd-ui', cardId: 'ST01-014', owner: 1 }];
    ai.units = [];
    // Human has an active attacker waiting for next turn
    human.units = [makeUnit('hu-atk', 'GD01-001', 0, 0, false)];

    const act = chooseAiAction(st, 'hard');
    // Must pass Main Phase holding Unforeseen Incident + open resources for opponent's attack!
    expect(act.type).toBe('END_MAIN_PHASE');
  });

  it('fires saved Action counter during Battle Action Step to survive lethal attack', () => {
    const st = makeBaseMatch(104);
    st.turn = 6;
    st.activeSeat = 0;
    st.phase = 'main';
    const ai = st.players[1];
    const human = st.players[0];

    // AI at 0 shields, no base, holding Unforeseen Incident + open resources!
    ai.shields = [];
    ai.base = null;
    ai.units = [];
    ai.resources = [
      { uid: 'r1', isEx: false, rested: false },
      { uid: 'r2', isEx: false, rested: false },
      { uid: 'r3', isEx: false, rested: false },
    ];
    ai.hand = [{ uid: 'cmd-ui', cardId: 'ST01-014', owner: 1 }];

    // Human attacks directly for lethal with a 3-AP Gundam
    human.units = [makeUnit('hu-atk', 'GD01-001', 0, 0, false)];
    const battleState = apply(st, {
      type: 'DECLARE_ATTACK',
      attackerUid: 'hu-atk',
      target: { kind: 'player' },
    });

    expect(battleState.phase).toBe('battle_action');
    const defAct = chooseAiAction(battleState, 'hard');
    // Hard AI MUST play Unforeseen Incident to drop attacker AP from 3 -> 0 and survive lethal!
    expect(defAct).toEqual({ type: 'PLAY_COMMAND', cardUid: 'cmd-ui' });

    const afterCmd = apply(battleState, defAct);
    const pickTarget = chooseAiAction(afterCmd, 'hard');
    const resolved = apply(afterCmd, pickTarget);
    // AI survives!
    expect(resolved.winner).toBeNull();
  });

  it('fires saved damage removal counter (Close Combat) during Battle Action Step to destroy lethal 2-HP attacker', () => {
    const st = makeBaseMatch(105);
    st.turn = 6;
    st.activeSeat = 0;
    st.phase = 'main';
    const ai = st.players[1];
    const human = st.players[0];

    ai.shields = [];
    ai.base = null;
    ai.units = [];
    ai.resources = [
      { uid: 'r1', isEx: false, rested: false },
      { uid: 'r2', isEx: false, rested: false },
    ];
    // AI holds Close Combat (Lv2 C2 Action: Deal 2 dmg to enemy Unit)
    ai.hand = [{ uid: 'cmd-cc', cardId: 'ST03-013', owner: 1 }];

    // Human attacks for lethal with a 2-HP GM (2/2)
    human.units = [makeUnit('hu-gm', 'ST01-005', 0, 0, false)];
    const battleState = apply(st, {
      type: 'DECLARE_ATTACK',
      attackerUid: 'hu-gm',
      target: { kind: 'player' },
    });

    expect(battleState.phase).toBe('battle_action');
    const defAct = chooseAiAction(battleState, 'hard');
    expect(defAct).toEqual({ type: 'PLAY_COMMAND', cardUid: 'cmd-cc' });

    const afterCmd = apply(battleState, defAct);
    const pickTarget = chooseAiAction(afterCmd, 'hard');
    const resolved = apply(afterCmd, pickTarget);
    // Attacker destroyed before Damage Step -> AI survives!
    expect(resolved.winner).toBeNull();
    expect(resolved.players[0].units.length).toBe(0);
  });
});
