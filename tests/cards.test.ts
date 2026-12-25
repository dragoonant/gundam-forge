import { describe, expect, it } from 'vitest';
import { DECKS, expandDeck } from '../src/data/decks.ts';
import {
  apply,
  createMatch,
  getEffectiveStats,
  legalActions,
  type GameState,
} from '../src/engine/index.ts';

function setupReadyState(d0 = 0, d1 = 1): GameState {
  let s = createMatch({
    seed: 123,
    decks: [expandDeck(DECKS[d0].entries), expandDeck(DECKS[d1].entries)],
    deckIds: [DECKS[d0].id, DECKS[d1].id],
    deckNames: [DECKS[d0].name, DECKS[d1].name],
    firstSeat: 0,
    autoPassActionSteps: true,
  });
  s = apply(s, { type: 'MULLIGAN', keep: true });
  s = apply(s, { type: 'MULLIGAN', keep: true });
  for (let i = 0; i < 8; i++) s.players[0].resources.push({ uid: `res-${i}`, isEx: false, rested: false });
  return s;
}

describe('Signature Archetype Card Behaviour Tests (All 5 Colors)', () => {
  it('Blue: White Base (ST01-015) deploys Shield->Hand (no Burst) and activates token deploy', () => {
    const s = setupReadyState(0, 1);
    const shieldsBefore = s.players[0].shields.length;
    const handBefore = s.players[0].hand.length;
    s.players[0].hand.push({ uid: 'wb-1', cardId: 'ST01-015', owner: 0 });
    let s1 = apply(s, { type: 'DEPLOY_BASE', cardUid: 'wb-1' });
    expect(s1.players[0].base?.cardId).toBe('ST01-015');
    expect(s1.players[0].shields.length).toBe(shieldsBefore - 1);
    expect(s1.players[0].hand.length).toBe(handBefore + 1); // -1 played +1 shield
    // Activate White Base with 0 Units -> deploys 3/3 Gundam token
    s1 = apply(s1, { type: 'ACTIVATE_ABILITY', sourceUid: 'wb-1', abilityKey: 'ST01-015-TOKEN' });
    expect(s1.players[0].units.length).toBe(1);
    expect(s1.players[0].units[0].cardId).toBe('T-GUNDAM');
  });

  it('Green: Wing Gundam Zero (GD01-024) sweeps Lv<=5 Units on deploy', () => {
    const s = setupReadyState(1, 2);
    s.players[1].units.push({
      uid: 'z1',
      cardId: 'ST03-008', // Lv2 1/2
      isToken: false,
      owner: 1,
      rested: false,
      damage: 0,
      deployedTurn: 0,
      slotIndex: 0,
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
    });
    s.players[0].hand.push({ uid: 'wz-1', cardId: 'GD01-024', owner: 0 });
    const s1 = apply(s, { type: 'DEPLOY_UNIT', cardUid: 'wz-1' });
    expect(s1.players[1].units.length).toBe(0);
    expect(s1.players[0].units[0].cardId).toBe('GD01-024');
  });

  it('Red: Support 2 (ST03-004 Gaza D) rests to grant +2 AP to another ally', () => {
    const s = setupReadyState(2, 0);
    s.players[0].hand.push({ uid: 'gaza', cardId: 'ST03-004', owner: 0 });
    s.players[0].hand.push({ uid: 'zaku', cardId: 'ST03-008', owner: 0 });
    let s1 = apply(s, { type: 'DEPLOY_UNIT', cardUid: 'gaza' });
    s1 = apply(s1, { type: 'DEPLOY_UNIT', cardUid: 'zaku' });
    s1 = apply(s1, { type: 'ACTIVATE_ABILITY', sourceUid: 'gaza', abilityKey: 'SUPPORT' });
    expect(s1.pending?.kind).toBe('SELECT_TARGET');
    s1 = apply(s1, { type: 'ANSWER_CHOICE', choiceIds: ['zaku'] });
    const zStats = getEffectiveStats(s1, 0, s1.players[0].units.find(u => u.uid === 'zaku')!);
    expect(zStats.ap).toBe(3); // 1 base + 2 Support
  });

  it('White: Justice Gundam (GD01-066) deploys Fatum-00 Blocker token', () => {
    const s = setupReadyState(3, 2);
    s.players[0].hand.push({ uid: 'just', cardId: 'GD01-066', owner: 0 });
    const s1 = apply(s, { type: 'DEPLOY_UNIT', cardUid: 'just' });
    expect(s1.players[0].units.length).toBe(2);
    const tok = s1.players[0].units.find(u => u.cardId === 'T-FATUM-00')!;
    expect(getEffectiveStats(s1, 0, tok).keywords.blocker).toBe(true);
  });

  it('Purple: Barbatos Lupus Rex (GD05-051) scales AP with damage received & triggers end-turn self-ping unrest', () => {
    const s = setupReadyState(4, 0);
    s.players[0].hand.push({ uid: 'rex', cardId: 'GD05-051', owner: 0 });
    s.players[0].hand.push({ uid: 'wib', cardId: 'ST05-013', owner: 0 }); // With Iron and Blood: 1 dmg & AP+3
    let s1 = apply(s, { type: 'DEPLOY_UNIT', cardUid: 'rex' });
    s1 = apply(s1, { type: 'PLAY_COMMAND', cardUid: 'wib' });
    s1 = apply(s1, { type: 'ANSWER_CHOICE', choiceIds: ['rex'] });
    const stats = getEffectiveStats(s1, 0, s1.players[0].units[0]);
    // 4 base + 1 from damage taken + 3 from With Iron and Blood = 8 AP!
    expect(stats.ap).toBe(8);
    expect(s1.players[0].units[0].damage).toBe(1);
  });

  it('Purple/Green: Gundam Exia (ST07-001) mills 2 on pair and draws 1 if CB card milled', () => {
    const s = setupReadyState(5, 0);
    s.players[0].hand.push({ uid: 'exia', cardId: 'ST07-001', owner: 0 });
    s.players[0].hand.push({ uid: 'sets', cardId: 'ST07-009', owner: 0 });
    // Guarantee top deck card is CB
    s.players[0].deck.unshift({ uid: 'cb-top', cardId: 'ST07-002', owner: 0 });
    let s1 = apply(s, { type: 'DEPLOY_UNIT', cardUid: 'exia' });
    const handBeforePair = s1.players[0].hand.length;
    s1 = apply(s1, { type: 'PAIR_PILOT', cardUid: 'sets', targetUnitUid: 'exia' });
    expect(s1.players[0].trash.length).toBeGreaterThanOrEqual(2);
    // -1 played pilot +1 drawn card = same hand size
    expect(s1.players[0].hand.length).toBe(handBeforePair);
  });

  it('Command-Pilot Hybrid (ST01-012 Thoroughly Damaged): can be paired as Hayato Kobayashi Pilot', () => {
    const s = setupReadyState(0, 1);
    s.players[0].hand.push({ uid: 'gt', cardId: 'ST01-004', owner: 0 }); // Guntank links [Hayato Kobayashi]
    s.players[0].hand.push({ uid: 'td', cardId: 'ST01-012', owner: 0 });
    let s1 = apply(s, { type: 'DEPLOY_UNIT', cardUid: 'gt' });
    expect(legalActions(s1).some(a => a.type === 'PLAY_COMMAND' && a.cardUid === 'td' && a.asPilotTargetUid === 'gt')).toBe(true);
    s1 = apply(s1, { type: 'PLAY_COMMAND', cardUid: 'td', asPilotTargetUid: 'gt' });
    const st = getEffectiveStats(s1, 0, s1.players[0].units[0]);
    expect(st.isLinked).toBe(true); // Linked via Command-Pilot [Hayato Kobayashi]!
    expect(st.maxHp).toBe(4); // 3 + 1
  });
});
