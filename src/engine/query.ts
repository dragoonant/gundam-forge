import { CARDS, type CardDef, type KeywordSpec } from '../data/cards.ts';
import { TOKENS } from '../data/tokens.ts';
import { countActiveResources, countTotalResources } from './resources.ts';
import { canTournamentCommandResolve } from './effectsTournament.ts';
import { canGd07CommandResolve, getBansheeNornExileDiscount } from './effectsGd07.ts';
import type { ActiveAttackRule, EffectiveUnitStats, GameState, Seat, UnitInPlay } from './types.ts';

export function otherSeat(seat: Seat): Seat {
  return seat === 0 ? 1 : 0;
}

export function getCardOrTokenMeta(cardId: string): {
  name: string;
  color: CardDef['color'] | null;
  type: CardDef['type'] | 'UNIT_TOKEN';
  level: number;
  cost: number;
  ap: number;
  hp: number;
  traits: string[];
  keywords: KeywordSpec[];
  linkReqs: CardDef['linkReqs'];
} {
  const real = CARDS[cardId];
  if (real) {
    return {
      name: real.name,
      color: real.color,
      type: real.type,
      level: real.level,
      cost: real.cost,
      ap: real.ap,
      hp: real.hp,
      traits: real.traits,
      keywords: real.keywords,
      linkReqs: real.linkReqs,
    };
  }
  const tok = TOKENS[cardId];
  if (tok) {
    return {
      name: tok.name,
      color: null,
      type: 'UNIT_TOKEN',
      level: 0, // Q102: tokens have Lv 0 and Cost 0
      cost: 0,
      ap: tok.ap,
      hp: tok.hp,
      traits: tok.traits,
      keywords: tok.keywords,
      linkReqs: [],
    };
  }
  throw new Error(`Unknown card/token id: ${cardId}`);
}

export function getPilotDisplayName(cardId: string): string {
  const c = CARDS[cardId];
  if (!c) return '';
  return c.type === 'COMMAND' && c.commandPilotName ? c.commandPilotName : c.name;
}

export function matchesPilotName(pilotName: string, reqName: string): boolean {
  if (pilotName === reqName) return true;
  // Official GCG naming rules: [Lockon Stratos] matches "Lockon Stratos (Neil)",
  // [Garrod Ran] matches "Garrod Ran & Tiffa Adill", and Vidar is also treated as [Gaelio Bauduin]
  if (pilotName.startsWith(`${reqName} (`)) return true;
  if (pilotName.startsWith(`${reqName} & `)) return true;
  if (pilotName === 'Vidar' && reqName === 'Gaelio Bauduin') return true;
  if (pilotName === 'Neo Lorrnoke' && reqName === 'Mu La Flaga') return true;
  if (pilotName === 'Ple-Twelve' && reqName === 'Marida Cruz') return true;
  if (pilotName === 'Mr. Bushido' && reqName === 'Graham Aker') return true;
  if (pilotName === 'Captain Ash' && reqName === 'Asemu Asuno') return true;
  return false;
}

export function isUnitLinked(unit: UnitInPlay): boolean {
  if (!unit.pilot) return false;
  const uMeta = getCardOrTokenMeta(unit.cardId);
  if (uMeta.linkReqs.length === 0) return false;
  const pDef = CARDS[unit.pilot.cardId];
  if (!pDef) return false;
  const pName = getPilotDisplayName(unit.pilot.cardId);
  return uMeta.linkReqs.some(req => {
    if (req.kind === 'name') return matchesPilotName(pName, req.value);
    return pDef.traits.includes(req.value);
  });
}

export function unitHasTrait(unit: UnitInPlay, trait: string, state?: GameState, seat?: Seat): boolean {
  const meta = getCardOrTokenMeta(unit.cardId);
  if (meta.traits.includes(trait)) return true;
  // GD04-033 Neo Zeong: 【During Link】All your Units gain (Neo Zeon).
  if (
    trait === 'Neo Zeon' &&
    state &&
    seat !== undefined &&
    state.players[seat].units.some(u => u.cardId === 'GD04-033' && isUnitLinked(u))
  ) {
    return true;
  }
  return false;
}

export function pilotHasTrait(unit: UnitInPlay, trait: string): boolean {
  if (!unit.pilot) return false;
  const pDef = CARDS[unit.pilot.cardId];
  return pDef ? pDef.traits.includes(trait) : false;
}

export function countTrashMatching(state: GameState, seat: Seat, pred: (c: CardDef) => boolean): number {
  let n = 0;
  for (const inst of state.players[seat].trash) {
    const def = CARDS[inst.cardId];
    if (def && pred(def)) n += 1;
  }
  return n;
}

export function hasFriendlyUnitMatching(
  state: GameState,
  seat: Seat,
  pred: (u: UnitInPlay) => boolean,
  excludeUid?: string
): boolean {
  return state.players[seat].units.some(u => u.uid !== excludeUid && pred(u));
}

export function getEffectiveStats(state: GameState, seat: Seat, unit: UnitInPlay): EffectiveUnitStats {
  const meta = getCardOrTokenMeta(unit.cardId);
  const p = state.players[seat];
  const opp = state.players[otherSeat(seat)];
  const isPaired = unit.pilot !== null;
  const linked = isUnitLinked(unit);
  const pilotDef = unit.pilot ? CARDS[unit.pilot.cardId] : null;
  const isMyTurn = state.activeSeat === seat;

  // Base + Pilot stats (Q89: AP/HP bonuses always apply when paired; Q389: unitModeOverride for Master Asia Burst Unit)
  const printedBaseAp = (unit.unitModeOverride ? unit.unitModeOverride.ap : meta.ap) + (pilotDef ? pilotDef.ap : 0);
  let rawAp = printedBaseAp;
  let maxHp = (unit.unitModeOverride ? unit.unitModeOverride.hp : meta.hp) + (pilotDef ? pilotDef.hp : 0);

  // Collect keywords
  let blocker = false;
  let firstStrike = false;
  let highManeuver = false;
  let suppression = false;
  let repair = 0;
  let breach = 0;
  let support = 0;

  const addKw = (kw: KeywordSpec) => {
    switch (kw.name) {
      case 'Blocker': blocker = true; break;
      case 'First Strike': firstStrike = true; break;
      case 'High-Maneuver': highManeuver = true; break;
      case 'Suppression': suppression = true; break;
      case 'Repair': repair += kw.amount ?? 1; break;
      case 'Breach': breach += kw.amount ?? 1; break;
      case 'Support': support += kw.amount ?? 1; break;
    }
  };

  for (const kw of meta.keywords) addKw(kw);
  for (const kw of unit.tempKeywordsTurn) addKw(kw);
  for (const kw of unit.tempKeywordsBattle) addKw(kw);

  // GD04-033 Neo Zeong: 【During Link】All your Units gain (Neo Zeon).
  const hasLinkedNeoZeong = p.units.some(u => u.cardId === 'GD04-033' && isUnitLinked(u));
  const effTraits =
    hasLinkedNeoZeong && !meta.traits.includes('Neo Zeon') ? [...meta.traits, 'Neo Zeon'] : meta.traits;

  // --- Static / Continuous Board Auras & Card Passives ---

  // GD01-001 Gundam: All your (White Base Team) Units gain <Repair 1>.
  if (effTraits.includes('White Base Team')) {
    const countGd01Gundam = p.units.filter(u => u.cardId === 'GD01-001').length;
    if (countGd01Gundam > 0) repair += countGd01Gundam;
  }

  // ST01-001 Gundam: 【During Pair】During your turn, all your Units get AP+1.
  if (isMyTurn) {
    const pairedSt01 = p.units.filter(u => u.cardId === 'ST01-001' && u.pilot !== null).length;
    rawAp += pairedSt01;
  }

  // GD02-124 Diva: During your turn, while you are Lv.7 or higher, all friendly green (Earth Federation) Units get AP+1.
  if (
    isMyTurn &&
    p.base?.cardId === 'GD02-124' &&
    countTotalResources(state, seat) >= 7 &&
    meta.color === 'Green' &&
    effTraits.includes('Earth Federation')
  ) {
    rawAp += 1;
  }

  // GD02-053 Gundam X: 【During Link】During your turn, while >=7 cards in trash, all other (Vulture) Units get AP+2.
  if (isMyTurn && effTraits.includes('Vulture') && p.trash.length >= 7) {
    const countGx = p.units.filter(u => u.uid !== unit.uid && u.cardId === 'GD02-053' && isUnitLinked(u)).length;
    rawAp += countGx * 2;
  }

  // GD03-033 Providence Gundam: 【During Pair･(ZAFT) Pilot】During your turn, all your (ZAFT) Units get AP+2.
  if (isMyTurn && effTraits.includes('ZAFT')) {
    const countProv = p.units.filter(u => u.cardId === 'GD03-033' && pilotHasTrait(u, 'ZAFT')).length;
    rawAp += countProv * 2;
  }

  // GD04-002 Penelope (Flight Form): During your turn, all your (Earth Federation) Units get AP+1.
  if (isMyTurn && effTraits.includes('Earth Federation')) {
    const countPen = p.units.filter(u => u.cardId === 'GD04-002').length;
    rawAp += countPen;
  }

  // GD06-043 Julieta's Reginlaze: 【During Link】During your turn, all other (Gjallarhorn) Units get AP+1.
  if (isMyTurn && effTraits.includes('Gjallarhorn')) {
    const countJul = p.units.filter(u => u.uid !== unit.uid && u.cardId === 'GD06-043' && isUnitLinked(u)).length;
    rawAp += countJul;
  }

  // GD06-085 Gym Ghingnham: 【During Link】All your (Ghingnham Fleet) Units get AP+1 during your opponent's turn.
  if (!isMyTurn && effTraits.includes('Ghingnham Fleet')) {
    const countGym = p.units.filter(u => u.pilot?.cardId === 'GD06-085' && isUnitLinked(u)).length;
    rawAp += countGym;
  }

  // Unit-specific static abilities
  switch (unit.cardId) {
    case 'ST03-001': // Sinanju: 【During Pair】This Unit gains <High-Maneuver>.
      if (isPaired) highManeuver = true;
      break;
    case 'ST05-001': // Gundam Barbatos 4th Form: While this is damaged, it gains <Suppression>.
      if (unit.damage > 0) suppression = true;
      break;
    case 'ST05-002': // Gundam Barbatos 2nd Form: While this Unit is damaged, it gets AP+2.
      if (unit.damage > 0) rawAp += 2;
      break;
    case 'GD05-051': // Gundam Barbatos Lupus Rex: Increase this Unit's AP by an amount equal to the amount of damage it has received.
      rawAp += unit.damage;
      break;
    case 'GD05-067': // Wing Gundam Zero (EW): While a rested enemy Unit is in play, this Unit gains <Suppression>.
      if (opp.units.some(u => u.rested)) suppression = true;
      break;
    case 'GD06-001': // Gundam GP01Fb: 【During Pair】This Unit gains <High-Maneuver>.
      if (isPaired) highManeuver = true;
      break;
    case 'GD06-057': // Karius' Rick Dom II: While you have another (Delaz Fleet) Unit in play, this Unit gains <Blocker>.
      if (hasFriendlyUnitMatching(state, seat, u => unitHasTrait(u, 'Delaz Fleet'), unit.uid)) blocker = true;
      break;
    case 'GD06-064': // Altron Gundam (EW): While an enemy Unit that is Lv.5 or higher is in play, this Unit gets AP+3.
      if (opp.units.some(u => getCardOrTokenMeta(u.cardId).level >= 5)) rawAp += 3;
      break;
    case 'GD05-020': // Nu Gundam Lv5: 【During Pair】This Unit gains <Breach 3>.
      if (isPaired) breach += 3;
      break;
    case 'GD05-061': // Geara Doga: While you have another (Neo Zeon) Unit in play, this Unit gains <Blocker>.
      if (hasFriendlyUnitMatching(state, seat, u => unitHasTrait(u, 'Neo Zeon'), unit.uid)) blocker = true;
      break;
    case 'ST07-004': // Gundam Virtue Lv3: While you have a (CB) Pilot in play, this Unit gains <Blocker>.
      if (p.units.some(u => pilotHasTrait(u, 'CB'))) blocker = true;
      break;
    case 'ST07-005': // Gundam Dynames Lv4: 【During Link】This Unit gets AP+2.
      if (linked) rawAp += 2;
      break;
    case 'ST07-007': // Gundam Kyrios Lv3: During your turn, while you have a (CB) Pilot in play, this Unit gets AP+2.
      if (isMyTurn && p.units.some(u => pilotHasTrait(u, 'CB'))) rawAp += 2;
      break;
    case 'GD02-020': // Elmeth: 【During Link】This Unit gets AP+2.
      if (linked) rawAp += 2;
      break;
    case 'GD02-023': // Gundam AGE-1 Spallow: 【During Link】While Lv.7+, gains <First Strike>.
      if (linked && countTotalResources(state, seat) >= 7) firstStrike = true;
      break;
    case 'GD02-082': // Gaelio's Schwalbe Graze: While another (Gjallarhorn) Unit in play, gains <Blocker>.
      if (hasFriendlyUnitMatching(state, seat, u => unitHasTrait(u, 'Gjallarhorn'), unit.uid)) blocker = true;
      break;
    case 'ST08-008': // Gustav Karl Type-00: While >=3 enemy Units in play, gains <Blocker>.
      if (opp.units.length >= 3) blocker = true;
      break;
    case 'GD06-014': // While >=3 enemy Units in play, gains <Blocker>.
      if (opp.units.length >= 3) blocker = true;
      break;
    case 'GD03-008': // During Pair: gains <Repair 2>.
      if (isPaired) repair += 2;
      break;
    case 'ST11-003': // While another (Marine) Unit is in play, gains <Blocker>.
      if (hasFriendlyUnitMatching(state, seat, u => unitHasTrait(u, 'Marine'), unit.uid)) blocker = true;
      break;
    case 'GD04-034': // Gundam Kyrios: 【During Link】AP+2 for each rested (CB) Unit you control.
      if (linked) {
        const restedCb = p.units.filter(u => u.rested && unitHasTrait(u, 'CB', state, seat)).length;
        rawAp += restedCb * 2;
      }
      break;
    case 'GD07-006': // Ξ Gundam (Blue): While you have a (Mafty) Link Unit in play, gets AP+2.
      if (p.units.some(u => unitHasTrait(u, 'Mafty', state, seat) && isUnitLinked(u))) rawAp += 2;
      break;
    case 'GD07-022': // Gundam AGE-3 Fortress: 【During Pair･(Asuno Family) Pilot】gains <Repair 2>.
      if (pilotHasTrait(unit, 'Asuno Family')) repair += 2;
      break;
    case 'GD07-058': // Gerbera Tetra: While opponent has an EX Resource, gains <First Strike>.
      if (opp.resources.some(r => r.isEx)) firstStrike = true;
      break;
    case 'GD07-079': // Jesta Cannon: While 4+ Command cards in trash, gains <Blocker>.
      if (countTrashMatching(state, seat, c => c.type === 'COMMAND') >= 4) blocker = true;
      break;
    case 'GD07-080': // Dragon Gundam (White): While you have a (Shuffle Alliance) Pilot in play, gains <Blocker>.
      if (p.units.some(u => pilotHasTrait(u, 'Shuffle Alliance'))) blocker = true;
      break;
    case 'GD07-083': // Jesta: While 4+ Command cards in trash, gets AP+2.
      if (countTrashMatching(state, seat, c => c.type === 'COMMAND') >= 4) rawAp += 2;
      break;
    case 'GD07-087': // Hurricane Gundam: While an (MF) Unit card is in trash, gains <Blocker>.
      if (countTrashMatching(state, seat, c => c.type === 'UNIT' && c.traits.includes('MF')) >= 1) blocker = true;
      break;
    default:
      break;
  }

  // Pilot static abilities (Q88: resolved as belonging to the Unit)
  if (pilotDef) {
    switch (pilotDef.id) {
      case 'ST02-010': // Heero Yuy: 【During Link】This Unit gets AP+1 and HP+1.
        if (linked) {
          rawAp += 1;
          maxHp += 1;
        }
        break;
      case 'GD05-082': // Andrew Waldfeld: During Link, gains <Repair 2>.
        if (linked) repair += 2;
        break;
      case 'GD01-089': // Riddhe Marcenas (Blue): While this Unit has <Repair>, it gets AP+1.
        if (repair > 0) rawAp += 1;
        break;
      case 'GD01-096': // Cagalli Yula Athha: While this Unit is white, it gains <Blocker>.
        if (meta.color === 'White') blocker = true;
        break;
      case 'GD03-088': // Asemu Asuno: 【During Link】If (AGE System) Unit, AP+1 and <Breach 1>.
        if (linked && effTraits.includes('AGE System')) {
          rawAp += 1;
          breach += 1;
        }
        break;
      case 'GD05-087': // Lauda Neill: While (Academy) Unit, gains <High-Maneuver>.
        if (effTraits.includes('Academy')) highManeuver = true;
        break;
      case 'ST08-011': // Lane Aim: When you draw with an effect, if blue Unit, gains <High-Maneuver> this turn.
        if (p.drewWithEffectThisTurn && meta.color === 'Blue') highManeuver = true;
        break;
      case 'GD07-099': // Allenby Beardsley: While this Unit is (MF), gains <Breach 1>.
        if (effTraits.includes('MF')) breach += 1;
        break;
      default:
        break;
    }
  }

  // Temporary AP buffs/debuffs (GD01-090 Duo Maxwell: During Link, AP can't be reduced by enemy effects — friendly buffs stay intact!)
  const immuneToApDrop = linked && pilotDef?.id === 'GD01-090';
  const enemyDropTurn = immuneToApDrop ? 0 : (unit.tempApEnemyDebuffTurn ?? 0);
  const enemyDropBattle = immuneToApDrop ? 0 : (unit.tempApEnemyDebuffBattle ?? 0);
  const effectApGain = (rawAp - printedBaseAp) + unit.tempApTurn + unit.tempApBattle;
  const ap = Math.max(0, rawAp + unit.tempApTurn + unit.tempApBattle - enemyDropTurn - enemyDropBattle); // Q94-Q95
  const currentHp = Math.max(0, maxHp - unit.damage);

  // GD07-105 Nigel Garrett: While this Unit's AP is increased by an effect, it gains <Blocker>.
  if (pilotDef?.id === 'GD07-105' && effectApGain > 0) {
    blocker = true;
  }

  // Post-AP threshold static keywords (GD01-054 Duel Gundam: while AP>=5, gains <Breach 3>)
  if (unit.cardId === 'GD01-054' && ap >= 5) {
    breach += 3;
  }

  // Attack-restriction & active-target rules
  const cantAttackPlayer =
    unit.cantAttackPlayerThisTurn ||
    unit.cardId === 'ST01-009' || // Zowort
    unit.cardId === 'GD05-075' || // Royal Gundam
    unit.cardId === 'GD04-016' ||
    unit.cardId === 'T-PARTS'; // League Militaire Parts token

  let canAttackActiveRule: ActiveAttackRule | null = unit.canAttackActiveThisTurn;
  if (unit.cardId === 'ST02-001') {
    // Wing Gundam: may choose an active enemy Unit that is Lv.4 or lower
    canAttackActiveRule = mergeActiveRule(canAttackActiveRule, { maxTargetLv: 4 });
  }

  const deployedThisTurn = unit.deployedTurn === state.turn;
  const restedDeployRush =
    (unit.cardId === 'GD06-058' || unit.cardId === 'GD05-030') &&
    deployedThisTurn &&
    opp.units.some(u => u.rested);
  const canAttackNow =
    isMyTurn &&
    state.phase === 'main' &&
    !unit.rested &&
    !unit.cantAttackThisTurn &&
    unit.cardId !== 'T-FUNNEL' &&
    (!deployedThisTurn || linked || unit.canAttackOnDeployTurn || restedDeployRush);

  return {
    name: meta.name,
    cardId: unit.cardId,
    color: meta.color,
    type: meta.type,
    level: meta.level,
    ap,
    maxHp,
    currentHp,
    damage: unit.damage,
    isPaired,
    isLinked: linked,
    traits: effTraits,
    keywords: {
      blocker,
      firstStrike,
      highManeuver,
      suppression,
      repair,
      breach,
      support,
    },
    canAttackNow,
    cantAttackPlayer,
    canAttackActiveRule,
  };
}

export function mergeActiveRule(a: ActiveAttackRule | null, b: ActiveAttackRule): ActiveAttackRule {
  if (!a) return b;
  if (a.anyActive || b.anyActive) return { anyActive: true };
  return {
    maxTargetLv: Math.max(a.maxTargetLv ?? -1, b.maxTargetLv ?? -1) >= 0
      ? Math.max(a.maxTargetLv ?? -1, b.maxTargetLv ?? -1)
      : undefined,
    maxTargetAp: Math.max(a.maxTargetAp ?? -1, b.maxTargetAp ?? -1) >= 0
      ? Math.max(a.maxTargetAp ?? -1, b.maxTargetAp ?? -1)
      : undefined,
    damagedOnly: a.damagedOnly || b.damagedOnly || undefined,
    apAtMostOwn: a.apAtMostOwn || b.apAtMostOwn || undefined,
    lvAtMostOwn: a.lvAtMostOwn || b.lvAtMostOwn || undefined,
  };
}

export function getEffectivePlayCost(
  state: GameState,
  seat: Seat,
  cardId: string,
  fromZone: 'hand' | 'trash' = 'hand'
): { level: number; cost: number } {
  const def = CARDS[cardId];
  if (!def) return { level: 0, cost: 0 };
  let level = def.level;
  let cost = def.cost;

  // GD06-050 Legend Gundam: While you have a (ZAFT) Link Unit in play, this card in your trash gets Lv.-3 and cost -3.
  if (cardId === 'GD06-050' && fromZone === 'trash') {
    const hasZaftLink = state.players[seat].units.some(u => unitHasTrait(u, 'ZAFT') && isUnitLinked(u));
    if (hasZaftLink) {
      level = Math.max(0, level - 3);
      cost = Math.max(0, cost - 3);
    }
  }

  // ST08-001 Xi Gundam: While you have no Units Lv.6+ in play, Lv.-1 and cost -1 for each enemy Unit in play.
  if (cardId === 'ST08-001' && fromZone === 'hand') {
    const hasLv6 = state.players[seat].units.some(u => getCardOrTokenMeta(u.cardId).level >= 6);
    if (!hasLv6) {
      const oppCount = state.players[otherSeat(seat)].units.length;
      level = Math.max(0, level - oppCount);
      cost = Math.max(0, cost - oppCount);
    }
  }

  if (fromZone === 'hand') {
    const own = state.players[seat];
    if (cardId === 'GD01-016' && own.units.filter(u => unitHasTrait(u, 'Earth Federation', state, seat)).length >= 2) {
      cost = Math.max(0, cost - 1);
    }
    if (cardId === 'GD05-041' && own.madeEnemyDiscardThisTurn) cost = Math.max(0, cost - 2);
    if (cardId === 'GD05-004' && !own.units.some(u => getCardOrTokenMeta(u.cardId).level >= 6)) {
      const orb = own.units.filter(u => unitHasTrait(u, 'Orb', state, seat)).length;
      level = Math.max(0, level - orb);
      cost = Math.max(0, cost - orb);
    }
    // GD07-073 Unicorn Gundam 02 Banshee Norn (Awakened): May exile 1..5 Commands from trash for Lv.-1 & cost -1 each.
    if (cardId === 'GD07-073') {
      const disc = getBansheeNornExileDiscount(state, seat);
      level = Math.max(0, level - disc);
      cost = Math.max(0, cost - disc);
    }
  }

  return { level, cost };
}

function getForcedAttackTargetUids(state: GameState, oppSeat: Seat): Set<string> {
  const opp = state.players[oppSeat];
  const forced = new Set<string>();
  const hasTurnX = opp.units.some(u => u.cardId === 'GD06-019');
  for (const eu of opp.units) {
    if (!eu.rested) continue;
    // GD03-019 Gundam AGE-2 Normal: 【During Pair】Enemy Units choose this rested Unit if possible.
    if (eu.cardId === 'GD03-019' && eu.pilot !== null) {
      forced.add(eu.uid);
    }
    // GD07-028 Gundam AGE-1 Full Glansa: Enemy Units choose this rested Unit as their attack target if possible.
    if (eu.cardId === 'GD07-028') {
      forced.add(eu.uid);
    }
    // GD06-019 Turn X: Enemy Units choose one of your rested Unit tokens if possible.
    if (hasTurnX && eu.isToken) {
      forced.add(eu.uid);
    }
  }
  return forced;
}

export function canAttackTarget(
  state: GameState,
  seat: Seat,
  unit: UnitInPlay,
  target: { kind: 'player' } | { kind: 'unit'; unitUid: string }
): { ok: boolean; reason?: string } {
  const stats = getEffectiveStats(state, seat, unit);
  if (state.phase !== 'main' || state.activeSeat !== seat) {
    return { ok: false, reason: 'Attacks can only be declared during your Main Phase.' };
  }
  if (unit.rested) return { ok: false, reason: 'This Unit is already rested.' };
  if (unit.cardId === 'T-FUNNEL') return { ok: false, reason: 'This token cannot attack.' };
  if (unit.cantAttackThisTurn) return { ok: false, reason: 'This Unit cannot attack this turn.' };

  const deployedThisTurn = unit.deployedTurn === state.turn;
  const restedDeployRush =
    (unit.cardId === 'GD06-058' || unit.cardId === 'GD05-030') &&
    deployedThisTurn &&
    !stats.isLinked &&
    !unit.canAttackOnDeployTurn;

  if (deployedThisTurn && !stats.isLinked && !unit.canAttackOnDeployTurn && !restedDeployRush) {
    return { ok: false, reason: 'Units cannot attack on the turn they are deployed unless they are a Link Unit.' };
  }

  const oppSeat = otherSeat(seat);
  const forcedTargets = getForcedAttackTargetUids(state, oppSeat);
  if (forcedTargets.size > 0) {
    if (target.kind !== 'unit' || !forcedTargets.has(target.unitUid)) {
      return { ok: false, reason: 'An enemy taunt effect requires attacking their rested Unit/Token first.' };
    }
  }

  if (target.kind === 'player') {
    if (stats.cantAttackPlayer) return { ok: false, reason: 'This Unit cannot attack the enemy player.' };
    if (restedDeployRush) {
      return { ok: false, reason: 'This Unit may only attack a rested enemy Unit on the turn it is deployed.' };
    }
    return { ok: true };
  }

  const opp = state.players[oppSeat];
  const enemy = opp.units.find(u => u.uid === target.unitUid);
  if (!enemy) return { ok: false, reason: 'Target enemy Unit is no longer in play.' };
  // ST11-001: During Pair, with 2 or more other (Marine) Units, it can't be chosen as an attack target.
  if (
    enemy.cardId === 'ST11-001' &&
    enemy.pilot !== null &&
    opp.units.filter(x => x.uid !== enemy.uid && unitHasTrait(x, 'Marine', state, oppSeat)).length >= 2
  ) {
    return { ok: false, reason: 'Its (Marine) allies stop that Unit from being attacked.' };
  }
  if (enemy.rested) return { ok: true };

  // Q524: Blast Impulse / Michaelis deploy-turn attack may ONLY target a rested enemy Unit
  if (restedDeployRush) {
    return { ok: false, reason: 'This Unit may only attack a rested enemy Unit on the turn it is deployed.' };
  }

  // Active enemy Unit — only allowed if attacker has an active-target rule matching this enemy
  const rule = stats.canAttackActiveRule;
  if (!rule) return { ok: false, reason: 'You can only attack rested enemy Units.' };
  const eStats = getEffectiveStats(state, oppSeat, enemy);
  if (rule.anyActive) return { ok: true };
  if (rule.apAtMostOwn && eStats.ap <= stats.ap) return { ok: true };
  if (rule.lvAtMostOwn && eStats.level <= stats.level) return { ok: true };
  if (rule.damagedOnly && enemy.damage > 0) return { ok: true };
  if (rule.maxTargetLv !== undefined && eStats.level <= rule.maxTargetLv) return { ok: true };
  if (rule.maxTargetAp !== undefined && eStats.ap <= rule.maxTargetAp) return { ok: true };
  return { ok: false, reason: 'This Unit cannot target that active enemy Unit.' };
}

export function whyNotAttack(state: GameState, seat: Seat, unitUid: string): string | null {
  if (state.winner !== null) return 'Match is over.';
  if (state.pending) return 'Resolve the active prompt first.';
  if (state.phase !== 'main' || state.activeSeat !== seat) return 'Wait for your Main Phase.';
  const u = state.players[seat].units.find(x => x.uid === unitUid);
  if (!u) return 'Unit not found.';
  const resPlayer = canAttackTarget(state, seat, u, { kind: 'player' });
  if (resPlayer.ok) return null;
  const opp = state.players[otherSeat(seat)];
  for (const eu of opp.units) {
    if (canAttackTarget(state, seat, u, { kind: 'unit', unitUid: eu.uid }).ok) return null;
  }
  return resPlayer.reason ?? 'No legal attack targets.';
}

export function canCommandTargetExist(state: GameState, seat: Seat, cardId: string): boolean {
  // Q100: Cannot play a card if it requires a target and no legal target exists.
  const p = state.players[seat];
  const opp = state.players[otherSeat(seat)];
  const tournament = canTournamentCommandResolve(state, seat, cardId);
  if (tournament !== null) return tournament;
  const gd07 = canGd07CommandResolve(state, seat, cardId);
  if (gd07 !== null) return gd07;
  switch (cardId) {
    case 'GD01-099':
      return opp.units.some(u => getEffectiveStats(state, otherSeat(seat), u).currentHp <= 3);
    case 'GD01-100':
      return true;
    case 'GD05-110':
      return opp.units.length > 0;
    case 'ST01-012':
      return opp.units.some(u => u.rested);
    case 'ST01-014':
      return opp.units.length > 0;
    case 'ST02-012':
      return p.units.length > 0;
    case 'ST03-012':
      return p.units.length > 0;
    case 'ST03-013':
      return opp.units.length > 0;
    case 'ST04-013':
      return opp.units.some(u => getEffectiveStats(state, otherSeat(seat), u).currentHp <= 3);
    case 'ST05-013':
      return p.units.length > 0;
    case 'ST05-014':
      return opp.units.some(u => getEffectiveStats(state, otherSeat(seat), u).level <= 3);
    case 'ST07-014':
      return p.deck.length > 0;
    case 'ST09-009':
      return opp.units.some(u => !u.rested && getEffectiveStats(state, otherSeat(seat), u).ap <= 4);
    case 'GD01-107': // First Contact
      return true;
    case 'GD01-113': // The Desert Tiger (friendly ZAFT Unit AP+3)
      return p.units.some(u => unitHasTrait(u, 'ZAFT', state, seat));
    case 'GD01-117': // The Witch and the Bride (bounce enemy Unit HP<=5)
      return opp.units.some(u => getEffectiveStats(state, otherSeat(seat), u).currentHp <= 5);
    case 'GD02-103': // AGE Device
      return p.units.some(u => unitHasTrait(u, 'AGE System', state, seat));
    case 'GD06-109': // God of War Ghingnham (deploy Arms/Legs token)
      return p.units.length < 6;
    case 'GD06-110': // Familial Love (friendly Unit AP+2 this battle)
      return p.units.length > 0;
    case 'ST02-014': // Siege Ploy (rest enemy Unit HP<=5)
      return opp.units.some(u => getEffectiveStats(state, otherSeat(seat), u).currentHp <= 5);
    case 'ST08-013': // Lady Luck (deal 1 or 2 dmg to enemy Unit)
      return opp.units.length > 0;
    default:
      return true;
  }
}

export function whyNotPlay(state: GameState, seat: Seat, cardUid: string): string | null {
  if (state.winner !== null) return 'Match is over.';
  if (state.pending) return 'Resolve the active prompt first.';
  const p = state.players[seat];
  const inst = p.hand.find(c => c.uid === cardUid);
  if (!inst) return 'Card is not in your hand.';
  const def = CARDS[inst.cardId];
  if (!def) return 'Unknown card.';

  const totalRes = countTotalResources(state, seat);
  const activeRes = countActiveResources(state, seat);
  const { level, cost } = getEffectivePlayCost(state, seat, def.id, 'hand');

  // Action step check
  if (state.phase === 'battle_action' || state.phase === 'end_action') {
    const prioritySeat = state.phase === 'battle_action' ? state.battle?.actionPrioritySeat : state.endActionPrioritySeat;
    if (prioritySeat !== seat) return 'Waiting for opponent in Action Step.';
    if (def.type !== 'COMMAND' || !def.timings.includes('Action')) {
      return 'Only Command cards with 【Action】 timing can be played during an Action Step.';
    }
    if (totalRes < level) return `Requires Lv.${level} (you have ${totalRes} Resources).`;
    if (activeRes < cost) return `Requires ${cost} active Resources (you have ${activeRes}).`;
    if (!canCommandTargetExist(state, seat, def.id)) return 'No legal target available for this Command.';
    return null;
  }

  if (state.phase !== 'main' || state.activeSeat !== seat) {
    return 'Wait for your Main Phase.';
  }

  // Special alt cost for GD01-002 Unicorn Gundam (Destroy Mode) & GD03-085 Christina Mackenzie
  const hasUnicornAlt =
    def.id === 'GD01-002' &&
    p.units.some(u => isUnitLinked(u) && getCardOrTokenMeta(u.cardId).name.includes('Unicorn Mode') && getCardOrTokenMeta(u.cardId).level === 5);
  const hasChristinaFree =
    def.id === 'GD03-085' &&
    totalRes >= level &&
    p.units.some(u => u.pilot === null && !u.cantPairPilot && getCardOrTokenMeta(u.cardId).name.includes('Gundam NT-1'));

  if (!hasUnicornAlt && !hasChristinaFree) {
    if (totalRes < level) return `Requires Lv.${level} (you have ${totalRes} Resources).`;
    if (activeRes < cost) return `Requires ${cost} active Resources (you have ${activeRes}).`;
  }

  if (def.type === 'PILOT') {
    const hasOpenUnit = p.units.some(u => u.pilot === null && !u.cantPairPilot);
    if (!hasOpenUnit) return 'No unpaired friendly Unit available to pair this Pilot with.';
    return null;
  }

  if (def.type === 'COMMAND') {
    const canMain = def.timings.includes('Main') && canCommandTargetExist(state, seat, def.id);
    const canPilot = def.commandPilotName !== null && p.units.some(u => u.pilot === null && !u.cantPairPilot);
    if (!canMain && !canPilot) {
      if (def.timings.includes('Main') && !canCommandTargetExist(state, seat, def.id)) {
        return 'No legal target available for this Command.';
      }
      return def.commandPilotName
        ? 'No unpaired Unit to pair as Pilot and no 【Main】 effect.'
        : 'This Command can only be played during an Action Step.';
    }
    return null;
  }

  return null;
}
