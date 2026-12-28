// Tutorial Dojo (Rule 38): short, rigged set-ups that run on the real rules engine.
// Lesson 1 is the visual card-and-board tour (`CardAnatomyLesson.tsx`); lessons 2-8 live here.
import { CARDS } from '../data/cards.ts';
import { expandDeck, getDeck } from '../data/decks.ts';
import {
  apply,
  createMatch,
  legalActions,
  type Action,
  type CardInstance,
  type GameState,
  type LogEventType,
  type MatchConfig,
  type Seat,
  type UnitInPlay,
} from '../engine/index.ts';

export interface LessonStep {
  /** What to do, in plain English. */
  text: string;
  /** CSS selectors of the board areas that pulse during this step. */
  beacons: string[];
  /** Which of the player's legal actions belong to this step. Anything else is politely refused. */
  allow: (action: Action, state: GameState) => boolean;
  /** Shown when the player tries something else. */
  nudge: string;
  done: (state: GameState) => boolean;
}

export interface Lesson {
  id: string;
  num: number;
  title: string;
  teaches: string;
  /** Shown when the lesson is finished. */
  recap: string;
  config: MatchConfig;
  build: () => GameState;
  steps: LessonStep[];
  /** Scripted opponent. Return null to simply pass or end the turn. */
  enemy: (state: GameState, legal: Action[]) => Action | null;
}

// ---------------------------------------------------------------------------
// Scenario builder: rearranges two real 50-card decks, so no card is ever added or lost.
// ---------------------------------------------------------------------------

interface UnitSetup {
  card: string;
  rested?: boolean;
  damage?: number;
}

interface SideSetup {
  hand?: string[];
  units?: UnitSetup[];
  /** Listed from the first Shield to break. The rest are filled with cards that have no Burst. */
  topShields?: string[];
  shieldCount?: number;
  /** null = the starting EX Base is already gone. */
  baseDamage?: number | null;
  resources: number;
}

interface ScenarioSetup {
  seed: number;
  turn: number;
  me: SideSetup;
  foe: SideSetup;
}

const MY_DECK = 'white-base-aerial';
const FOE_DECK = 'zeon-crimson-rush';

function wanted(side: SideSetup): string[] {
  return [...(side.hand ?? []), ...(side.units ?? []).map(u => u.card), ...(side.topShields ?? [])];
}

/** Swap the cards a scenario needs into a starter deck, keeping it at exactly 50. */
function lessonDeck(deckId: string, needs: string[]): string[] {
  const deck = expandDeck(getDeck(deckId).entries);
  const spare = [...deck];
  const missing: string[] = [];
  for (const id of needs) {
    const at = spare.indexOf(id);
    if (at >= 0) spare.splice(at, 1);
    else missing.push(id);
  }
  for (const id of missing) {
    const out = spare.pop()!;
    deck[deck.lastIndexOf(out)] = id;
  }
  return deck;
}

function makeConfig(setup: ScenarioSetup): MatchConfig {
  return {
    seed: setup.seed,
    decks: [lessonDeck(MY_DECK, wanted(setup.me)), lessonDeck(FOE_DECK, wanted(setup.foe))],
    deckIds: [MY_DECK, FOE_DECK],
    deckNames: ['Cadet Training Deck', 'Dojo Sparring Deck'],
    firstSeat: 0,
    autoPassActionSteps: true,
  };
}

function buildScenario(config: MatchConfig, setup: ScenarioSetup): GameState {
  let state = createMatch(config);
  state = apply(state, { type: 'MULLIGAN', keep: true });
  state = apply(state, { type: 'MULLIGAN', keep: true });

  for (const seat of [0, 1] as Seat[]) {
    const side = seat === 0 ? setup.me : setup.foe;
    const p = state.players[seat];
    const pool: CardInstance[] = [...p.hand, ...p.shields, ...p.deck].sort((a, b) => a.cardId.localeCompare(b.cardId));
    const take = (id: string): CardInstance => {
      const at = pool.findIndex(c => c.cardId === id);
      if (at < 0) throw new Error(`Tutorial scenario needs ${id}, which is not in deck ${p.deckId}`);
      return pool.splice(at, 1)[0];
    };
    // Plain Units without a Burst, varied so the player keeps seeing different machines
    const used = new Map<string, number>();
    const takeQuiet = (): CardInstance => {
      const quiet = pool.filter(c => CARDS[c.cardId].type === 'UNIT' && !CARDS[c.cardId].timings.includes('Burst'));
      const next = quiet.reduce((a, b) => ((used.get(b.cardId) ?? 0) < (used.get(a.cardId) ?? 0) ? b : a));
      used.set(next.cardId, (used.get(next.cardId) ?? 0) + 1);
      return pool.splice(pool.indexOf(next), 1)[0];
    };

    p.hand = (side.hand ?? []).map(take);
    p.units = (side.units ?? []).map((u, slotIndex) => makeUnit(take(u.card), slotIndex, u));
    p.shields = (side.topShields ?? []).map(take);
    while (p.shields.length < (side.shieldCount ?? 6)) p.shields.push(takeQuiet());

    // The opponent holds a few Units, ready for "Keep Playing"
    if (seat === 1) for (let i = 0; i < 4; i++) p.hand.push(takeQuiet());

    // The next few draws are plain Units, so a surprise Command never interrupts the script
    const nextDraws = Array.from({ length: 6 }, takeQuiet);
    // Shuffle the leftovers back in their real deck order (random, but the same every time)
    const order = new Map([...p.deck, ...p.shields, ...p.hand].map((c, i) => [c.uid, i]));
    pool.sort((a, b) => (order.get(a.uid) ?? 99) - (order.get(b.uid) ?? 99));
    p.deck = [...nextDraws, ...pool];
    // Shields already broken before the lesson started sit in the trash
    p.trash = p.deck.splice(p.deck.length - (6 - p.shields.length), 6 - p.shields.length);

    if (side.baseDamage === null) p.base = null;
    else if (p.base) p.base.damage = side.baseDamage ?? 0;

    p.resources = Array.from({ length: side.resources }, (_, i) => ({ uid: `lesson-r${seat}-${i}`, isEx: false, rested: false }));
    p.resourceDeckCount = 10 - side.resources;
  }

  state.turn = setup.turn;
  state.activeSeat = 0;
  state.phase = 'main';
  state.log = [];
  state.actionHistory = [];
  return state;
}

function makeUnit(card: CardInstance, slotIndex: number, u: UnitSetup): UnitInPlay {
  return {
    ...card,
    isToken: false,
    rested: u.rested ?? false,
    damage: u.damage ?? 0,
    deployedTurn: 1,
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

// ---------------------------------------------------------------------------
// Small helpers for reading actions and the battle log
// ---------------------------------------------------------------------------

const cardOf = (s: GameState, uid: string): string | undefined => {
  for (const p of s.players)
    for (const c of [...p.hand, ...p.units]) if (c.uid === uid) return c.cardId;
  return undefined;
};

const plays = (id: string) => (a: Action, s: GameState) => 'cardUid' in a && cardOf(s, a.cardUid) === id;

const attacksPlayer = (id: string) => (a: Action, s: GameState) =>
  a.type === 'DECLARE_ATTACK' && a.target.kind === 'player' && cardOf(s, a.attackerUid) === id;

const attacksUnit = (id: string, target: string) => (a: Action, s: GameState) =>
  a.type === 'DECLARE_ATTACK' && a.target.kind === 'unit' && cardOf(s, a.attackerUid) === id && cardOf(s, a.target.unitUid) === target;

/** Answer a choice that points at one particular card. */
const picks = (id: string) => (a: Action, s: GameState) =>
  a.type === 'ANSWER_CHOICE' &&
  a.choiceIds.length > 0 &&
  a.choiceIds.every(c => {
    const o = s.pending?.options.find(x => x.id === c);
    return o !== undefined && (o.cardId === id || (o.unitUid !== undefined && cardOf(s, o.unitUid) === id));
  });

const either =
  (...tests: LessonStep['allow'][]): LessonStep['allow'] =>
  (a, s) =>
    tests.some(t => t(a, s));

const endsTurn: LessonStep['allow'] = a => a.type === 'END_MAIN_PHASE' || a.type === 'PASS_ACTION_STEP';
const nothing: LessonStep['allow'] = () => false;

const count = (s: GameState, type: LogEventType, seat?: Seat) =>
  s.log.filter(e => e.type === type && (seat === undefined || e.seat === seat)).length;

const inPlay = (s: GameState, seat: Seat, id: string) => s.players[seat].units.some(u => u.cardId === id);

const enemyAttacksPlayer = (id: string, legal: Action[], s: GameState) => legal.find(a => attacksPlayer(id)(a, s)) ?? null;

const HAND = '[data-geo="hand"]';
const LEVER = '[data-geo="lever"]';
const RESOURCES = '[data-geo="resources"]';
const FOE_SHIELDS = '[data-geo="opp-shields"]';
const MY_SHIELDS = '[data-geo="my-shields"]';
const CHOICE = '[data-testid="choice-modal"]';
const PROCEED = '[data-testid="combat-forecast-proceed"]';
const inHand = (id: string) => `${HAND} [data-card-id="${id}"]`;
const mine = (id: string) => `[data-geo="my-units"] [data-card-id="${id}"]`;
const foes = (id: string) => `[data-geo="opp-units"] [data-card-id="${id}"]`;

// Cards used by the lessons
const GUNDAM = 'ST01-001';
const GM = 'ST01-005';
const AMURO = 'ST01-010';
const GEARA = 'ST03-003';
const LFRITH = 'GD01-086';
const ZEYDRA = 'GD03-054';
const RESOLVE = 'GD01-100';
const CLOSE_COMBAT = 'ST03-013';
const RICK_DOM = 'GD01-030';
const BUCUE = 'GD01-055';
const DESTINY = 'GD05-055';
const GUNDAM_X = 'GD02-053';
const VIRTUE = 'ST07-003';
const SIEGE_PLOY = 'ST02-014';

type LessonSpec = Omit<Lesson, 'config' | 'build' | 'enemy'> & { setup: ScenarioSetup; enemy?: Lesson['enemy'] };

function lesson({ setup, enemy, ...rest }: LessonSpec): Lesson {
  const config = makeConfig(setup);
  return { ...rest, config, build: () => buildScenario(config, setup), enemy: enemy ?? (() => null) };
}

export const LESSONS: Lesson[] = [
  lesson({
    id: 'resources',
    num: 2,
    title: 'Resources & Deploying',
    teaches: 'What Lv and Cost mean, and how you build up to bigger machines',
    recap: 'Lv = how many Resources you must own. Cost = how many of them you rest to pay. They are all ready again on your next turn.',
    setup: { seed: 11, turn: 5, me: { hand: [GM, GUNDAM], resources: 3 }, foe: { units: [], resources: 2 } },
    steps: [
      {
        text: 'Resources are your energy. You own 3. GM needs Lv 2 (own at least 2) and Cost 1 (rest 1: turn it sideways to pay). Drag GM from your hand onto a launch pad.',
        beacons: [inHand(GM), RESOURCES],
        allow: plays(GM),
        nudge: 'Start with GM: drag it from your hand onto an empty launch pad.',
        done: s => inPlay(s, 0, GM),
      },
      {
        text: 'GM rested 1 Resource. Gundam needs Lv 4, but you own only 3, so it has to wait. You gain 1 Resource every turn. Pull the END TURN lever.',
        beacons: [LEVER],
        allow: endsTurn,
        nudge: 'Gundam needs 4 Resources and you own 3. End your turn to gain another.',
        done: s => s.turn > 5,
      },
      {
        text: 'The enemy takes a turn. Then you draw a card, gain a Resource, and everything you rested is ready again.',
        beacons: [RESOURCES],
        allow: nothing,
        nudge: 'Hold on, the enemy is still taking its turn.',
        done: s => s.turn > 6 && s.activeSeat === 0,
      },
      {
        text: 'Now you own 4 Resources: enough for Lv 4. Drag Gundam onto a launch pad. It rests 3.',
        beacons: [inHand(GUNDAM), RESOURCES],
        allow: plays(GUNDAM),
        nudge: 'Drag Gundam from your hand onto an empty launch pad.',
        done: s => inPlay(s, 0, GUNDAM),
      },
    ],
  }),

  lesson({
    id: 'link',
    num: 3,
    title: 'Pilots & Link Units',
    teaches: 'Pair the right Pilot to attack on the very first turn',
    recap: 'New Units normally wait a turn before attacking. A matching Pilot makes a Link Unit, which can attack at once.',
    setup: {
      seed: 12,
      turn: 7,
      me: { hand: [GUNDAM, AMURO], resources: 5 },
      foe: { units: [{ card: GEARA }], resources: 3 },
    },
    steps: [
      {
        text: 'Drag Gundam onto a launch pad. A Unit normally cannot attack on the turn it arrives.',
        beacons: [inHand(GUNDAM)],
        allow: plays(GUNDAM),
        nudge: 'Deploy Gundam first. A Pilot needs a Unit to sit in.',
        done: s => inPlay(s, 0, GUNDAM),
      },
      {
        text: 'Gundam’s LINK line asks for Amuro Ray. Drag Amuro onto Gundam: he adds his AP and HP, and the match makes it a Link Unit.',
        beacons: [inHand(AMURO), mine(GUNDAM)],
        allow: plays(AMURO),
        nudge: 'Drag Amuro Ray onto Gundam.',
        done: s => s.players[0].units.some(u => u.pilot?.cardId === AMURO),
      },
      {
        text: 'LINKED! Amuro also has a “When Paired” effect: rest one enemy Unit (turn it sideways). Choose Geara Zulu.',
        beacons: [foes(GEARA), CHOICE],
        allow: picks(GEARA),
        nudge: 'Choose Geara Zulu, then confirm.',
        done: s => s.pending === null && s.players[1].units.some(u => u.rested),
      },
      {
        text: 'You may only attack enemy Units that are rested. Geara Zulu now is! Tap Gundam, then Geara Zulu. The forecast shows who survives; press Proceed Attack.',
        beacons: [mine(GUNDAM), foes(GEARA), PROCEED],
        allow: attacksUnit(GUNDAM, GEARA),
        nudge: 'Attack Geara Zulu: tap Gundam, tap the enemy Unit, then press Proceed Attack.',
        done: s => count(s, 'UNIT_DESTROY', 1) > 0,
      },
    ],
  }),

  lesson({
    id: 'shields',
    num: 4,
    title: 'Bases, Shields & Burst',
    teaches: 'Break through the enemy defences, and get lucky with your own',
    recap: 'Attacks hit the Base first, then break Shields one at a time. A broken Shield with Burst gives its owner a free effect.',
    setup: {
      seed: 13,
      turn: 9,
      me: { units: [{ card: GUNDAM }, { card: GM }], topShields: [AMURO], baseDamage: null, resources: 5 },
      foe: { units: [{ card: GEARA }], resources: 4 },
    },
    enemy: (s, legal) => enemyAttacksPlayer(GEARA, legal, s),
    steps: [
      {
        text: 'The enemy Base stands in front of its Shields. It has 3 HP and Gundam has 3 AP. Tap Gundam, then tap the enemy Base.',
        beacons: [mine(GUNDAM), FOE_SHIELDS],
        allow: attacksPlayer(GUNDAM),
        nudge: 'Attack the enemy Base with Gundam first. GM is too weak to break it alone.',
        done: s => count(s, 'BASE_DESTROY', 1) > 0,
      },
      {
        text: 'The Base is gone and the 6 Shields are open. One attack breaks one Shield, however strong it is. Attack the Shields with GM.',
        beacons: [mine(GM), FOE_SHIELDS],
        allow: attacksPlayer(GM),
        nudge: 'Attack the enemy Shields with GM.',
        done: s => count(s, 'SHIELD_BREAK', 1) > 0,
      },
      {
        text: 'Both your Units are rested. End your turn. Your own Base is already gone, so the enemy will hit your Shields.',
        beacons: [LEVER],
        allow: endsTurn,
        nudge: 'You have attacked with everything. End your turn.',
        done: s => s.turn > 9,
      },
      {
        text: 'Your Shields are real cards from your deck. If the broken one says “Burst”, you may use that part for free. Pick Activate, then confirm.',
        beacons: [MY_SHIELDS, CHOICE],
        allow: a => a.type === 'ANSWER_CHOICE' && a.choiceIds[0] === 'YES',
        nudge: 'It’s free. Choose Activate!',
        done: s => s.players[0].hand.some(c => c.cardId === AMURO),
      },
    ],
  }),

  lesson({
    id: 'blocking',
    num: 5,
    title: 'Blocking',
    teaches: 'Guard with a Blocker, and meet the one keyword that gets past it',
    recap: 'A Blocker that is not rested can step in front of an attack. High-Maneuver flies straight past Blockers.',
    setup: {
      seed: 14,
      turn: 11,
      me: { units: [{ card: LFRITH }], resources: 6 },
      foe: { units: [{ card: ZEYDRA }, { card: GEARA }], resources: 6 },
    },
    enemy: (s, legal) => enemyAttacksPlayer(ZEYDRA, legal, s) ?? enemyAttacksPlayer(GEARA, legal, s),
    steps: [
      {
        text: 'Gundam Lfrith has Blocker, but only a Unit that is not rested can block. If it attacks now, it can’t guard. Keep it home and end your turn.',
        beacons: [mine(LFRITH), LEVER],
        allow: endsTurn,
        nudge: 'If Lfrith attacks, it is rested and can’t block. End your turn instead.',
        done: s => s.turn > 11,
      },
      {
        text: 'Zeydra has High-Maneuver, so you get no chance to block it. Watch it hit your Base.',
        beacons: [foes(ZEYDRA), MY_SHIELDS],
        allow: nothing,
        nudge: 'Zeydra can’t be blocked. Watch what happens.',
        done: s => count(s, 'BASE_DESTROY', 0) > 0,
      },
      {
        text: 'Geara Zulu has no such trick. When it attacks, tap Gundam Lfrith and press Block. Its 4 HP survives a 3 AP hit.',
        beacons: [mine(LFRITH), foes(GEARA)],
        allow: a => a.type === 'DECLARE_BLOCK' && a.blockerUid !== null,
        nudge: 'Tap Gundam Lfrith, then press Block.',
        done: s => count(s, 'UNIT_DESTROY', 1) > 0,
      },
    ],
  }),

  lesson({
    id: 'commands',
    num: 6,
    title: 'Commands & Timing',
    teaches: 'Save Resources to surprise the enemy on its own turn',
    recap: 'Main Commands work on your turn. Action Commands also work during battles, even the enemy’s. Save Resources for them!',
    setup: {
      seed: 15,
      turn: 9,
      me: { hand: [RESOLVE, CLOSE_COMBAT], units: [{ card: GM, rested: true }], resources: 5 },
      foe: { units: [{ card: GEARA }], resources: 4 },
    },
    enemy: (s, legal) => legal.find(a => attacksUnit(GEARA, GM)(a, s)) ?? null,
    steps: [
      {
        text: 'Commands are one-shot effects. “Main” ones work only on your turn. Drag A Show of Resolve (Cost 3) onto the battlefield to draw 2 cards.',
        beacons: [inHand(RESOLVE)],
        allow: plays(RESOLVE),
        nudge: 'Play A Show of Resolve first, and hold Close Combat for the enemy’s turn.',
        done: s => count(s, 'COMMAND_PLAY', 0) > 0,
      },
      {
        text: 'You have 2 Resources left: exactly the Cost of Close Combat. It says “Action”, so save it! End your turn. The game then offers you an Action: press PASS.',
        beacons: [LEVER],
        allow: endsTurn,
        nudge: 'Hold on to Close Combat and end your turn. If you are asked for an Action, press PASS.',
        done: s => s.turn > 9 && s.activeSeat === 1,
      },
      {
        text: 'When Geara Zulu attacks your rested GM, you act before damage is dealt. Drag Close Combat onto the battlefield and hit Geara Zulu for 2.',
        beacons: [inHand(CLOSE_COMBAT), foes(GEARA)],
        allow: either(plays(CLOSE_COMBAT), picks(GEARA)),
        nudge: 'Play Close Combat now and choose Geara Zulu. It saves your GM!',
        done: s => count(s, 'UNIT_DESTROY', 1) > 0,
      },
    ],
  }),

  lesson({
    id: 'keywords',
    num: 7,
    title: 'Combat Keywords',
    teaches: 'Support, Breach, First Strike, Suppression and Repair, one after another',
    recap: 'Support lends AP. Breach hits past a kill. First Strike hits first. Suppression breaks 2 Shields. Repair heals at end of turn.',
    setup: {
      seed: 16,
      turn: 15,
      me: {
        units: [{ card: BUCUE }, { card: RICK_DOM }, { card: DESTINY }, { card: GUNDAM_X }, { card: GUNDAM, rested: true, damage: 2 }],
        resources: 8,
      },
      foe: { units: [{ card: LFRITH, rested: true }, { card: VIRTUE, rested: true }], baseDamage: 1, resources: 7 },
    },
    steps: [
      {
        text: 'SUPPORT 2: BuCUE rests itself to lend 2 AP. Press ACTIVATE on BuCUE, then choose Rick Dom.',
        beacons: ['[data-geo="my-units"] .gf-inline-act-btn', mine(RICK_DOM)],
        allow: either(a => a.type === 'ACTIVATE_ABILITY' && a.abilityKey === 'SUPPORT', picks(RICK_DOM)),
        nudge: 'Press ACTIVATE on BuCUE and choose Rick Dom.',
        done: s => s.pending === null && s.players[0].units.some(u => u.cardId === RICK_DOM && u.tempApTurn >= 2),
      },
      {
        text: 'BREACH 2: when Rick Dom destroys a Unit, it also deals 2 to the enemy Base. With 5 AP it can beat Gundam Lfrith (4 HP). Attack!',
        beacons: [mine(RICK_DOM), foes(LFRITH), PROCEED],
        allow: attacksUnit(RICK_DOM, LFRITH),
        nudge: 'Attack Gundam Lfrith with Rick Dom.',
        done: s => count(s, 'BREACH_DAMAGE', 0) > 0 && s.battle === null,
      },
      {
        text: 'Two for one: the Base fell too. FIRST STRIKE: Destiny Gundam hits before the enemy can. Attack Gundam Virtue and take no damage back.',
        beacons: [mine(DESTINY), foes(VIRTUE), PROCEED],
        allow: attacksUnit(DESTINY, VIRTUE),
        nudge: 'Attack Gundam Virtue with Destiny Gundam.',
        done: s => !inPlay(s, 1, VIRTUE) && s.battle === null,
      },
      {
        text: 'SUPPRESSION: Gundam X breaks 2 Shields at once instead of 1. Attack the enemy Shields.',
        beacons: [mine(GUNDAM_X), FOE_SHIELDS],
        allow: attacksPlayer(GUNDAM_X),
        nudge: 'Attack the enemy Shields with Gundam X.',
        done: s => s.players[1].shields.length <= 4 && s.battle === null,
      },
      {
        text: 'REPAIR 2: your damaged Gundam heals 2 HP when your turn ends. End your turn and watch it.',
        beacons: [mine(GUNDAM), LEVER],
        allow: endsTurn,
        nudge: 'End your turn to trigger Repair.',
        done: s => count(s, 'UNIT_RECOVER', 0) > 0,
      },
    ],
  }),

  lesson({
    id: 'finish',
    num: 8,
    title: 'Finishing the Game',
    teaches: 'Clear the way, break the last Shield and land the winning hit',
    recap: 'You win by hitting a player who has no Base and no Shields. A player whose deck runs out of cards also loses.',
    setup: {
      seed: 17,
      turn: 17,
      me: { hand: [SIEGE_PLOY], units: [{ card: GM }, { card: GUNDAM }], resources: 8 },
      foe: { units: [{ card: LFRITH }], shieldCount: 1, baseDamage: null, resources: 7 },
    },
    steps: [
      {
        text: 'One Shield left, but Gundam Lfrith is ready to block. Drag Siege Ploy onto the battlefield and rest that Blocker.',
        beacons: [inHand(SIEGE_PLOY), foes(LFRITH)],
        allow: either(plays(SIEGE_PLOY), picks(LFRITH)),
        nudge: 'Deal with the Blocker first: play Siege Ploy and choose Gundam Lfrith.',
        done: s => s.pending === null && s.players[1].units.every(u => u.rested),
      },
      {
        text: 'The way is clear. Attack with GM to break the last Shield.',
        beacons: [mine(GM), FOE_SHIELDS],
        allow: attacksPlayer(GM),
        nudge: 'Any Unit can break a Shield, so send GM and save Gundam for the finish.',
        done: s => s.players[1].shields.length === 0,
      },
      {
        text: 'No Base and no Shields: the next hit wins the game. Attack with Gundam!',
        beacons: [mine(GUNDAM), FOE_SHIELDS],
        allow: attacksPlayer(GUNDAM),
        nudge: 'Attack the enemy with Gundam to win!',
        done: s => s.winner === 0,
      },
    ],
  }),
];

/** How far the lesson has got: `steps.length` means finished. */
export function advanceStep(l: Lesson, state: GameState, from: number): number {
  let i = from;
  while (i < l.steps.length && l.steps[i].done(state)) i++;
  return i;
}

/** The scripted opponent's move. It never improvises. */
export function enemyMove(l: Lesson, state: GameState): Action {
  const legal = legalActions(state);
  return (
    l.enemy(state, legal) ??
    legal.find(a => a.type === 'PASS_ACTION_STEP' || a.type === 'END_MAIN_PHASE' || (a.type === 'DECLARE_BLOCK' && a.blockerUid === null)) ??
    legal[0]
  );
}
