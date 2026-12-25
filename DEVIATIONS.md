# Gundam Forge — Rules Deviations & Rulings Log

This file records ONLY known rules deviations not yet implemented (naming the official rule) and explicit `RULING:` resolutions of ambiguities. It is NOT a general TODO list.

## Open Deviations
- **6-Unit Full Board Effect Token Deploy (Q117 / Q137):** When an effect deploys a Unit Token while 6 Units are already in the Battle Area, the current build caps at 6 rather than opening a scrap-unit prompt for token-only deploys (Main Phase Unit deploys DO open a full `SCRAP & DEPLOY` prompt per Q27).
- **Suppression Dual-Burst Order (Q166):** When `<Suppression>` breaks 2 Shields that both have `【Burst】`, Bursts resolve in top-to-second revealed order rather than presenting a pre-order choice modal.

## Not Deviations (Intentional UI/Digital Conveniences)
- Digital shuffling and deck conservation enforced automatically by deterministic PRNG (`src/engine/rng.ts`).
- Visual slot arrangement in the Battle Area (max 6 Units) is display-only because GCG rules have no positional adjacency effects.
- Auto-passing Action Steps when a player holds zero legal `【Action】` Commands is enabled by default (`autoPassActionSteps: true`, configurable) per `card-games.md` §3.

## Rulings Log (`RULING: <rule> | <what we did> | <why>`)
- `RULING: Resource payment order (Q21-Q22) | Rest regular active Resources before spending EX Resources | Spending EX Resources permanently removes them and lowers Lv, so preserving EX Resources until needed is strictly dominant and avoids unnecessary extra prompts.`
- `RULING: Link name prefix matching (ST07-005 / ST07-011) | Pilot name matches [Req] when equal or starting with "Req (" | Matches official GCG ruling that [Lockon Stratos] links with "Lockon Stratos (Neil)".`
- `RULING: GD05-089 Master Asia Burst Unit (Q389) | Deployed as the actual Lv.6 Red card with unitModeOverride (3 AP / 3 HP) | Preserves Lv.6, Red color, traits, and card conservation instead of spawning a Lv.0 token.`
