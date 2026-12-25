# Gundam Forge — Architecture Spec (00-architecture.md)

## Overview
Pure deterministic TypeScript rules engine (`src/engine/`) separated strictly from the React 19 UI (`src/client/`), Web Worker AI (`src/ai/`), generated card/deck data (`src/data/`), and ElevenLabs audio director (`src/audio/`).

## Hard Invariants
1. **Plain JSON `GameState`**: No class instances, functions, Maps, or Sets inside `GameState`, enabling instant structured snapshots for Rule 22 autosave (`gf-save`), Web Worker cloning, and deterministic replay traces (`makeTrace` / `replayTrace`).
2. **One Door Per Rule**:
   - `query.ts`: Single source of truth for effective AP, effective HP, effective Lv, effective Cost, keywords (`Blocker`, `Breach`, `First Strike`, `High-Maneuver`, `Repair`, `Support`, `Suppression`), Link status, and attack legality.
   - `combat.ts`: Single door for damage application, damage reduction, shield destruction, Burst triggers, Breach damage, and destruction/zone transitions (including `refreshHiddenUids()` whenever a public card moves back to a hidden zone).
   - `resources.ts`: Single door for Lv checks, Cost payment (regular active Resources preferred before EX Resources, with exact EX removal on spend), and Resource placement caps (max 10 regular + max 5 EX = 15).
3. **Hidden-Info Projection**: `view(state, seat)` strips opponent hand identities, deck order, and face-down shield identities, returning only counts and public zones. Verified by `tools/sim.ts` on every step.
4. **Pending Choice Contract**: Every player decision (mulligan, target choice, scrap-on-full-board, Burst yes/no, Blocker pick, Action Step play/pass, deck-look pick, hand-limit discard) is a typed `PendingChoice` on `GameState`, answered exclusively via `legalActions(state)` -> `apply(state, action)`.
5. **Log-Driven Presentation & Audio (Rules 34 & 35)**: Every engine mutation appends typed `LogEvent` entries; `BattleFxLayer.tsx` and `src/audio/audio.ts` subscribe strictly to new log events.
6. **Three Modes Wired Day 1**: Quick Duel (`duel`), Deck Builder (`builder`), and 3-Round Orbital Cup (`cup`) persisted cleanly via `gf-*` `localStorage` keys.
