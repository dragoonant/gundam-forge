import { describe, expect, it } from 'vitest';
import { DECKS, expandDeck } from '../src/data/decks.ts';
import {
  apply,
  bounceUnitToHand,
  createMatch,
  dealDamageToShieldArea,
  dealDamageToUnit,
  getEffectiveStats,
  legalActions,
  makeTrace,
  previewUnitCombat,
  replayTrace,
  view,
  type GameState,
  type MatchConfig,
} from '../src/engine/index.ts';

function makeTestMatch(d0Idx = 0, d1Idx = 1, seed = 42): { config: MatchConfig; state: GameState } {
  const d0 = DECKS[d0Idx];
  const d1 = DECKS[d1Idx];
  const config: MatchConfig = {
    seed,
    decks: [expandDeck(d0.entries), expandDeck(d1.entries)],
    deckIds: [d0.id, d1.id],
    deckNames: [d0.name, d1.name],
    firstSeat: 0,
    autoPassActionSteps: true,
  };
  let s = createMatch(config);
  s = apply(s, { type: 'MULLIGAN', keep: true });
  s = apply(s, { type: 'MULLIGAN', keep: true });
  return { config, state: s };
}

describe('Official Bandai GCG Core Rules (1:1 Fidelity)', () => {
  it('Q8/Q10/Q11/Q12/Q15: Setup places EX Base (0/3), 6 Shields, P2 EX Resource, and P1 draws on Turn 1', () => {
    const { state } = makeTestMatch();
    expect(state.phase).toBe('main');
    expect(state.turn).toBe(1);
    expect(state.activeSeat).toBe(0);
    // Both have EX Base (0/3)
    expect(state.players[0].base?.cardId).toBe('EX-BASE');
    expect(state.players[1].base?.cardId).toBe('EX-BASE');
    // Both have 6 Shields
    expect(state.players[0].shields.length).toBe(6);
    expect(state.players[1].shields.length).toBe(6);
    // P1 drew 1 on Turn 1 (5 + 1 = 6) and placed 1 regular Resource (9 left in Resource Deck)
    expect(state.players[0].hand.length).toBe(6);
    expect(state.players[0].resources.length).toBe(1);
    expect(state.players[0].resourceDeckCount).toBe(9);
    // P2 starts with 1 EX Resource and 5 cards in hand
    expect(state.players[1].hand.length).toBe(5);
    expect(state.players[1].resources.length).toBe(1);
    expect(state.players[1].resources[0].isEx).toBe(true);
    expect(state.players[1].resourceDeckCount).toBe(10);
  });

  it('Q10: Mulligan redraws 5 new cards and conserves all 50 cards', () => {
    const d0 = DECKS[0];
    const d1 = DECKS[1];
    let s = createMatch({
      seed: 99,
      decks: [expandDeck(d0.entries), expandDeck(d1.entries)],
      deckIds: [d0.id, d1.id],
      deckNames: [d0.name, d1.name],
      firstSeat: 0,
    });
    const oldHandUids = s.players[0].hand.map(c => c.uid);
    s = apply(s, { type: 'MULLIGAN', keep: false });
    const newHandUids = s.players[0].hand.map(c => c.uid);
    expect(newHandUids.every(u => !oldHandUids.includes(u))).toBe(true);
    expect(s.players[0].hand.length + s.players[0].deck.length).toBe(50);
  });

  it('Q21/Q22: Paying cost with EX Resource removes it from the game and lowers Lv', () => {
    const { state } = makeTestMatch();
    // Advance to P2 turn (has 1 EX Resource + 1 regular Resource = Lv.2)
    let s = apply(state, { type: 'END_MAIN_PHASE' });
    expect(s.activeSeat).toBe(1);
    expect(s.players[1].resources.length).toBe(2);
    // Inject a Cost-2 Lv-2 Unit into P2 hand so both regular and EX resource are spent
    s.players[1].hand.push({ uid: 'test-u2', cardId: 'ST02-005', owner: 1 });
    s = apply(s, { type: 'DEPLOY_UNIT', cardUid: 'test-u2' });
    // Regular resource rested, EX resource removed -> 1 resource left!
    expect(s.players[1].resources.length).toBe(1);
    expect(s.players[1].resources[0].isEx).toBe(false);
    expect(s.players[1].resources[0].rested).toBe(true);
  });

  it('Q31/Q48/Q89: Unit cannot attack on deploy turn unless Link Unit; non-matching Pilot still grants AP/HP', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    // Give P1 5 resources
    for (let i = 0; i < 4; i++) s.players[0].resources.push({ uid: `rx-${i}`, isEx: false, rested: false });
    s.players[0].hand.push({ uid: 'u-gundam', cardId: 'ST01-001', owner: 0 });
    s.players[0].hand.push({ uid: 'p-suletta', cardId: 'ST01-011', owner: 0 });
    s.players[0].hand.push({ uid: 'u-gundam2', cardId: 'ST01-001', owner: 0 });
    s.players[0].hand.push({ uid: 'p-amuro', cardId: 'ST01-010', owner: 0 });
    for (let i = 0; i < 6; i++) s.players[0].resources.push({ uid: `ry-${i}`, isEx: false, rested: false });

    // Deploy Gundam #1 and pair non-matching Suletta (+1/+2)
    let s1 = apply(s, { type: 'DEPLOY_UNIT', cardUid: 'u-gundam' });
    s1 = apply(s1, { type: 'PAIR_PILOT', cardUid: 'p-suletta', targetUnitUid: 'u-gundam' });
    const stats1 = getEffectiveStats(s1, 0, s1.players[0].units[0]);
    expect(stats1.isLinked).toBe(false);
    expect(stats1.ap).toBe(3 + 1 + 1); // 3 base + 1 Suletta + 1 ST01-001 During Pair aura
    expect(stats1.maxHp).toBe(4 + 2);
    expect(stats1.canAttackNow).toBe(false); // Cannot attack turn deployed without Link

    // Deploy Gundam #2 and pair matching Amuro Ray -> Link Unit CAN attack immediately!
    let s2 = apply(s1, { type: 'DEPLOY_UNIT', cardUid: 'u-gundam2' });
    s2 = apply(s2, { type: 'PAIR_PILOT', cardUid: 'p-amuro', targetUnitUid: 'u-gundam2' });
    const stats2 = getEffectiveStats(s2, 0, s2.players[0].units[1]);
    expect(stats2.isLinked).toBe(true);
    expect(stats2.canAttackNow).toBe(true);
  });

  it('Q39/Q61/Q62: First Strike deals damage first and prevents counter-damage on lethal', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    // Attacker: GD05-055 Destiny Gundam (5/6 First Strike) deployed turn 0
    s.players[0].units.push({
      uid: 'att',
      cardId: 'GD05-055',
      isToken: false,
      owner: 0,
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
    // Defender: rested 4/4 Unit
    s.players[1].units.push({
      uid: 'def',
      cardId: 'ST01-006',
      isToken: false,
      owner: 1,
      rested: true,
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
    const after = apply(s, { type: 'DECLARE_ATTACK', attackerUid: 'att', target: { kind: 'unit', unitUid: 'def' } });
    expect(after.players[1].units.length).toBe(0);
    expect(after.players[0].units[0].damage).toBe(0); // Zero counter-damage!
  });

  it('Q53/Q55/Q56: Breach deals shield-area damage even on mutual KO and before enemy Destroyed trigger', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    // Attacker: ST02-001 Wing Gundam (4/5 Breach 5)
    s.players[0].units.push({
      uid: 'wing',
      cardId: 'ST02-001',
      isToken: false,
      owner: 0,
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
    // Defender: rested 5/4 Unit (mutual KO!)
    s.players[1].units.push({
      uid: 'opp-u',
      cardId: 'GD01-044',
      isToken: false,
      owner: 1,
      rested: true,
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
    const after = apply(s, { type: 'DECLARE_ATTACK', attackerUid: 'wing', target: { kind: 'unit', unitUid: 'opp-u' } });
    // Mutual KO happened
    expect(after.players[0].units.length).toBe(0);
    expect(after.players[1].units.length).toBe(0);
    // Breach 5 destroyed opponent's EX Base (0/3)!
    expect(after.players[1].base).toBeNull();
  });

  it('Q165/Q167: Suppression breaks 2 Shields at once, and with 1 Shield does NOT deal direct win damage', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    s.players[1].base = null;
    // Remove Bursts from top shields by replacing with non-Burst GM cards
    s.players[1].shields = [
      { uid: 'sh1', cardId: 'ST01-005', owner: 1 },
      { uid: 'sh2', cardId: 'ST01-005', owner: 1 },
      { uid: 'sh3', cardId: 'ST01-005', owner: 1 },
    ];
    dealDamageToShieldArea(s, 1, 5, { isBattle: true, isSuppression: true, sourceSeat: 0 });
    expect(s.players[1].shields.length).toBe(1);
    expect(s.winner).toBeNull();

    // Now only 1 Shield remains -> Suppression breaks that 1 Shield ONLY, does not win yet (Q167)!
    dealDamageToShieldArea(s, 1, 5, { isBattle: true, isSuppression: true, sourceSeat: 0 });
    expect(s.players[1].shields.length).toBe(0);
    expect(s.winner).toBeNull();

    // Next direct battle hit wins!
    dealDamageToShieldArea(s, 1, 5, { isBattle: true, isSuppression: true, sourceSeat: 0 });
    expect(s.winner).toBe(0);
  });

  it('Q59/Q64: Blocker intercepts attacks unless attacker has High-Maneuver', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    // Blocker on P2 side: Demi Trainer
    s.players[1].units.push({
      uid: 'blk',
      cardId: 'ST01-008',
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
    // Normal attacker: GM (2/2) -> triggers Block Step!
    s.players[0].units.push({
      uid: 'gm',
      cardId: 'ST01-005',
      isToken: false,
      owner: 0,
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
    const sBlock = apply(s, { type: 'DECLARE_ATTACK', attackerUid: 'gm', target: { kind: 'player' } });
    expect(sBlock.phase).toBe('battle_block');
    expect(legalActions(sBlock).some(a => a.type === 'DECLARE_BLOCK' && a.blockerUid === 'blk')).toBe(true);

    // High-Maneuver attacker: GD01-024 Wing Gundam Zero -> bypasses Block Step completely!
    const s2 = structuredClone(s);
    s2.players[0].units[0].cardId = 'GD01-024';
    const sNoBlock = apply(s2, { type: 'DECLARE_ATTACK', attackerUid: 'gm', target: { kind: 'player' } });
    expect(sNoBlock.phase).toBe('main'); // Skipped Block Step & damaged EX Base!
    expect(sNoBlock.players[1].base).toBeNull();
  });

  it('Hidden-info UID refresh prevents view(state, oppSeat) leaks after bounce to hand', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    s.players[1].units.push({
      uid: 'pub-unit-999',
      cardId: 'ST01-005',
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
    bounceUnitToHand(s, 1, 'pub-unit-999');
    const bounced = s.players[1].hand[s.players[1].hand.length - 1];
    expect(bounced.uid).not.toBe('pub-unit-999');
    const v0 = JSON.stringify(view(s, 0));
    expect(v0.includes(`"${bounced.uid}"`)).toBe(false);
  });

  it('Deterministic replayTrace reproduces exact state', () => {
    const { config, state } = makeTestMatch(2, 4, 777);
    let s = state;
    for (let i = 0; i < 12 && s.winner === null; i++) {
      const acts = legalActions(s);
      s = apply(s, acts[0]);
    }
    const trace = makeTrace(config, s);
    const replayed = replayTrace(trace);
    expect(replayed.turn).toBe(s.turn);
    expect(replayed.phase).toBe(s.phase);
    expect(replayed.log.length).toBe(s.log.length);
  });

  it('Q27/Q51: Repair heals at end of turn only when damaged; damage persists across turns', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    s.players[0].units.push({
      uid: 'g1',
      cardId: 'ST01-001', // Repair 2, 3/4
      isToken: false,
      owner: 0,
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
    dealDamageToUnit(s, 0, 'g1', 3, { isBattle: false, sourceSeat: 1 });
    expect(s.players[0].units[0].damage).toBe(3);
    const afterEnd = apply(s, { type: 'END_MAIN_PHASE' });
    // Repair 2 reduced damage from 3 -> 1 (persists!)
    expect(afterEnd.players[0].units[0].damage).toBe(1);
  });

  it('Audit #1 Regression: Post-damage Shield Burst prompt resolves once and NEVER double-hits Shields', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    s.players[1].base = null;
    // Top 2 shields are both Burst Pilots (ST01-010 Amuro Ray)
    s.players[1].shields = [
      { uid: 'sh-b1', cardId: 'ST01-010', owner: 1 },
      { uid: 'sh-b2', cardId: 'ST01-010', owner: 1 },
      { uid: 'sh-b3', cardId: 'ST01-005', owner: 1 },
    ];
    s.players[0].units.push({
      uid: 'att-gm',
      cardId: 'ST01-005', // 2/2 GM
      isToken: false,
      owner: 0,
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
    const afterAtk = apply(s, { type: 'DECLARE_ATTACK', attackerUid: 'att-gm', target: { kind: 'player' } });
    expect(afterAtk.pending?.kind).toBe('BURST_DECISION');
    expect(afterAtk.players[1].shields.length).toBe(2);

    // Accept Burst -> adds Amuro to P2 hand, battle ends cleanly with STILL 2 shields remaining!
    const afterBurst = apply(afterAtk, { type: 'ANSWER_CHOICE', choiceIds: ['YES'] });
    expect(afterBurst.phase).toBe('main');
    expect(afterBurst.battle).toBeNull();
    expect(afterBurst.pending).toBeNull();
    expect(afterBurst.players[1].shields.length).toBe(2);
  });

  it('Audit #6 Regression: Defending GD05-050 Exia Repair destroys Lv<=4 unpaired attacker on simultaneous lethal', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    // Attacker: 3/4 Lv.4 unpaired Unit (ST01-001)
    s.players[0].units.push({
      uid: 'att-lv4',
      cardId: 'ST01-001',
      isToken: false,
      owner: 0,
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
    // Defender: rested 2/1 GD05-050 Exia Repair
    s.players[1].units.push({
      uid: 'def-exia',
      cardId: 'GD05-050',
      isToken: false,
      owner: 1,
      rested: true,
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
    const after = apply(s, { type: 'DECLARE_ATTACK', attackerUid: 'att-lv4', target: { kind: 'unit', unitUid: 'def-exia' } });
    // Both Units destroyed! Exia Repair's battle damage destroyed the 4-HP unpaired Lv.4 attacker!
    expect(after.players[1].units.length).toBe(0);
    expect(after.players[0].units.length).toBe(0);
  });

  it('Audit #8 Regression: GD01-090 Duo Maxwell blocks enemy AP debuffs without reducing friendly AP buffs', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    s.players[0].units.push({
      uid: 'ds',
      cardId: 'GD01-025', // Deathscythe 5/4 links [Duo Maxwell]
      isToken: false,
      owner: 0,
      rested: false,
      damage: 0,
      deployedTurn: 0,
      slotIndex: 0,
      pilot: { uid: 'p-duo', cardId: 'GD01-090', owner: 0 }, // +1/+2
      cantUnrestNextStart: false,
      cantAttackThisTurn: false,
      cantAttackPlayerThisTurn: false,
      canAttackActiveThisTurn: null,
      canAttackOnDeployTurn: false,
      usedAbilitiesThisTurn: [],
      tempApTurn: 2, // +2 friendly buff
      tempApBattle: 0,
      tempApEnemyDebuffTurn: 3, // -3 enemy debuff (must be completely ignored!)
      tempApEnemyDebuffBattle: 0,
      tempKeywordsTurn: [],
      tempKeywordsBattle: [],
      damageReductionNextTurn: 0,
      drawOnDestroyThisTurn: false,
    });
    const st = getEffectiveStats(s, 0, s.players[0].units[0]);
    expect(st.isLinked).toBe(true);
    expect(st.ap).toBe(5 + 1 + 2); // 8 AP (friendly +2 preserved, enemy -3 ignored!)
  });

  it('Expansion: GD02-002 Gundam Epyon untaps after any friendly battle KO & Pilot aliases link cleanly', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    const makeU = (uid: string, cardId: string, owner: 0 | 1, slotIndex: number, rested = false) => ({
      uid,
      cardId,
      isToken: false,
      owner,
      rested,
      damage: 0,
      deployedTurn: 0,
      slotIndex,
      pilot: null as { uid: string; cardId: string; owner: 0 | 1 } | null,
      cantUnrestNextStart: false,
      cantAttackThisTurn: false,
      cantAttackPlayerThisTurn: false,
      canAttackActiveThisTurn: null,
      canAttackOnDeployTurn: false,
      usedAbilitiesThisTurn: [] as string[],
      tempApTurn: 0,
      tempApBattle: 0,
      tempApEnemyDebuffTurn: 0,
      tempApEnemyDebuffBattle: 0,
      tempKeywordsTurn: [] as { name: 'Breach' | 'Repair' | 'First Strike' | 'High-Maneuver' | 'Suppression' | 'Blocker' | 'Support'; amount?: number }[],
      tempKeywordsBattle: [] as { name: 'Breach' | 'Repair' | 'First Strike' | 'High-Maneuver' | 'Suppression' | 'Blocker' | 'Support'; amount?: number }[],
      damageReductionNextTurn: 0,
      drawOnDestroyThisTurn: false,
    });
    const epyon = makeU('epyon', 'GD02-002', 0, 0, false);
    epyon.pilot = { uid: 'p-z', cardId: 'ST02-011', owner: 0 }; // Zechs Merquise -> links Epyon!
    const victim = makeU('vic', 'ST01-005', 1, 0, true); // 2/2 GM rested
    s.players[0].units.push(epyon);
    s.players[1].units.push(victim);

    const after = apply(s, { type: 'DECLARE_ATTACK', attackerUid: 'epyon', target: { kind: 'unit', unitUid: 'vic' } });
    // Epyon destroyed victim with battle dmg -> Epyon set itself ACTIVE again!
    expect(after.players[1].units.length).toBe(0);
    expect(after.players[0].units[0].rested).toBe(false);

    // Pilot alias rule check: Vidar (GD06-090) links as Gaelio Bauduin on Gundam Kimaris Vidar (GD06-038),
    // and Garrod Ran & Tiffa Adill (GD02-094) links as Garrod Ran on Gundam DX (GD04-049)
    const dx = makeU('dx', 'GD04-049', 0, 1);
    dx.pilot = { uid: 'p-gt', cardId: 'GD02-094', owner: 0 };
    const kv = makeU('kv', 'GD06-038', 0, 2);
    kv.pilot = { uid: 'p-vid', cardId: 'GD06-090', owner: 0 };
    expect(getEffectiveStats(after, 0, dx).isLinked).toBe(true);
    expect(getEffectiveStats(after, 0, kv).isLinked).toBe(true);
  });

  it('Expansion: GD01-046 Buster Gundam untaps once per turn when Supporting a ZAFT Unit while paired with Coordinator', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    const buster = {
      uid: 'buster',
      cardId: 'GD01-046',
      isToken: false,
      owner: 0 as const,
      rested: false,
      damage: 0,
      deployedTurn: 0,
      slotIndex: 0,
      pilot: { uid: 'p-dearka', cardId: 'GD01-095', owner: 0 as const }, // Coordinator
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
    const zaftAlly = {
      ...buster,
      uid: 'duel',
      cardId: 'GD01-045', // ZAFT Unit
      slotIndex: 1,
      pilot: null,
    };
    s.players[0].units.push(buster, zaftAlly);

    const s1 = apply(s, { type: 'ACTIVATE_ABILITY', sourceUid: 'buster', abilityKey: 'SUPPORT' });
    expect(s1.pending?.kind).toBe('SELECT_TARGET');
    const s2 = apply(s1, { type: 'ANSWER_CHOICE', choiceIds: ['duel'] });
    expect(s2.players[0].units[1].tempApTurn).toBe(3); // <Support 3>
    expect(s2.players[0].units[0].rested).toBe(false); // Buster Gundam untapped!
  });

  it('Expansion: GD03-019 AGE-2 Normal taunt forces enemy attacks onto itself & GD04-017 Zeong spawns Head token on KO', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    const makeU = (uid: string, cardId: string, owner: 0 | 1, slotIndex: number, rested = false) => ({
      uid,
      cardId,
      isToken: false,
      owner,
      rested,
      damage: 0,
      deployedTurn: 0,
      slotIndex,
      pilot: null as { uid: string; cardId: string; owner: 0 | 1 } | null,
      cantUnrestNextStart: false,
      cantAttackThisTurn: false,
      cantAttackPlayerThisTurn: false,
      canAttackActiveThisTurn: null,
      canAttackOnDeployTurn: false,
      usedAbilitiesThisTurn: [] as string[],
      tempApTurn: 0,
      tempApBattle: 0,
      tempApEnemyDebuffTurn: 0,
      tempApEnemyDebuffBattle: 0,
      tempKeywordsTurn: [] as { name: 'Breach' | 'Repair' | 'First Strike' | 'High-Maneuver' | 'Suppression' | 'Blocker' | 'Support'; amount?: number }[],
      tempKeywordsBattle: [] as { name: 'Breach' | 'Repair' | 'First Strike' | 'High-Maneuver' | 'Suppression' | 'Blocker' | 'Support'; amount?: number }[],
      damageReductionNextTurn: 0,
      drawOnDestroyThisTurn: false,
    });
    const att = makeU('att', 'ST01-001', 0, 0, false); // 3/4 Gundam
    const age2 = makeU('age2', 'GD03-019', 1, 0, true); // Rested AGE-2 Normal paired with Asemu (Lv4+)
    age2.pilot = { uid: 'p-asemu', cardId: 'GD03-086', owner: 1 };
    const zeong = makeU('zeong', 'GD04-017', 1, 1, true);
    s.players[0].units.push(att);
    s.players[1].units.push(age2, zeong);

    // AGE-2 Normal active taunt: opponent MUST attack AGE-2 Normal (cannot attack Player or Zeong)!
    const atkActions = legalActions(s).filter(a => a.type === 'DECLARE_ATTACK');
    expect(atkActions.length).toBe(1);
    expect(atkActions[0].type === 'DECLARE_ATTACK' && atkActions[0].target.kind === 'unit' && atkActions[0].target.unitUid).toBe('age2');

    // Destroy Zeong by damage -> deploys T-ZEONG-HEAD (3/1) rested token!
    dealDamageToUnit(s, 1, 'zeong', 10, { isBattle: false, sourceSeat: 0 });
    // Drain trigger queue via END_MAIN_PHASE or direct check via apply
    const afterEnd = apply(s, { type: 'END_MAIN_PHASE' });
    expect(afterEnd.players[1].units.some(u => u.cardId === 'T-ZEONG-HEAD')).toBe(true);
  });

  it('Expansion: GD05-018 Gundam Calibarn grants -3 damage shield to a friendly Unit when spending an EX Resource', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    s.players[0].units.push({
      uid: 'calibarn',
      cardId: 'GD05-018',
      isToken: false,
      owner: 0,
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
    // Give P1 1 rested regular + 1 active EX Resource, and a 1-cost GM (Lv.2) in hand
    s.players[0].resources = [
      { uid: 'r1', isEx: false, rested: true },
      { uid: 'rex1', isEx: true, rested: false },
    ];
    s.players[0].hand = [{ uid: 'h-gm', cardId: 'ST01-005', owner: 0 }];
    const s1 = apply(s, { type: 'DEPLOY_UNIT', cardUid: 'h-gm' });
    expect(s1.pending?.sourceCardId).toBe('GD05-018');
    const s2 = apply(s1, { type: 'ANSWER_CHOICE', choiceIds: ['calibarn'] });
    expect(s2.players[0].units[0].damageReductionTurn).toBe(3);
    // Enemy deals 4 damage -> reduced by 3 to only 1 damage!
    dealDamageToUnit(s2, 0, 'calibarn', 4, { isBattle: false, sourceSeat: 1 });
    expect(s2.players[0].units[0].damage).toBe(1);
  });

  it('Combat Forecast: previewUnitCombat accurately forecasts clean KO, mutual KO, First Strike, and instant KO', () => {
    const { state } = makeTestMatch();
    const s = structuredClone(state);
    const mk = (uid: string, cardId: string, owner: 0 | 1, slotIndex: number, rested = false) => ({
      uid,
      cardId,
      isToken: false,
      owner,
      rested,
      damage: 0,
      deployedTurn: 0,
      slotIndex,
      pilot: null as { uid: string; cardId: string; owner: 0 | 1 } | null,
      cantUnrestNextStart: false,
      cantAttackThisTurn: false,
      cantAttackPlayerThisTurn: false,
      canAttackActiveThisTurn: null,
      canAttackOnDeployTurn: false,
      usedAbilitiesThisTurn: [] as string[],
      tempApTurn: 0,
      tempApBattle: 0,
      tempApEnemyDebuffTurn: 0,
      tempApEnemyDebuffBattle: 0,
      tempKeywordsTurn: [] as { name: 'Breach' | 'Repair' | 'First Strike' | 'High-Maneuver' | 'Suppression' | 'Blocker' | 'Support'; amount?: number }[],
      tempKeywordsBattle: [] as { name: 'Breach' | 'Repair' | 'First Strike' | 'High-Maneuver' | 'Suppression' | 'Blocker' | 'Support'; amount?: number }[],
      damageReductionNextTurn: 0,
      drawOnDestroyThisTurn: false,
    });

    // 1. Clean KO: Gundam (3/4) into rested GM (2/2) -> defender destroyed (2->0), attacker survives (4->2)
    s.players[0].units.push(mk('att-g', 'ST01-001', 0, 0, false));
    s.players[1].units.push(mk('def-gm', 'ST01-005', 1, 0, true));
    const f1 = previewUnitCombat(s, 0, 'att-g', 'def-gm')!;
    expect(f1.defender.destroyed).toBe(true);
    expect(f1.defender.afterHp).toBe(0);
    expect(f1.attacker.destroyed).toBe(false);
    expect(f1.attacker.afterHp).toBe(2);

    // 2. First Strike lethal prevents counter-damage: give attacker First Strike -> attacker takes 0 DMG (4->4)
    s.players[0].units[0].tempKeywordsTurn.push({ name: 'First Strike' });
    const f2 = previewUnitCombat(s, 0, 'att-g', 'def-gm')!;
    expect(f2.firstStrikePreventedCounter).toBe(true);
    expect(f2.attacker.damageTaken).toBe(0);
    expect(f2.attacker.afterHp).toBe(4);
    expect(f2.defender.destroyed).toBe(true);

    // 3. Mutual KO with Exia Repair defender (2/1) destroying unpaired Lv.4 attacker (3/4) on simultaneous battle dmg!
    s.players[0].units[0].tempKeywordsTurn = [];
    s.players[1].units[0] = mk('def-exia', 'GD05-050', 1, 0, true);
    const f3 = previewUnitCombat(s, 0, 'att-g', 'def-exia')!;
    expect(f3.defender.destroyed).toBe(true);
    expect(f3.attacker.destroyed).toBe(true);
    expect(f3.attacker.instantDestroyed).toBe(true);
  });
});
