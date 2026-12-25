# Gundam Forge — Morning Summary & Handoff

## Summary (Owner)

- **Live Play URL:** https://dragoonant.github.io/gundam-forge/ *(not yet play-verified by the owner)*
- **Audio Audition URL:** https://dragoonant.github.io/gundam-forge/sounds.html *(not verified by ear — KB Rule 9)*
- **Repository:** https://github.com/dragoonant/gundam-forge (public, `gh-pages` branch auto-deploy)
- **Art Sheets for Review:** `art/audition/gemini/sheet-01.png` through `sheet-19.png` (4K 3×3 MGSD Mecha Units, Chibi Pilots, and Warship/Command sheets) + `art/masters/hangar-mat.png` (local gitignored masters)
- **Browser Screenshots (gitignored `e2e-out/`):** `e2e-out/title-desktop.png`, `e2e-out/picker-desktop.png`, `e2e-out/battle-desktop.png`, `e2e-out/battle-phone-portrait.png`

### What Shipped Overnight
1. **1:1 Official Bandai Gundam Card Game Engine (`src/engine/`):** Pure plain-JSON deterministic engine covering 50-card Main Deck + 10-card Resource Deck, 6 Shields, EX Base (0/3), Player 2 EX Resource (removed on spend, lowering Lv), Mulligan (bottom 5 -> draw 5 -> shuffle), Turn-1 Draw, Start/Draw/Resource/Main/End phases, 5-step Battle (`Attack -> Block -> Action -> Damage -> Battle End`), Link Units attacking on deploy turn, Pilot stat/effect pairing without Link, Command-as-Pilot hybrids, 6-Unit scrap-to-deploy (not destroyed), Base replace (not destroyed), `<Blocker>`, `<Breach X>` (stacked + mutual KO + before Destroyed), `<First Strike>` (with post-strike AP recomputation), `<High-Maneuver>`, `<Repair X>`, `<Support X>`, `<Suppression>` (2 Shields / 1-Shield non-lethal), `【Burst】` (including `GD05-089` Master Asia deploying as a real Lv.6 Red 3/3 Unit), hidden-info `view(state, seat)` projection with `refreshHiddenUid()`, deterministic replay traces, and 3-Round Orbital Cup Bracket state.
2. **12 Competitive 2026 Meta Decks & 174 Unique Cards (`src/data/`):** Spanning **ST01–ST09** and **GD01–GD06** across all 5 colors including Purple:
   - *Heroic Federation & Aerial* (Blue/White)
   - *Wing Zero Endless Waltz* (Green/White)
   - *Zeon's Crimson Rush* (Red/Green)
   - *SEED Strike Freedom* (White/Blue)
   - *Tekkadan Iron Bloom* (Purple/White)
   - *Celestial Being Trans-Am* (Purple/Green)
   - *Destiny Ignition ZAFT* (Purple/Red)
   - *Unicorn & Banshee Newtype* (Blue/White)
   - *Axis & Londo Bell Counterattack* (Green/Purple)
   - *Mobile Fighter Shining & Master* (Red/White)
   - *The-O & Neo Zeon Control* (Blue/Red)
   - *GQuuuuuuX & Stardust Blitz* (Red/Purple)
   - **0 defects**, **174/174** audited against live Bandai data (`docs/sources/cards.json`).
3. **Independent Read-Only Rules & Card Audit (15/15 Fixed):** Fresh read-only auditor caught and resolved 15 subtle rules edge cases (critical post-damage Burst double-hit guard, Q33 battle-action unit removal skip, `GD06-050`/`GD04-050` trash cost reduction, `GD05-089` Master Asia real Lv.6 Unit, Cleanup once-per-turn reset for both seats, simultaneous damage + `GD05-050` defender + mutual-KO Breach snapshots, `GD05-017` Nu Gundam Q347 handling, `GD01-090` Duo Maxwell separate enemy AP debuffs, `<First Strike>` recomputed AP, `GD06-058` Blast Impulse Q524, Q17 look-top-deck deck-out, Q473 `GD02-038` mandatory look, Q371 `GD05-057` Gyunei activation while active, Burst Base priority, and `allowedCounts` exact multi-card choice validation).
4. **AI Ladder (`src/ai/`):** Easy / Normal / Hard in a Web Worker. Mirrored 16-game `ai-bench`: **Normal vs Random 16W–0L (100.0%)**, **Hard vs Easy 14W–2L (87.5%)**, 0 capped.
5. **Anime Mecha Cel Collector UI (`src/client/`):** Full-window responsive layout (`100dvw`×`100dvh`), chamfered cel-ink cockpit HUD, bespoke Gemini orbital launch-deck playmat, 3-column tactical stage (6-Shield racks + Base pedestals left, 6×6 Battle Area slots center, clickable Deck/Trash/Exile piles + pulsing Resource Bay + End Turn ignition lever right), centered player hand with **drag-to-play only** (Rule 31), unified mouse-hover / 380ms touch tap-and-hold in-place zoom (Rule 32), visual card-grid pickers with named confirm + "Hide — Check Board" (Rule 33), sliding Log Drawer (`L`), kinetic `BattleFxLayer`, Deck Builder, Orbital Cup Bracket, and `gf-save` autosave + Continue (Rule 22). Playwright-verified **5/5 passing** across desktop, tablet (`1024×768`, `900×675`), phone portrait (`390×844`) & landscape (`844×390`), touch gestures, and `?auto&fast` across all 12 decks.
6. **162 Gemini MGSD Mecha & Chibi Pilot Card Illustrations + Playmat (`public/art/`):** Generated cheaply via **19 Gemini Nano Banana 3 4K 3×3 sheets** (9 cards/call, 100% `dividers=EXACT`, separated into pure MGSD Unit, Chibi Pilot, and Warship/Command sheets) + 1 2K cel-shaded playmat (`183` manifest entries / `163` unique WebP files verified by `check-art.mjs`). Zero local GPU used.
7. **33 ElevenLabs Audio Files (`public/audio/`):** 28 multi-take mecha SFX (`eleven_text_to_sound_v3`, `-18 LUFS` mono) + 5 escalating mecha anime instrumental music tracks (`music_v2_5`, `-16 LUFS` stereo), wired to `sounds.html` *(not verified by ear)*.
8. **3 Gemini Omni 1.2 Flash Title Battle Videos (`public/video/`):** Three 10s 720p 24fps MGSD mecha clash loops (`Gundam vs Sinanju`, `Wing Zero (EW) vs Barbatos Lupus Rex`, `Strike Freedom vs Sazabi`) cross-fading full-bleed behind the chamfered **GUNDAM FORGE** title screen with flanking holo showcase cards and scene switcher pill.

## Pending Owner Reviews
1. **Playtest:** Open https://dragoonant.github.io/gundam-forge/ and play a match on desktop and phone.
2. **Audio Ear Check (Rule 9):** Listen to the 28 SFX takes + 5 mecha music tracks on https://dragoonant.github.io/gundam-forge/sounds.html (currently *not verified by ear*).
3. **Art Check:** Let me know if any single MGSD mecha, chibi pilot, or warship card should be re-rolled.

## Verification Commands
```bash
npm run gate      # typecheck, vitest (21 tests), validate-data, audit-cards, sim (20 games), check-look, check-art, build
npm run e2e       # Playwright real-browser tests (6 viewports, autosave reload, touch hold/tap, all 12 decks ?auto&fast sweep)
npm run ai:bench  # Mirrored AI benchmark across all 12 decks (Normal 100%, Hard 87.5%)
```
