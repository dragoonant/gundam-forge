# Gundam Forge — Status

**Updated:** 2026-12-25
**Current Milestone:** M7 Complete (Full Poke Forge M11 Parity: 12 Live 2026 Meta Decks, 174 Cards, 162 Gemini 4K MGSD/Chibi Illustrations + Playmat, 33 ElevenLabs Audio MP3s, 3 Gemini Omni 1.2 Flash Title Videos, Independent Audit 15/15 Fixed, Playwright E2E 5/5 Green, Live on GitHub Pages)
**Live URL:** https://dragoonant.github.io/gundam-forge/
**Audio Audition:** https://dragoonant.github.io/gundam-forge/sounds.html *(not verified by ear)*

## Milestone Checklist
- [x] M0: Repo, privacy pre-commit hook, `tabletop-kb` submodule, authority docs (`PLAN.md`, `NOTICE.md`, `docs/rights.md`, `docs/takedown.md`), Vite/TS/Vitest/Playwright scaffold, `gh-pages` workflow
- [x] M1: Live 2026 Bandai GCG card & FAQ/rulings research (`yzRobo/gcg-api`: 2,219 card entries, 119 official FAQ Q&As), `docs/spec/`, 12 validated 50-card + 10-resource competitive meta decks spanning ST01–ST09 & GD01–GD06 across all 5 colors (including Purple)
- [x] M2: Pure deterministic GCG rules engine (`src/engine/`), one-door-per-rule (`query.ts`, `combat.ts`, `resources.ts`, `effects.ts`), 174/174 printed-vs-data card auditor, 0 defects, 20-game headless invariant & hidden-info leak sim, deterministic replay traces
- [x] M3: Anime Mecha Cel Collector UI (Rules 8, 21–24, 28–36), drag-to-play only from hand, mouse-hover & 380ms touch tap-and-hold in-place zoom, visual card-grid pickers with named confirm + "Hide — Check Board", open-info clickable piles, Log Drawer (`L`), kinetic `BattleFxLayer`, Deck Builder, 3-Round Orbital Cup Bracket, Rule 22 `gf-save` autosave + Continue
- [x] M4: AI Ladder (Easy / Normal / Hard in Web Worker), mirrored 16-game `ai-bench`: **Normal vs Random 16W–0L (100.0%)**, **Hard vs Easy 14W–2L (87.5%)**, 0 capped
- [x] M5: Gemini Nano Banana 3 4K 3×3 multi-card sheets (19 sheets, `dividers=EXACT`, 9 cards/call) in owner-approved **Master Grade Super Deformed (MGSD) mecha + chibi pilots** + cel-shaded warships/commands -> **162 unique WebP card illustrations (182 card/token IDs wired)** + 2K Gemini cel-shaded orbital launch-deck playmat (`hangar-mat.webp`), visually QC'd & verified by `check-art.mjs`
- [x] M6: ElevenLabs REST audio pipeline (`tools/audio/gen-elevenlabs.mjs`: 28 multi-take SFX via `eleven_text_to_sound_v3` + 5 escalating mecha music tracks via `music_v2_5`, FFmpeg loudness-levelled, wired to `sounds.html`, *not verified by ear*) + 3 Gemini Omni 1.2 Flash 10s 720p MGSD mecha title battle videos (`public/video/battle-1..3.mp4`)
- [x] M7: Independent read-only rules/card audit (15 verified findings fixed + locked with regression tests), full `tools/gate.mjs` green, Playwright real-browser E2E 5/5 passed (desktop/tablet/phone portrait & landscape, touch tap/hold/no-select, autosave reload + corrupt save, `?auto&fast` sweep across all 12 decks), live GitHub Pages deploy, `tabletop-kb` updated, `HANDOFF.md` written
