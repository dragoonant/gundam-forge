# Gundam Forge: card art handoff

For the AI or artist making pictures and attack videos for the 83 cards added in version 0.15.0.
The cards already work in the game. Until they have pictures they show a plain colored tile with the card number.

**Repository:** https://github.com/dragoonant/gundam-forge. Start from the latest `main` (v0.15.0 or newer).

## What to make

| Item | Count | Needed? |
|---|---|---|
| Card pictures | 83 (52 Units, 11 Pilots, 10 Commands, 10 Bases) | Yes |
| Attack videos | 52, one per Unit | Wanted. Units without one still attack normally, with no cut-in video |
| Token pictures | 0 new files; see "Tokens" | Wiring only |

This file lists the cards, file formats and wiring. It contains **no picture prompts**: none have been written for these 83 cards. `tools/art/scenes.json` holds nine sample scenes for older cards. They were never generated.

## Art direction (already decided by the owner)

- **Style:** `PLAN.md`, decision D6. The 264 finished pictures in `public/art/cards/` are the reference to match.
- **Every card looks different, background included:** knowledge base rule 41. No shared backdrop, light or camera angle. A card that affects several things shows that whole scene.
- **Several cards per run:** knowledge base rule 44. Nine cards on one 3x3 sheet, grouped by type, then cut up.
- **No lettering, logos or watermarks** in any picture, and no publisher art or scans (`PLAN.md`, decision D5).
- For what a card does, read its `summary` in `src/data/cards.ts`.

The knowledge base is the `dragoonant/tabletop-kb` repository. Use its latest `main`: rule 44 is new, and rule 23's banned-word list was withdrawn on 2026-12-30.

## File formats

| | Card picture | Attack video |
|---|---|---|
| Folder | `public/art/cards/` | `public/video/attacks/` |
| Name | `<picture file name>.webp` | `<picture file name>.mp4` |
| Size | 512 x 384 (4:3) | 640 x 360 (16:9) |
| Format | WebP, quality 88, about 45 KB each (largest today 64 KB) | H.264, yuv420p, 24 fps, 3 seconds, no sound, `+faststart`, CRF 27 |

- Names are case-sensitive on the live site. Use the ones in the tables below exactly.
- Five names end in a card number because another card already uses the plain name. **Do not overwrite an existing file.**
- Keep full-size originals in `art/masters/` and sheets in `art/audition/`. Git ignores both, so back them up yourself.
- Pictures are cropped to fill their frame at several shapes. Keep faces and heads away from the edges.

## Wiring the files into the game

Add one line per card. Keep every existing line.

1. **Pictures:** `CARD_ART_MANIFEST` in `src/client/artManifest.ts`
   ```ts
   "GD05-034": "./art/cards/gaia-gundam-red-unit.webp?v=1a2b3c4d",
   ```
   `v` is the first 8 characters of the file's SHA-1.
2. **Videos:** `ATTACK_VIDEO_BY_CARD_ID` in `src/client/attackVideos.ts`, and the same address under the file name in `ATTACK_VIDEO_BY_SLUG`
   ```ts
   "GD05-034": "./video/attacks/gaia-gundam-red-unit.mp4?v=1a2b3c4d",
   ```
   `v` is the first 8 characters of the file's SHA-256.

Change `v` whenever you replace a file, or players keep seeing the old one.

**Careful with the older scripts.** `tools/art/slice-expansion-sheets.mjs` and `tools/video/slice-attack-grids.mjs` rewrite those two files completely from plan files that are not in the repository. Run without the full original plans, they drop existing cards. Reuse their cutting code if it helps, but add to the lists rather than regenerating them.

### Tokens

Six new tokens have no picture. Earlier tokens reuse a matching card's picture, so these can too:

| Token | Suggested picture |
|---|---|
| `T-TALLGEESE` | existing `tallgeese-blue-unit` |
| `T-AILE-STRIKE` | existing `aile-strike-gundam-white-unit` |
| `T-SWORD-STRIKE`, `T-LAUNCHER-STRIKE` | existing `strike-gundam-white-unit` |
| `T-LEO` | new `leo-white-unit` |
| `T-FUNNEL` | new `qubeley-green-unit` |

## Checking the work

```bash
npm ci
npm run check:art   # every listed file exists, right format, right name
npm run gate        # all 9 project checks; required before a commit
npm run e2e -- --trace off   # browser tests
```

- `check:art` does **not** report cards that still have no picture. This lists them:
  ```bash
  npx tsx -e "import {CARDS} from './src/data/cards.ts'; import {CARD_ART_MANIFEST as A} from './src/client/artManifest.ts'; const m=Object.keys(CARDS).filter(id=>!A[id]); console.log(m.length, m.join(' '))"
  ```
- It does not check picture or video size either.
- Look at the cards in a real browser: in hand, on the board and zoomed, on desktop and phone. The quickest route is the deck picker, using the decks in the last column below.

## Shipping

- Raise the version in `src/release.ts`, `package.json` and `package-lock.json` together. A test checks that they match.
- Anything pushed to `main` goes straight to the live site. Get the owner's OK first.
- Credit `evilgouki`. No personal names, emails or local folder paths in tracked files.

## The 83 cards

### Units (52)

| Card | Name | Color | Series | Picture file name | Used in |
|---|---|---|---|---|---|
| GD01-008 | Guntank | Blue | Mobile Suit Gundam | `guntank-blue-unit-gd01-008` | `aquatic-assault`, `federation-swarm` |
| GD01-015 | Ball | Blue | Mobile Suit Gundam | `ball-blue-unit` | `federation-swarm` |
| GD01-016 | Jegan | Blue | Mobile Suit Gundam Unicorn | `jegan-blue-unit` | `federation-swarm` |
| GD01-051 | Kshatriya | Red | Mobile Suit Gundam Unicorn | `kshatriya-red-unit-gd01-051` | `banshee-throne` |
| GD02-079 | Rick Dias | White | Mobile Suit Z Gundam | `rick-dias-white-unit` | `aerial-rick-dias`, `league-militaire`, `titans-jupitris` |
| GD03-003 | Messala | Blue | Mobile Suit Z Gundam | `messala-blue-unit` | `titans-jupitris` |
| GD03-008 | Bolinoak Sammahn | Blue | Mobile Suit Z Gundam | `bolinoak-sammahn-blue-unit` | `titans-jupitris` |
| GD03-035 | GFreD | Red | Mobile Suit Gundam GQuuuuuuX | `gfred-red-unit` | `aerial-rick-dias` |
| GD03-056 | Gundam Barbatos Adapt | Purple | Mobile Suit Gundam IRON-BLOODED ORPHANS | `gundam-barbatos-adapt-purple-unit` | `aquatic-assault`, `gyan-neo-zeon`, `tekkadan-heavy`, `banshee-throne` |
| GD03-063 | 0 Gundam | Purple | Mobile Suit Gundam 00 | `0-gundam-purple-unit` | `banshee-throne` |
| GD04-006 | V-Dash Gundam | Blue | Mobile Suit V Gundam | `v-dash-gundam-blue-unit` | `league-militaire` |
| GD04-016 | Zoloat (League Militaire) | Blue | Mobile Suit V Gundam | `zoloat-league-militaire-blue-unit` | `league-militaire` |
| GD04-068 | Silver Bullet | White | Mobile Suit Gundam Unicorn | `silver-bullet-white-unit` | `aerial-rick-dias` |
| GD05-003 | Waldfeld's Murasame | Blue | Mobile Suit Gundam SEED DESTINY | `waldfeld-s-murasame-blue-unit` | `orb-akatsuki` |
| GD05-004 | Akatsuki (Oowashi) | Blue | Mobile Suit Gundam SEED DESTINY | `akatsuki-oowashi-blue-unit` | `orb-akatsuki` |
| GD05-010 | Kira's Strike Rouge | Blue | Mobile Suit Gundam SEED DESTINY | `kira-s-strike-rouge-blue-unit` | `orb-akatsuki` |
| GD05-015 | M1 Astray Shrike | Blue | Mobile Suit Gundam SEED DESTINY | `m1-astray-shrike-blue-unit` | `orb-akatsuki` |
| GD05-016 | Murasame | Blue | Mobile Suit Gundam SEED DESTINY | `murasame-blue-unit` | `orb-akatsuki` |
| GD05-034 | Gaia Gundam | Red | Mobile Suit Gundam SEED DESTINY | `gaia-gundam-red-unit` | `phantom-pain` |
| GD05-039 | Chaos Gundam | Red | Mobile Suit Gundam SEED DESTINY | `chaos-gundam-red-unit` | `phantom-pain` |
| GD05-040 | Abyss Gundam | Red | Mobile Suit Gundam SEED DESTINY | `abyss-gundam-red-unit` | `phantom-pain` |
| GD05-041 | Gaia Gundam (MA Mode) | Red | Mobile Suit Gundam SEED DESTINY | `gaia-gundam-ma-mode-red-unit` | `phantom-pain` |
| GD05-046 | Abyss Gundam (MA Mode) | Red | Mobile Suit Gundam SEED DESTINY | `abyss-gundam-ma-mode-red-unit` | `phantom-pain` |
| GD05-047 | Exass | Red | Mobile Suit Gundam SEED DESTINY | `exass-red-unit` | `phantom-pain` |
| GD05-058 | Shiden Custom (Ryusei-Go) | Purple | Mobile Suit Gundam: Iron-Blooded Orphans | `shiden-custom-ryusei-go-purple-unit` | `tekkadan-heavy` |
| GD05-060 | Gundam Flauros (Ryusei-Go) | Purple | Mobile Suit Gundam: Iron-Blooded Orphans | `gundam-flauros-ryusei-go-purple-unit` | `tekkadan-heavy` |
| GD05-069 | Gundam Maxter | White | Mobile Fighter G Gundam | `gundam-maxter-white-unit` | `maxter-fighters` |
| GD05-071 | Gundam Sandrock Custom (EW) | White | Mobile Suit Gundam Wing: Endless Waltz | `gundam-sandrock-custom-ew-white-unit` | `endless-waltz-team` |
| GD05-077 | Leo | White | Mobile Suit Gundam Wing: Endless Waltz | `leo-white-unit` | `endless-waltz-team` |
| GD05-079 | Gundam Heavyarms Custom (EW) | White | Mobile Suit Gundam Wing: Endless Waltz | `gundam-heavyarms-custom-ew-white-unit` | `endless-waltz-team` |
| GD06-009 | GM Custom | Blue | Mobile Suit Gundam 0083 | `gm-custom-blue-unit` | `federation-swarm` |
| GD06-013 | Zaku Ⅱ F2 (EFSF) | Blue | Mobile Suit Gundam 0083 | `zaku-ii-f2-efsf-blue-unit` | `federation-swarm` |
| GD06-014 | GM Type C | Blue | Mobile Suit Gundam 0083 | `gm-type-c-blue-unit` | `federation-swarm` |
| GD06-016 | Dom Trooper | Blue | Mobile Suit Gundam SEED DESTINY | `dom-trooper-blue-unit` | `orb-akatsuki` |
| GD06-041 | Neo Lorrnoke's Windam (Jet Striker) | Red | Mobile Suit Gundam SEED DESTINY | `neo-lorrnoke-s-windam-jet-striker-red-unit` | `phantom-pain` |
| GD06-047 | Windam | Red | Mobile Suit Gundam SEED DESTINY | `windam-red-unit` | `phantom-pain` |
| GD06-053 | Xavier's Gyan Hakuji-Packs (GQ) | Purple | Mobile Suit Gundam GQuuuuuuX | `xavier-s-gyan-hakuji-packs-gq-purple-unit` | `gyan-neo-zeon` |
| GD06-062 | Gyan Hakuji-Packs (GQ) | Purple | Mobile Suit Gundam GQuuuuuuX | `gyan-hakuji-packs-gq-purple-unit` | `gyan-neo-zeon` |
| GD06-068 | Gundam Heavyarms Custom (EW) | White | Mobile Suit Gundam Wing: Endless Waltz | `gundam-heavyarms-custom-ew-white-unit-gd06-068` | `endless-waltz-team` |
| GD06-073 | Wing Gundam Zero (EW) | White | Mobile Suit Gundam Wing: Endless Waltz | `wing-gundam-zero-ew-white-unit-gd06-073` | `endless-waltz-team` |
| ST05-006 | Hyakuren | Purple | Mobile Suit Gundam IRON-BLOODED ORPHANS | `hyakuren-purple-unit` | `tekkadan-heavy` |
| ST11-001 | Char's Z'Gok | Blue | Mobile Suit Gundam | `char-s-z-gok-blue-unit` | `aquatic-assault` |
| ST11-003 | Zock | Blue | Mobile Suit Gundam | `zock-blue-unit` | `aquatic-assault` |
| ST11-007 | Gundam Leopard | Purple | After War Gundam X | `gundam-leopard-purple-unit-st11-007` | `aquatic-assault` |
| ST11-008 | Daughseat | Purple | After War Gundam X | `daughseat-purple-unit` | `aquatic-assault` |
| ST11-009 | Kapool | Purple | ∀ Gundam | `kapool-purple-unit` | `aquatic-assault`, `phantom-pain` |
| ST11-010 | Abyss Gundam | Purple | Mobile Suit Gundam SEED DESTINY | `abyss-gundam-purple-unit` | `phantom-pain` |
| ST12-006 | Unicorn Gundam 02 Banshee (Destroy Mode) | Purple | Mobile Suit Gundam Unicorn | `unicorn-gundam-02-banshee-destroy-mode-purple-unit` | `banshee-throne` |
| ST13-001 | Qubeley | Green | Mobile Suit Z Gundam | `qubeley-green-unit` | `gyan-neo-zeon` |
| ST13-006 | Gundam Aerial | Red | Mobile Suit Gundam the Witch from Mercury | `gundam-aerial-red-unit` | `aerial-rick-dias` |
| ST13-008 | Gundam Throne Zwei | Red | Mobile Suit Gundam 00 | `gundam-throne-zwei-red-unit` | `banshee-throne` |
| ST14-005 | G-Falcon DX | White | After War Gundam X | `g-falcon-dx-white-unit` | `titans-jupitris` |

### Pilots (11)

| Card | Name | Color | Series | Picture file name | Used in |
|---|---|---|---|---|---|
| GD05-082 | Andrew Waldfeld | Blue | Mobile Suit Gundam SEED DESTINY | `andrew-waldfeld-blue-pilot` | `orb-akatsuki` |
| GD05-090 | Stellar Loussier | Red | Mobile Suit Gundam SEED DESTINY | `stellar-loussier-red-pilot` | `phantom-pain` |
| GD05-092 | Auel Neider | Red | Mobile Suit Gundam SEED DESTINY | `auel-neider-red-pilot` | `phantom-pain` |
| GD05-100 | Quatre Raberba Winner | White | Mobile Suit Gundam Wing: Endless Waltz | `quatre-raberba-winner-white-pilot` | `maxter-fighters`, `endless-waltz-team` |
| GD06-092 | Neo Lorrnoke | Red | Mobile Suit Gundam SEED DESTINY | `neo-lorrnoke-red-pilot` | `phantom-pain` |
| ST04-011 | Athrun Zala | Red | Mobile Suit Gundam SEED | `athrun-zala-red-pilot` | `aerial-rick-dias` |
| ST11-011 | Char Aznable | Blue | Mobile Suit Gundam | `char-aznable-blue-pilot` | `aquatic-assault` |
| ST12-012 | Ple-Twelve | Purple | Mobile Suit Gundam Unicorn | `ple-twelve-purple-pilot` | `banshee-throne` |
| ST13-011 | Haman Karn | Green | Mobile Suit Z Gundam | `haman-karn-green-pilot` | `gyan-neo-zeon` |
| ST13-012 | Suletta Mercury | Red | Mobile Suit Gundam the Witch from Mercury | `suletta-mercury-red-pilot` | `aerial-rick-dias` |
| ST14-011 | Paptimus Scirocco | White | Mobile Suit Z Gundam | `paptimus-scirocco-white-pilot` | `titans-jupitris` |

### Commands (10)

| Card | Name | Color | Series | Picture file name | Used in |
|---|---|---|---|---|---|
| GD01-109 | The Path to Victory or Defeat | Green | Mobile Suit Gundam Wing | `the-path-to-victory-or-defeat-green-command` | `endless-waltz-team` |
| GD01-118 | Overflowing Affection | White | Mobile Suit Gundam SEED | `overflowing-affection-white-command` | `maxter-fighters`, `aerial-rick-dias`, `league-militaire`, `orb-akatsuki`, `titans-jupitris` |
| GD04-109 | Overwhelming Pressure | Red | Mobile Suit Gundam Unicorn | `overwhelming-pressure-red-command` | `aerial-rick-dias` |
| GD04-117 | Graceful Demeanor | White | ∀ Gundam | `graceful-demeanor-white-command` | `league-militaire`, `titans-jupitris` |
| GD05-105 | Exclusively Defense-Oriented Policy | Blue | Mobile Suit Gundam SEED DESTINY | `exclusively-defense-oriented-policy-blue-command` | `federation-swarm` |
| GD05-111 | Airframe Seizure | Red | Mobile Suit Gundam SEED DESTINY | `airframe-seizure-red-command` | `maxter-fighters` |
| GD05-114 | Widespread Annihilation | Purple | Mobile Suit Gundam: Char's Counterattack | `widespread-annihilation-purple-command` | `gyan-neo-zeon`, `tekkadan-heavy` |
| GD05-120 | Shining Finger | White | Mobile Fighter G Gundam | `shining-finger-white-command` | `maxter-fighters` |
| GD06-120 | Hoping for Peace | White | Mobile Suit Gundam Wing: Endless Waltz | `hoping-for-peace-white-command` | `endless-waltz-team`, `titans-jupitris` |
| ST04-012 | Striker Pack | White | Mobile Suit Gundam SEED | `striker-pack-white-command` | `aerial-rick-dias` |

### Bases (10)

| Card | Name | Color | Series | Picture file name | Used in |
|---|---|---|---|---|---|
| GD01-128 | Mining Asteroid Palau | Red | Mobile Suit Gundam Unicorn | `mining-asteroid-palau-red-base` | `maxter-fighters` |
| GD02-126 | Shuji's Hideout | Red | Mobile Suit Gundam GQuuuuuuX | `shuji-s-hideout-red-base` | `aerial-rick-dias` |
| GD02-129 | Argama | White | Mobile Suit Z Gundam | `argama-white-base` | `maxter-fighters`, `titans-jupitris` |
| GD04-121 | Reineforce Jr. | Blue | Mobile Suit V Gundam | `reineforce-jr-blue-base` | `league-militaire` |
| GD04-122 | Jaburo | Blue | Mobile Suit Gundam | `jaburo-blue-base` | `federation-swarm` |
| GD05-123 | Archangel | Blue | Mobile Suit Gundam SEED DESTINY | `archangel-blue-base` | `orb-akatsuki` |
| GD05-129 | Axis | Purple | Mobile Suit Gundam: Char's Counterattack | `axis-purple-base` | `gyan-neo-zeon`, `tekkadan-heavy` |
| ST02-016 | Corsica Base | Blue | Mobile Suit Gundam Wing | `corsica-base-blue-base` | `aquatic-assault` |
| ST04-016 | Vesalius | Red | Mobile Suit Gundam SEED | `vesalius-red-base` | `banshee-throne` |
| ST14-016 | Gryphios 2 | White | Mobile Suit Z Gundam | `gryphios-2-white-base` | `titans-jupitris` |
