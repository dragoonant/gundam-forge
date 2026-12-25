# Gundam Forge — Engine Contract (ENGINE-API.md)

Frozen boundary between `src/engine/` and `src/client/` + `src/ai/`.

## Core Exports (`src/engine/index.ts`)
- `createMatch(config: MatchConfig): GameState`
- `legalActions(state: GameState): Action[]`
- `apply(state: GameState, action: Action): GameState`
- `view(state: GameState, seat: Seat): PlayerView`
- `whyNotPlay(state: GameState, seat: Seat, handUid: string): string | null`
- `whyNotAttack(state: GameState, seat: Seat, unitUid: string): string | null`
- `getUnitStats(state: GameState, seat: Seat, unit: UnitInPlay): EffectiveUnitStats`
- `getCardEffectiveCost(state: GameState, seat: Seat, cardId: string, fromZone?: 'hand' | 'trash'): { lv: number; cost: number }`
- `makeTrace(state: GameState): ReplayTrace` / `replayTrace(trace: ReplayTrace): GameState`

## Action Union
- `{ type: 'MULLIGAN'; keep: boolean }`
- `{ type: 'DEPLOY_UNIT'; cardUid: string; scrapUnitUid?: string; slotIndex?: number }`
- `{ type: 'DEPLOY_BASE'; cardUid: string }`
- `{ type: 'PAIR_PILOT'; cardUid: string; targetUnitUid: string }`
- `{ type: 'PLAY_COMMAND'; cardUid: string; asPilotTargetUid?: string }`
- `{ type: 'ACTIVATE_ABILITY'; sourceUid: string; abilityIndex: number }`
- `{ type: 'DECLARE_ATTACK'; attackerUid: string; target: { kind: 'player' } | { kind: 'unit'; unitUid: string } }`
- `{ type: 'DECLARE_BLOCK'; blockerUid: string | null }`
- `{ type: 'PASS_ACTION_STEP' }`
- `{ type: 'END_MAIN_PHASE' }`
- `{ type: 'ANSWER_CHOICE'; choiceIds: string[] }` (handles Burst yes/no, target selection, deck-look selection, discard-to-10, multi-target choices)

## Typed Log Events (Rule 34)
Every engine action emits structured `LogEvent` records (`MATCH_START`, `MULLIGAN`, `PHASE_CHANGE`, `DRAW`, `RESOURCE_ADD`, `UNIT_DEPLOY`, `BASE_DEPLOY`, `PILOT_PAIR`, `LINK_ACTIVATE`, `COMMAND_PLAY`, `ABILITY_ACTIVATE`, `ATTACK_DECLARE`, `BLOCK_DECLARE`, `DAMAGE_UNIT`, `DAMAGE_BASE`, `SHIELD_BREAK`, `BURST_TRIGGER`, `BREACH_DAMAGE`, `UNIT_DESTROY`, `BASE_DESTROY`, `UNIT_BOUNCE`, `UNIT_RECOVER`, `BUFF_STAT`, `REST_UNIT`, `ACTIVE_UNIT`, `TOKEN_DEPLOY`, `CARD_DISCARD`, `EXILE`, `MATCH_END`).
