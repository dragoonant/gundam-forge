import type { CardColor, CardType, KeywordSpec } from '../data/cards.ts';

export type Seat = 0 | 1;

export type Phase =
  | 'mulligan'
  | 'main'
  | 'battle_block'
  | 'battle_action'
  | 'end_action'
  | 'game_over';

export interface CardInstance {
  uid: string;
  cardId: string;
  owner: Seat;
}

export interface UnitInPlay {
  uid: string;
  cardId: string; // Real CardDef id OR TokenDef id (e.g. 'T-GUNDAM')
  isToken: boolean;
  owner: Seat;
  rested: boolean;
  damage: number;
  deployedTurn: number;
  slotIndex: number; // Display-only 0..5 slot (Rule 31)
  pilot: CardInstance | null;
  // Turn / persistent status flags
  cantUnrestNextStart: boolean;
  cantAttackThisTurn: boolean;
  cantAttackPlayerThisTurn: boolean;
  canAttackActiveThisTurn: ActiveAttackRule | null;
  canAttackOnDeployTurn: boolean;
  // Once-per-turn tracking by ability key
  usedAbilitiesThisTurn: string[];
  // Temporary modifiers scoped to this unit
  tempApTurn: number;
  tempApBattle: number;
  tempApEnemyDebuffTurn: number;
  tempApEnemyDebuffBattle: number;
  tempKeywordsTurn: KeywordSpec[];
  tempKeywordsBattle: KeywordSpec[];
  damageReductionNextTurn: number;
  damageReductionTurn?: number;
  damageReductionBattle?: number;
  nextBattleDamageReductionTurn?: number;
  nextDamageIncreaseTurn?: number;
  damagedEnemiesCantBlockThisTurn?: boolean;
  cherudimShieldKillThisTurn?: boolean;
  tempAttackPingThisTurn?: number;
  redirectBattleDmgTo?: { kind: 'unit'; uid: string } | { kind: 'base' } | null;
  cantPairPilot?: boolean;
  drawOnDestroyThisTurn: boolean;
  unitModeOverride?: { ap: number; hp: number } | null;
}

export interface ActiveAttackRule {
  maxTargetLv?: number;
  maxTargetAp?: number;
  anyActive?: boolean;
  damagedOnly?: boolean;
  apAtMostOwn?: boolean; // target AP no higher than the attacker's own AP
  lvAtMostOwn?: boolean; // target Lv no higher than the attacker's own Lv (GD07-019)
}

export interface BaseInPlay {
  uid: string;
  cardId: string; // Real Base id OR 'EX-BASE'
  isToken: boolean;
  owner: Seat;
  rested: boolean;
  damage: number;
  usedAbilitiesThisTurn: string[];
}

export interface ResourceCard {
  uid: string;
  isEx: boolean;
  rested: boolean;
}

export interface PlayerState {
  seat: Seat;
  deckId: string;
  deckName: string;
  deck: CardInstance[];
  hand: CardInstance[];
  shields: CardInstance[]; // Index 0 = top-most Shield (destroyed first, Q8/Q36)
  base: BaseInPlay | null;
  units: UnitInPlay[]; // Max 6 Units (Q26)
  resources: ResourceCard[]; // Max 10 regular + 5 EX = 15 (Q19)
  resourceDeckCount: number; // Starts at 10 (Q5)
  trash: CardInstance[];
  exile: CardInstance[];
  mulliganDone: boolean;
  // Turn-scoped tracking
  drewWithEffectThisTurn: boolean;
  activatedSpecialMoveThisTurn: boolean;
  penelopeRestOnKillThisTurn?: boolean;
  neoZeonSacrificeThisTurn?: boolean; // own Unit destroyed by own (Neo Zeon) effect
  madeEnemyDiscardThisTurn?: boolean; // opponent discarded because of this player's effect
  usedGlobalOncePerTurn: string[];
}

export interface BattleState {
  attackerSeat: Seat;
  attackerUid: string;
  defenderSeat: Seat;
  target: { kind: 'player' } | { kind: 'unit'; unitUid: string };
  blockedByUid: string | null;
  actionPrioritySeat: Seat;
  consecutivePasses: number;
  damageOnly: boolean; // For GD05-017 Nu Gundam damage-step-only battle
  damageResolved?: boolean;
}

export interface ChoiceOption {
  id: string;
  label: string;
  cardId?: string;
  unitUid?: string;
  seat?: Seat;
  detail?: string;
}

export interface PendingChoice {
  id: string;
  seat: Seat;
  kind:
    | 'SELECT_TARGET'
    | 'YES_NO'
    | 'BURST_DECISION'
    | 'LOOK_AND_PICK'
    | 'DISCARD_CARDS'
    | 'ORDER_DECK'
    | 'SCRAP_UNIT';
  prompt: string;
  sourceCardId?: string;
  min: number;
  max: number;
  allowedCounts?: number[];
  options: ChoiceOption[];
  // Continuation payload (plain JSON)
  continuation: {
    handler: string;
    data: Record<string, unknown>;
  };
}

export interface QueuedTrigger {
  id: string;
  seat: Seat;
  handler: string;
  data: Record<string, unknown>;
}

export type LogEventType =
  | 'MATCH_START'
  | 'MULLIGAN'
  | 'PHASE_CHANGE'
  | 'DRAW'
  | 'RESOURCE_ADD'
  | 'UNIT_DEPLOY'
  | 'BASE_DEPLOY'
  | 'PILOT_PAIR'
  | 'LINK_ACTIVATE'
  | 'COMMAND_PLAY'
  | 'ABILITY_ACTIVATE'
  | 'ATTACK_DECLARE'
  | 'BLOCK_DECLARE'
  | 'DAMAGE_UNIT'
  | 'DAMAGE_BASE'
  | 'SHIELD_BREAK'
  | 'BURST_TRIGGER'
  | 'BREACH_DAMAGE'
  | 'UNIT_DESTROY'
  | 'BASE_DESTROY'
  | 'UNIT_BOUNCE'
  | 'UNIT_RECOVER'
  | 'BUFF_STAT'
  | 'REST_UNIT'
  | 'ACTIVE_UNIT'
  | 'TOKEN_DEPLOY'
  | 'CARD_DISCARD'
  | 'EXILE'
  | 'MATCH_END';

export interface LogEvent {
  seq: number;
  turn: number;
  seat: Seat;
  type: LogEventType;
  message: string;
  via?: string;
  cardId?: string;
  sourceCardId?: string;
  targetCardId?: string;
  unitUid?: string;
  targetUid?: string;
  slotIndex?: number;
  targetSlotIndex?: number;
  targetSeat?: Seat;
  targetZone?: 'unit' | 'base' | 'shield' | 'player';
  detail?: string;
  amount?: number;
}

export interface GameState {
  version: number;
  seed: number;
  rngSeed: number;
  nextUid: number;
  turn: number;
  activeSeat: Seat;
  firstSeat: Seat;
  phase: Phase;
  players: [PlayerState, PlayerState];
  battle: BattleState | null;
  endActionPrioritySeat: Seat;
  endActionConsecutivePasses: number;
  pending: PendingChoice | null;
  triggerQueue: QueuedTrigger[];
  autoPassActionSteps: boolean;
  winner: Seat | null;
  winReason: string | null;
  log: LogEvent[];
  actionHistory: Action[];
}

export type Action =
  | { type: 'MULLIGAN'; keep: boolean }
  | { type: 'DEPLOY_UNIT'; cardUid: string; scrapUnitUid?: string; slotIndex?: number; altSacrificeUid?: string }
  | { type: 'DEPLOY_BASE'; cardUid: string }
  | { type: 'PAIR_PILOT'; cardUid: string; targetUnitUid: string }
  | { type: 'PLAY_COMMAND'; cardUid: string; asPilotTargetUid?: string }
  | { type: 'ACTIVATE_ABILITY'; sourceUid: string; abilityKey: string }
  | { type: 'DECLARE_ATTACK'; attackerUid: string; target: { kind: 'player' } | { kind: 'unit'; unitUid: string } }
  | { type: 'DECLARE_BLOCK'; blockerUid: string | null }
  | { type: 'PASS_ACTION_STEP' }
  | { type: 'END_MAIN_PHASE' }
  | { type: 'ANSWER_CHOICE'; choiceIds: string[] };

export interface EffectiveUnitStats {
  name: string;
  cardId: string;
  color: CardColor | null;
  type: CardType | 'UNIT_TOKEN';
  level: number;
  ap: number;
  maxHp: number;
  currentHp: number;
  damage: number;
  isPaired: boolean;
  isLinked: boolean;
  traits: string[];
  keywords: {
    blocker: boolean;
    firstStrike: boolean;
    highManeuver: boolean;
    suppression: boolean;
    repair: number;
    breach: number;
    support: number;
  };
  canAttackNow: boolean;
  cantAttackPlayer: boolean;
  canAttackActiveRule: ActiveAttackRule | null;
}

export interface MatchConfig {
  seed: number;
  decks: [string[], string[]];
  deckIds: [string, string];
  deckNames: [string, string];
  firstSeat?: Seat;
  autoPassActionSteps?: boolean;
}

export interface ReplayTrace {
  version: number;
  config: MatchConfig;
  actions: Action[];
}

// Hidden-info stripped view for seat (AI & UI leak safety)
export interface OpponentPublicView {
  seat: Seat;
  deckId: string;
  deckName: string;
  deckCount: number;
  handCount: number;
  shieldCount: number;
  base: BaseInPlay | null;
  units: UnitInPlay[];
  resources: ResourceCard[];
  resourceDeckCount: number;
  trash: CardInstance[];
  exile: CardInstance[];
  mulliganDone: boolean;
  drewWithEffectThisTurn: boolean;
  activatedSpecialMoveThisTurn: boolean;
  usedGlobalOncePerTurn: string[];
}

export interface PlayerView {
  viewerSeat: Seat;
  turn: number;
  activeSeat: Seat;
  firstSeat: Seat;
  phase: Phase;
  me: PlayerState; // Note: me.deck is replaced with sorted cardIds copy to hide order!
  meDeckRemainingSorted: string[];
  opponent: OpponentPublicView;
  battle: BattleState | null;
  pending: PendingChoice | null; // Stripped if pending belongs to opponent!
  winner: Seat | null;
  winReason: string | null;
  log: LogEvent[];
}
