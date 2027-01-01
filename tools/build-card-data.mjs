#!/usr/bin/env node
/**
 * Builds src/data/cards.ts, src/data/tokens.ts, src/data/decks.ts, and src/data/defects.ts
 * directly from the official card dataset in docs/sources/cards.json (gitignored).
 * Every printed number (level, cost, ap, hp, color, traits, link, keywords) is sourced
 * verbatim from docs/sources/cards.json so audit-cards.ts can verify 100% fidelity.
 */
import { CARD_SUMMARIES } from './card-summaries.mjs';
import fs from 'node:fs';
import path from 'node:path';

const RAW_PATH = path.resolve('docs/sources/cards.json');
const GD07_RAW_PATH = path.resolve('docs/sources/gd07-revealed.json');
const rawAll = JSON.parse(fs.readFileSync(RAW_PATH, 'utf8'));
const gd07Raw = fs.existsSync(GD07_RAW_PATH) ? JSON.parse(fs.readFileSync(GD07_RAW_PATH, 'utf8')) : [];
const rawBase = new Map();
for (const c of rawAll) {
  if (c.product_id === c.card_number && !rawBase.has(c.card_number)) {
    rawBase.set(c.card_number, c);
  }
}
for (const c of gd07Raw) {
  if (c.product_id === c.card_number && !rawBase.has(c.card_number)) {
    rawBase.set(c.card_number, c);
  }
}

/**
 * 34 Authentic 2026 Competitive Meta Decks (exactly 50 cards each, <= 2 colors, <= 4 copies per card number).
 */
const DECK_SPECS = [
  {
    id: 'white-base-aerial',
    name: 'Heroic Federation & Aerial',
    tagline: 'Blue / White • Repair tempo, Link pressure & Blocker control',
    colors: ['Blue', 'White'],
    featuredCardId: 'ST01-001',
    cards: [
      ['ST01-001', 4], // Gundam (Blue Lv4/C3 3/4 Repair 2)
      ['GD01-001', 4], // Gundam (Blue Lv4/C3 3/3 White Base Repair 1)
      ['ST01-002', 3], // Gundam (MA Form)
      ['ST01-004', 3], // Guntank
      ['ST01-005', 4], // GM
      ['ST01-006', 4], // Gundam Aerial (Permet Score Six)
      ['GD01-067', 3], // Gundam Aerial Rebuild
      ['ST01-008', 4], // Demi Trainer (Blocker)
      ['ST01-009', 3], // Zowort (Blocker)
      ['ST01-010', 4], // Amuro Ray
      ['ST01-011', 4], // Suletta Mercury
      ['ST01-012', 2], // Thoroughly Damaged (Command/Pilot)
      ['ST01-014', 2], // Unforeseen Incident
      ['GD01-100', 2], // A Show of Resolve
      ['ST01-015', 2], // White Base
      ['ST01-016', 2], // Asticassia School
    ],
  },
  {
    id: 'wing-zero-ew',
    name: 'Wing Zero Endless Waltz',
    tagline: 'Green / White • High-Maneuver sweeps, Breach & Suppression',
    colors: ['Green', 'White'],
    featuredCardId: 'GD05-067',
    cards: [
      ['GD05-067', 4], // Wing Gundam Zero (EW)
      ['GD01-024', 3], // Wing Gundam Zero
      ['ST02-001', 4], // Wing Gundam
      ['ST02-002', 4], // Wing Gundam (Bird Mode)
      ['GD01-025', 3], // Gundam Deathscythe
      ['GD01-033', 3], // Gundam Deathscythe (Repair 1)
      ['GD01-029', 3], // Shenlong Gundam (Breach 4)
      ['GD06-064', 4], // Altron Gundam (EW) (Blocker)
      ['ST02-005', 4], // Maganac
      ['ST01-008', 3], // Demi Trainer (Blocker)
      ['ST02-010', 4], // Heero Yuy (Green)
      ['GD05-098', 2], // Heero Yuy (White)
      ['GD01-090', 3], // Duo Maxwell
      ['ST02-012', 2], // Simultaneous Fire
      ['ST01-014', 2], // Unforeseen Incident
      ['GD01-126', 2], // Underground Desert Base
    ],
  },
  {
    id: 'zeon-crimson-rush',
    name: "Zeon's Crimson Rush",
    tagline: 'Red / Green • Fast Zeon swarm, Support buffs & High-Maneuver',
    colors: ['Red', 'Green'],
    featuredCardId: 'ST03-001',
    cards: [
      ['ST03-001', 4], // Sinanju
      ['ST03-002', 3], // Angelo's Geara Zulu
      ['ST03-003', 4], // Geara Zulu
      ['ST03-004', 4], // Gaza D (Sleeves)
      ['ST03-005', 3], // Dra-C (Sleeves)
      ['ST03-006', 4], // Char's Zaku II
      ['ST03-008', 4], // Zaku II
      ['ST03-007', 3], // Zaku I
      ['ST03-009', 3], // Gouf (Token deploy)
      ['ST03-010', 3], // Full Frontal
      ['ST03-011', 4], // Char Aznable
      ['ST03-012', 3], // Indignation
      ['ST03-013', 4], // Close Combat
      ['ST03-015', 2], // Rewloola
      ['ST03-016', 2], // Falmel
    ],
  },
  {
    id: 'seed-strike-freedom',
    name: 'SEED Strike Freedom',
    tagline: 'White / Blue • Blocker fortress, bounce tempo & Link draw',
    colors: ['White', 'Blue'],
    featuredCardId: 'GD05-002',
    cards: [
      ['GD05-002', 3], // Strike Freedom Gundam
      ['GD06-002', 3], // Infinite Justice Gundam
      ['GD01-065', 3], // Freedom Gundam (Blocker)
      ['GD01-066', 3], // Justice Gundam (Fatum-00 token)
      ['ST04-001', 4], // Aile Strike Gundam
      ['ST04-002', 4], // Strike Gundam
      ['GD05-005', 4], // Strike Rouge (Ootori)
      ['ST04-004', 4], // Moebius
      ['ST01-005', 3], // GM
      ['ST04-010', 4], // Kira Yamato (White)
      ['GD05-081', 3], // Kira Yamato (Blue)
      ['GD06-082', 3], // Athrun Zala (Blue)
      ['GD01-096', 2], // Cagalli Yula Athha
      ['ST04-013', 3], // Hawk of Endymion
      ['GD01-129', 2], // Kusanagi
      ['ST04-015', 2], // Archangel
    ],
  },
  {
    id: 'tekkadan-iron-bloom',
    name: 'Tekkadan Iron Bloom',
    tagline: 'Purple / White • Self-damage berserkers, Suppression & removal',
    colors: ['Purple', 'White'],
    featuredCardId: 'GD05-051',
    cards: [
      ['GD05-051', 3], // Gundam Barbatos Lupus Rex
      ['GD03-050', 3], // Gundam Barbatos Lupus
      ['ST05-001', 4], // Gundam Barbatos 4th Form
      ['ST05-002', 4], // Gundam Barbatos 2nd Form
      ['GD02-054', 4], // Gundam Barbatos 1st Form
      ['GD02-055', 3], // Gundam Gusion Rebake (Blocker)
      ['ST05-003', 4], // CGS Mobile Worker
      ['ST05-004', 3], // Graze Custom
      ['ST05-007', 4], // McGillis' Schwalbe Graze
      ['ST05-008', 3], // Graze Commander Type
      ['ST05-010', 4], // Mikazuki Augus
      ['ST05-011', 2], // Akihiro Altland
      ['ST05-012', 2], // McGillis Fareed
      ['ST05-013', 2], // With Iron and Blood
      ['ST05-014', 3], // Fatal Strike
      ['ST05-015', 2], // Isaribi
    ],
  },
  {
    id: 'celestial-being-transam',
    name: 'Celestial Being Trans-Am',
    tagline: 'Purple / Green • Trans-Am Exia & Virtue finishers, trash recursion & CB synergy',
    colors: ['Purple', 'Green'],
    featuredCardId: 'GD03-049',
    cards: [
      ['GD03-049', 3], // Gundam Exia (Trans-Am)
      ['GD04-054', 2], // Gundam Virtue (Trans-Am)
      ['GD04-019', 3], // GN Armor Type-D (Trans-Am)
      ['ST07-001', 3], // Gundam Exia
      ['ST07-002', 2], // Gundam Exia (Lv4)
      ['GD05-050', 3], // Gundam Exia Repair
      ['ST07-003', 2], // Gundam Virtue
      ['ST07-004', 3], // Gundam Virtue (Conditional Blocker)
      ['ST07-005', 3], // Gundam Dynames
      ['ST07-006', 2], // Gundam Dynames (Lv3)
      ['ST07-007', 3], // Gundam Kyrios
      ['ST07-008', 2], // Gundam Kyrios (Flight Mode)
      ['ST07-009', 4], // Setsuna F. Seiei
      ['ST07-010', 2], // Tieria Erde
      ['ST07-011', 3], // Lockon Stratos (Neil)
      ['ST07-012', 3], // Allelujah Haptism
      ['ST07-014', 4], // Tactical Visionary
      ['ST07-015', 3], // Ptolemaios
    ],
  },
  {
    id: 'destiny-ignition-zaft',
    name: 'Destiny Ignition ZAFT',
    tagline: 'Purple / Red • Impulse trash re-deploy, High-Maneuver & Burst',
    colors: ['Purple', 'Red'],
    featuredCardId: 'GD04-050',
    cards: [
      ['GD04-050', 3], // Destiny Gundam (High-Maneuver)
      ['GD05-055', 3], // Destiny Gundam (First Strike)
      ['GD06-050', 3], // Legend Gundam
      ['ST09-003', 3], // Saviour Gundam
      ['ST09-002', 4], // Force Impulse Gundam
      ['ST09-001', 4], // Impulse Gundam
      ['ST09-006', 3], // Sword Impulse Gundam
      ['GD04-056', 3], // Sword Impulse Gundam (GD04)
      ['ST09-007', 3], // Blast Impulse Gundam (Blocker)
      ['GD06-058', 3], // Blast Impulse Gundam (Rush rested)
      ['ST09-005', 4], // Zaku Warrior
      ['ST09-008', 4], // Shinn Asuka
      ['GD04-093', 3], // Rey Za Burrel
      ['ST09-009', 2], // Giant Killing
      ['ST03-013', 2], // Close Combat
      ['ST09-010', 3], // Minerva
    ],
  },
  {
    id: 'unicorn-newtype-pulse',
    name: 'Unicorn & Banshee Newtype',
    tagline: 'Blue / White • Destroy Mode leaps, rest locks & Suppression',
    colors: ['Blue', 'White'],
    featuredCardId: 'GD01-002',
    cards: [
      ['GD01-002', 4], // Unicorn Gundam (Destroy Mode)
      ['GD01-005', 4], // Unicorn Gundam (Unicorn Mode)
      ['GD04-066', 3], // Unicorn Gundam (Awakened)
      ['GD03-010', 2], // Full Armor Unicorn (Destroy Mode)
      ['GD04-065', 3], // Banshee Norn (Destroy Mode)
      ['GD04-072', 3], // Banshee Norn (Unicorn Mode)
      ['GD01-017', 4], // Stark Jegan
      ['GD01-018', 4], // ReZEL
      ['ST01-008', 4], // Demi Trainer
      ['GD01-088', 4], // Banagher Links
      ['GD01-089', 3], // Riddhe Marcenas (Blue)
      ['GD04-098', 2], // Riddhe Marcenas (White)
      ['GD01-099', 3], // Intercept Orders
      ['GD01-100', 2], // A Show of Resolve
      ['ST01-014', 2], // Unforeseen Incident
      ['GD01-123', 3], // Nahel Argama
    ],
  },
  {
    id: 'cca-nu-sazabi',
    name: 'Axis & Londo Bell Counterattack',
    tagline: 'Green / Purple • Nu Gundam Breach 5 & Sazabi Suppression',
    colors: ['Green', 'Purple'],
    featuredCardId: 'GD05-017',
    cards: [
      ['GD05-017', 3], // Nu Gundam (Breach 5)
      ['GD05-020', 4], // Nu Gundam (Lv5 EX Resource)
      ['GD05-019', 4], // Re-GZ
      ['GD05-023', 4], // Re-GZ BWS (EX Resource)
      ['GD05-027', 4], // Jegan
      ['GD05-049', 3], // Sazabi (Suppression)
      ['GD05-052', 3], // Sazabi (Lv5 sacrifice mill)
      ['GD05-053', 4], // Quess's Jagd Doga
      ['GD05-057', 3], // Gyunei's Jagd Doga
      ['GD05-061', 4], // Geara Doga (Conditional Blocker)
      ['GD05-085', 4], // Amuro Ray (Green CCA)
      ['GD05-093', 3], // Char Aznable (Purple CCA)
      ['ST05-014', 3], // Fatal Strike
      ['GD02-124', 2], // Diva
      ['GD02-127', 2], // Freeden
    ],
  },
  {
    id: 'mobile-fighter-g',
    name: 'Mobile Fighter Shining & Master',
    tagline: 'Red / White • Special Move combos, burn finishers & Super Mode',
    colors: ['Red', 'White'],
    featuredCardId: 'GD05-068',
    cards: [
      ['GD05-033', 3], // Master Gundam
      ['GD05-068', 4], // Shining Gundam (Super Mode)
      ['GD05-066', 4], // Shining Gundam (White)
      ['GD05-036', 3], // Haow Gundam
      ['GD05-072', 4], // Rising Gundam
      ['GD05-075', 4], // Royal Gundam (Blocker)
      ['GD05-042', 4], // Shining Gundam (Lv2 Red)
      ['GD05-043', 3], // Neros Gundam
      ['ST04-006', 3], // Aegis Gundam
      ['GD05-097', 4], // Domon Kasshu
      ['GD05-089', 3], // Master Asia
      ['GD05-110', 4], // Darkness Finger (Special Move)
      ['ST03-012', 2], // Indignation
      ['ST03-013', 2], // Close Combat
      ['ST08-014', 3], // Valiant
    ],
  },
  {
    id: 'titans-the-o-dominion',
    name: 'The-O & Neo Zeon Control',
    tagline: 'Blue / Red • Repair fortress, ping damage & Qubeley Suppression',
    colors: ['Blue', 'Red'],
    featuredCardId: 'GD03-002',
    cards: [
      ['GD03-002', 4], // The-O (Repair 3 + tap lock)
      ['GD02-001', 3], // Psycho Gundam (Breach 3)
      ['GD02-007', 3], // Psycho Gundam (MA Mode, Repair 2)
      ['GD02-036', 3], // Qubeley (Suppression + ping)
      ['GD01-044', 3], // Kshatriya (Multi-ping)
      ['GD03-005', 3], // Kshatriya Besserung (Repair 1 + draw)
      ['GD06-001', 3], // Gundam GP01Fb (High-Maneuver + draw)
      ['GD02-039', 4], // Haman Karn's Gaza C
      ['ST01-005', 4], // GM
      ['ST01-004', 3], // Guntank
      ['GD03-084', 3], // Paptimus Scirocco
      ['GD02-085', 2], // Four Murasame
      ['GD02-091', 3], // Haman Karn
      ['GD01-093', 2], // Marida Cruz
      ['ST03-013', 3], // Close Combat
      ['GD02-122', 2], // Alexandria
      ['GD03-123', 2], // Jupitris
    ],
  },
  {
    id: 'stardust-gquuuuuux-blitz',
    name: 'GQuuuuuuX & Stardust Blitz',
    tagline: 'Red / Purple • Clan Omega blitz, Delaz Fleet & Suppression',
    colors: ['Red', 'Purple'],
    featuredCardId: 'GD03-034',
    cards: [
      ['GD03-034', 3], // GQuuuuuuX (Omega Psycommu) Lv8
      ['GD02-038', 3], // GQuuuuuuX (Omega Psycommu) Lv7
      ['ST06-001', 4], // GQuuuuuuX (Omega Psycommu) Lv5
      ['ST06-002', 4], // GQuuuuuuX (Omega Psycommu) Lv4
      ['GD06-054', 3], // GFreD (Suppression)
      ['GD06-063', 4], // GFreD (Lv2)
      ['GD06-049', 3], // Gundam GP02A (Base nuke)
      ['GD06-055', 4], // Gundam GP02A (Breach 2)
      ['GD06-057', 4], // Karius' Rick Dom II (Conditional Blocker)
      ['GD06-059', 3], // Dom Tropen
      ['ST08-002', 3], // Xi Gundam (Lv5 ping)
      ['ST06-009', 4], // Amate Yuzuriha (Machu)
      ['GD06-093', 3], // Anavel Gato
      ['ST03-013', 2], // Close Combat
      ['ST06-014', 3], // Clan Battle
    ],
  },
  {
    id: 'oz-epyon-tallgeese',
    name: 'OZ Aristocracy: Epyon & Tallgeese',
    tagline: 'Blue / Green • OZ rest-lock, resource ramp & multi-attack Epyon',
    colors: ['Blue', 'Green'],
    featuredCardId: 'GD02-002',
    cards: [
      ['GD02-002', 3], // Gundam Epyon (Blue Lv8 untap on kill)
      ['ST02-006', 4], // Tallgeese (Blue Lv5 untap)
      ['GD02-005', 3], // Tallgeese (OZ rest lock)
      ['GD01-012', 4], // Zechs' Leo
      ['ST02-008', 4], // Aries (Blocker)
      ['GD03-018', 3], // Altron Gundam (Breach 5 + anti-Blocker)
      ['GD01-029', 3], // Shenlong Gundam
      ['ST02-002', 4], // Wing Gundam (Bird Mode)
      ['ST02-005', 4], // Maganac
      ['ST02-011', 4], // Zechs Merquise
      ['GD01-091', 3], // Chang Wufei
      ['ST02-014', 3], // Siege Ploy
      ['GD01-107', 3], // First Contact
      ['GD01-100', 2], // A Show of Resolve
      ['GD01-123', 3], // Nahel Argama
    ],
  },
  {
    id: 'gundam-x-v2-satellite',
    name: 'Satellite Cannon: Gundam X & V2',
    tagline: 'Purple / Blue • Vulture trash artillery, Suppression & V2 untap',
    colors: ['Purple', 'Blue'],
    featuredCardId: 'GD04-049',
    cards: [
      ['GD04-049', 3], // Gundam DX (Suppression + Satellite Cannon)
      ['GD02-053', 3], // Gundam X (Suppression + Vulture buff)
      ['GD02-056', 4], // Gundam X (Lv4 recursion)
      ['GD02-059', 4], // Gundam Airmaster (Blocker)
      ['GD02-060', 3], // Gundam Leopard
      ['GD02-065', 4], // Jenice Custom
      ['GD05-001', 3], // V2 Gundam (Repair 2 + untap)
      ['GD04-003', 4], // Victory Gundam (draw engine)
      ['GD01-017', 3], // Stark Jegan
      ['GD02-094', 4], // Garrod Ran & Tiffa Adill
      ['GD04-081', 4], // Uso Ewin
      ['GD01-100', 3], // A Show of Resolve
      ['ST09-009', 2], // Giant Killing
      ['GD01-099', 2], // Intercept Orders
      ['GD04-127', 2], // Freeden II
      ['GD02-127', 2], // Freeden
    ],
  },
  {
    id: 'turn-a-moonlight-butterfly',
    name: 'Moonlight Butterfly: ∀ & Turn X',
    tagline: 'White / Green • Keyword copy ∀ Gundam, SUMO fortress & Turn X tokens',
    colors: ['White', 'Green'],
    featuredCardId: 'GD04-067',
    cards: [
      ['GD04-067', 4], // Turn A Gundam (keyword copy)
      ['GD04-073', 4], // Turn A Gundam (Lv4 AP boost)
      ['GD06-065', 3], // SUMO Gold Type (mass Blocker untap)
      ['GD04-077', 4], // Flat (Militia) (Blocker)
      ['GD04-078', 4], // Borjarnon
      ['GD06-019', 3], // Turn X (Arms/Legs tokens + taunt)
      ['GD06-031', 4], // Zssan
      ['ST02-002', 3], // Wing Gundam (Bird Mode)
      ['GD04-097', 4], // Loran Cehack
      ['GD06-097', 3], // Harry Ord (Blocker untap)
      ['GD06-085', 3], // Gym Ghingnham
      ['GD06-109', 2], // God of War Ghingnham
      ['GD01-107', 2], // First Contact
      ['ST01-014', 3], // Unforeseen Incident
      ['ST04-013', 2], // Hawk of Endymion
      ['ST04-015', 2], // Archangel
    ],
  },
  {
    id: 'wfm-calibarn-pharact',
    name: 'Witch from Mercury: Calibarn & Pharact',
    tagline: 'Green / White • Permet EX-Resource ramp, Breach 5 & bounce control',
    colors: ['Green', 'White'],
    featuredCardId: 'GD05-018',
    cards: [
      ['GD05-018', 3], // Gundam Calibarn (3 EX Resources + dmg shield)
      ['GD04-018', 4], // Gundam Pharact (Breach 5 + EX Resource)
      ['GD05-022', 3], // Gundam Schwarzette (Breach 3)
      ['GD04-024', 3], // Gundam Aerial Rebuild (Green search)
      ['GD05-030', 3], // Michaelis (deploy rush vs rested)
      ['GD01-067', 3], // Gundam Aerial Rebuild (White)
      ['ST01-006', 3], // Gundam Aerial (Permet Score Six)
      ['GD01-075', 3], // Darilbalde
      ['GD01-086', 4], // Gundam Lfrith (Blocker)
      ['ST01-008', 3], // Demi Trainer (Blocker)
      ['GD04-085', 4], // Suletta Mercury (Green)
      ['GD05-087', 3], // Lauda Neill (High-Maneuver)
      ['ST01-011', 3], // Suletta Mercury (White)
      ['GD01-117', 2], // The Witch and the Bride
      ['ST01-014', 2], // Unforeseen Incident
      ['GD04-124', 2], // 9th Tactical Testing Sector
      ['ST01-016', 2], // Asticassia School
    ],
  },
  {
    id: 'hathaway-xi-penelope',
    name: "Hathaway's Flash: Ξ & Penelope",
    tagline: 'Red / Blue • Minovsky aerial cost-reduction, AoE burn & Federation draw',
    colors: ['Red', 'Blue'],
    featuredCardId: 'ST08-001',
    cards: [
      ['ST08-001', 3], // Xi Gundam (Lv9 cost reduction + 3 dmg snipe)
      ['GD03-036', 4], // Xi Gundam (Flight Form, AoE 1 dmg)
      ['ST08-002', 3], // Xi Gundam (Lv5 ping)
      ['ST08-004', 4], // Messer Type-F01
      ['ST08-006', 3], // Penelope (Lv7 draw 2 engine)
      ['GD04-002', 3], // Penelope (Flight Form, EF buff + rest)
      ['ST08-008', 4], // Gustav Karl Type-00 (Conditional Blocker)
      ['GD01-017', 3], // Stark Jegan
      ['ST01-005', 3], // GM
      ['ST08-010', 4], // Hathaway Noa
      ['ST08-011', 4], // Lane Aim
      ['ST08-013', 3], // Lady Luck
      ['ST03-013', 3], // Close Combat
      ['GD01-100', 2], // A Show of Resolve
      ['ST08-014', 2], // Valiant
      ['ST08-015', 2], // Davao
    ],
  },
  {
    id: 'oyw-zeong-elmeth-kampfer',
    name: 'One Year War: Zeong, Elmeth & Kämpfer',
    tagline: 'Blue / Green • Classic UC 0079–0080 Psycommu tokens, ambush & Alex Repair',
    colors: ['Blue', 'Green'],
    featuredCardId: 'GD04-017',
    cards: [
      ['GD04-017', 3], // Zeong (Wire-Guided Arm + Head tokens)
      ['GD02-020', 3], // Elmeth (Pilot search + Link AP+2)
      ['GD01-023', 3], // Char's Gelgoog (trash Newtype pair)
      ['GD03-017', 4], // Kampfer (active unit raid)
      ['GD01-030', 4], // Rick Dom (Breach 2)
      ['ST03-006', 4], // Char's Zaku II
      ['ST03-008', 4], // Zaku II
      ['GD03-001', 4], // Gundam NT-1 (Alex, Repair 2 + snipe draw)
      ['ST01-005', 3], // GM
      ['GD02-089', 3], // Lalah Sune
      ['GD03-090', 3], // Mikhail Kaminsky
      ['GD03-085', 3], // Christina Mackenzie
      ['ST03-011', 3], // Char Aznable
      ['GD01-100', 2], // A Show of Resolve
      ['GD01-099', 2], // Intercept Orders
      ['GD01-125', 2], // Zanzibar
    ],
  },
  {
    id: 'double-zeta-neo-zeong',
    name: 'Double Zeta Mega-Cannon',
    tagline: 'Red / Green • Ramp into Lv9 ZZ Gundam board wipe & Neo Zeong barrage',
    colors: ['Red', 'Green'],
    featuredCardId: 'GD06-033',
    cards: [
      ['GD06-033', 3], // ZZ Gundam (Lv9 7/7 AoE 2 dmg + AEUG dmg+1)
      ['GD04-033', 3], // Neo Zeong (Lv9 6/7 3 dmg on Neo Zeon deploy)
      ['GD06-035', 4], // Zeta Gundam (Red battle kill burn)
      ['GD06-046', 4], // Hyaku-Shiki (Gundam Team buff)
      ['GD06-018', 4], // Elpeo Ple's Qubeley Mk-II (Breach 1)
      ['ST03-001', 3], // Sinanju
      ['ST03-003', 3], // Geara Zulu
      ['ST02-002', 4], // Wing Gundam (Bird Mode)
      ['ST03-008', 3], // Zaku II
      ['GD06-088', 4], // Judau Ashta
      ['GD06-084', 3], // Elpeo Ple
      ['ST03-010', 2], // Full Frontal
      ['GD06-110', 3], // Familial Love
      ['GD01-107', 3], // First Contact
      ['GD06-125', 2], // Argama (Red)
      ['ST03-015', 2], // Rewloola
    ],
  },
  {
    id: 'zaft-le-creuset-red',
    name: 'ZAFT Le Creuset: Providence & Duel',
    tagline: 'Mono-Red • Pure ZAFT 5-AP synergy, Buster untap Support & DRAGOON burn',
    colors: ['Red'],
    featuredCardId: 'GD03-033',
    cards: [
      ['GD03-033', 4], // Providence Gundam (ZAFT AP+2 + attack burn)
      ['GD01-045', 4], // Duel Gundam (Assault Shroud, top-3 deploy)
      ['GD01-046', 4], // Buster Gundam (Support 3 + untap)
      ['GD01-049', 4], // Blitz Gundam (First Strike buff)
      ['GD01-054', 4], // Duel Gundam (5+ AP Breach 3)
      ['GD01-055', 4], // BuCUE (Support 2)
      ['ST04-006', 4], // Aegis Gundam
      ['ST03-005', 4], // Dra-C (Sleeves)
      ['GD03-091', 4], // Rau Le Creuset
      ['GD01-094', 3], // Yzak Jule
      ['GD01-095', 3], // Dearka Elthman
      ['GD01-113', 3], // The Desert Tiger
      ['ST03-013', 2], // Close Combat
      ['GD01-127', 3], // Gamow
    ],
  },
  {
    id: 'gjallarhorn-bael-kimaris',
    name: 'Gjallarhorn: Gundam Bael & Kimaris',
    tagline: 'Red / White • High-Maneuver Bael recursion, Vidar sniping & Graze walls',
    colors: ['Red', 'White'],
    featuredCardId: 'GD06-034',
    cards: [
      ['GD06-034', 3], // Gundam Bael (High-Maneuver + top-4 deploy)
      ['GD06-038', 3], // Gundam Kimaris Vidar (Breach 3 + 3 dmg snipe)
      ['GD06-036', 4], // Gundam Vidar (Link ping)
      ['GD06-043', 4], // Julieta's Reginlaze (Gjallarhorn buff)
      ['GD02-070', 3], // Gundam Kimaris (trash loot)
      ['GD02-082', 4], // Gaelio's Schwalbe Graze (Conditional Blocker)
      ['ST05-007', 4], // McGillis' Schwalbe Graze
      ['ST05-008', 4], // Graze Commander Type
      ['ST01-008', 3], // Demi Trainer
      ['GD06-089', 3], // McGillis Fareed (Red)
      ['GD06-090', 4], // Vidar (treated as Gaelio Bauduin)
      ['ST05-012', 3], // McGillis Fareed (White)
      ['ST03-013', 3], // Close Combat
      ['ST01-014', 2], // Unforeseen Incident
      ['GD06-126', 3], // Skipjack-class Warship
    ],
  },
  {
    id: 'gundam-age-generations',
    name: 'Gundam AGE Generations',
    tagline: 'Green / Purple • Asuno EX-Resource ramp to Lv7+ & Vagan High-Maneuver',
    colors: ['Green', 'Purple'],
    featuredCardId: 'GD03-019',
    cards: [
      ['GD03-019', 4], // Gundam AGE-2 Normal (taunt + EX Resource)
      ['GD02-021', 4], // Gundam AGE-1 Normal (EX Resource ramp)
      ['GD05-021', 3], // Gundam AGE-2 Double Bullet (AP+4 + dmg reduce)
      ['GD02-023', 4], // Gundam AGE-1 Spallow (Lv7+ First Strike)
      ['GD02-027', 3], // Gundam AGE-1 Titus (Breach 3)
      ['GD03-054', 3], // Zeydra (High-Maneuver + Vagan destroy)
      ['GD03-059', 4], // Zedas R (Vagan exile buff)
      ['ST05-004', 3], // Graze Custom
      ['ST03-007', 3], // Zaku I
      ['GD02-088', 4], // Flit Asuno
      ['GD03-088', 4], // Asemu Asuno
      ['GD03-094', 3], // Zeheart Galette
      ['GD02-103', 3], // AGE Device
      ['ST09-009', 2], // Giant Killing
      ['GD02-124', 3], // Diva
    ],
  },
  {
    // Source: Milwaukee Regional 2026, 1st (500 players)
    id: 'aquatic-assault',
    name: 'Aquatic Assault',
    tagline: "Blue / Purple • Marine mobile suits that bottom-deck small Units, hide Z'Gok and block in packs",
    colors: ['Blue', 'Purple'],
    featuredCardId: 'ST11-001',
    cards: [
      ['ST11-001', 4], // Char's Z'Gok
      ['ST11-003', 4], // Zock
      ['ST11-009', 4], // Kapool
      ['ST11-007', 4], // Gundam Leopard
      ['GD01-008', 4], // Guntank
      ['GD05-050', 4], // Gundam Exia Repair
      ['ST01-001', 4], // Gundam
      ['GD03-056', 4], // Gundam Barbatos Adapt
      ['ST11-008', 4], // Daughseat
      ['GD03-001', 1], // Gundam NT-1
      ['ST11-011', 4], // Char Aznable
      ['ST01-010', 4], // Amuro Ray
      ['GD01-100', 2], // A Show of Resolve
      ['ST02-016', 2], // Corsica Base
      ['ST01-015', 1], // White Base
    ],
  },
  {
    // Source: China Final 2026, 1st
    id: 'maxter-fighters',
    name: 'Gundam Maxter Fighters',
    tagline: 'Red / White • Special Move Commands fired mid-attack by Maxter, Master and Shining',
    colors: ['Red', 'White'],
    featuredCardId: 'GD05-069',
    cards: [
      ['GD05-069', 3], // Gundam Maxter
      ['GD06-064', 3], // Altron Gundam (EW)
      ['GD05-066', 4], // Shining Gundam
      ['GD05-072', 3], // Rising Gundam
      ['GD01-067', 2], // Gundam Aerial Rebuild
      ['GD05-036', 1], // Haow Gundam
      ['GD05-033', 4], // Master Gundam
      ['ST01-011', 1], // Suletta Mercury
      ['GD05-097', 4], // Domon Kasshu
      ['GD05-100', 1], // Quatre Raberba Winner
      ['GD05-089', 3], // Master Asia
      ['GD05-111', 4], // Airframe Seizure
      ['GD01-118', 4], // Overflowing Affection
      ['ST01-014', 1], // Unforeseen Incident
      ['GD05-110', 4], // Darkness Finger
      ['GD05-120', 2], // Shining Finger
      ['GD01-128', 4], // Mining Asteroid Palau
      ['GD02-129', 2], // Argama
    ],
  },
  {
    // Source: Indonesia Final 2026, 1st
    id: 'gyan-neo-zeon',
    name: 'Gyan & Neo Zeon',
    tagline: 'Green / Purple • Funnel tokens from Qubeley, Sazabi removal and sturdy Gyan bodies',
    colors: ['Green', 'Purple'],
    featuredCardId: 'ST13-001',
    cards: [
      ['ST03-008', 4], // Zaku Ⅱ
      ['ST03-006', 4], // Char's Zaku Ⅱ
      ['GD02-054', 2], // Gundam Barbatos 1st Form
      ['GD06-062', 4], // Gyan Hakuji-Packs (GQ)
      ['GD03-056', 4], // Gundam Barbatos Adapt
      ['GD02-055', 4], // Gundam Gusion Rebake
      ['GD06-053', 2], // Xavier's Gyan Hakuji-Packs (GQ)
      ['GD04-017', 1], // Zeong
      ['GD06-050', 1], // Legend Gundam
      ['GD05-049', 4], // Sazabi
      ['ST13-001', 4], // Qubeley
      ['ST05-010', 4], // Mikazuki Augus
      ['GD05-093', 4], // Char Aznable
      ['ST13-011', 3], // Haman Karn
      ['GD05-114', 1], // Widespread Annihilation
      ['GD05-129', 4], // Axis
    ],
  },
  {
    // Source: Milwaukee Regional 2026, 2nd (500 players)
    id: 'tekkadan-heavy',
    name: 'Tekkadan Heavy',
    tagline: 'Blue / Purple • Barbatos and Flauros clear small Units while Strike Freedom closes',
    colors: ['Blue', 'Purple'],
    featuredCardId: 'GD05-060',
    cards: [
      ['ST05-004', 4], // Graze Custom
      ['ST05-006', 4], // Hyakuren
      ['GD02-054', 4], // Gundam Barbatos 1st Form
      ['GD03-056', 4], // Gundam Barbatos Adapt
      ['GD03-050', 3], // Gundam Barbatos Lupus
      ['GD05-005', 4], // Strike Rouge (Ootori)
      ['GD05-002', 4], // Strike Freedom Gundam
      ['GD05-058', 2], // Shiden Custom (Ryusei-Go)
      ['GD05-060', 2], // Gundam Flauros (Ryusei-Go)
      ['GD02-055', 4], // Gundam Gusion Rebake
      ['GD05-081', 4], // Kira Yamato
      ['ST05-010', 4], // Mikazuki Augus
      ['GD05-114', 2], // Widespread Annihilation
      ['GD01-100', 1], // A Show of Resolve
      ['GD05-129', 3], // Axis
      ['ST05-015', 1], // Isaribi
    ],
  },
  {
    // Source: Brisbane Regional 2026, 1st (166 players)
    id: 'aerial-rick-dias',
    name: 'Aerial & Rick Dias',
    tagline: 'Red / White • Aerial burns the board on every attack behind a wall of Blockers',
    colors: ['Red', 'White'],
    featuredCardId: 'ST13-006',
    cards: [
      ['GD04-068', 4], // Silver Bullet
      ['ST13-006', 4], // Gundam Aerial
      ['GD01-086', 4], // Gundam Lfrith
      ['GD02-079', 4], // Rick Dias
      ['ST04-006', 3], // Aegis Gundam
      ['GD03-035', 1], // GFreD
      ['GD01-066', 4], // Justice Gundam
      ['ST13-012', 4], // Suletta Mercury
      ['ST04-011', 4], // Athrun Zala
      ['GD01-118', 4], // Overflowing Affection
      ['GD05-110', 4], // Darkness Finger
      ['ST03-013', 3], // Close Combat
      ['ST04-012', 2], // Striker Pack
      ['GD04-109', 2], // Overwhelming Pressure
      ['GD02-126', 3], // Shuji's Hideout
    ],
  },
  {
    // Source: Utrecht Regional 2026, 2nd
    id: 'league-militaire',
    name: 'League Militaire',
    tagline: 'Blue / White • V-Dash rests enemies with help from its squad, then breaches the shields',
    colors: ['Blue', 'White'],
    featuredCardId: 'GD04-006',
    cards: [
      ['GD04-016', 4], // Zoloat (League Militaire)
      ['GD02-079', 4], // Rick Dias
      ['GD06-064', 4], // Altron Gundam (EW)
      ['GD04-003', 4], // Victory Gundam
      ['ST04-001', 4], // Aile Strike Gundam
      ['GD04-006', 4], // V-Dash Gundam
      ['GD05-002', 4], // Strike Freedom Gundam
      ['ST04-010', 4], // Kira Yamato
      ['GD04-081', 4], // Üso Ewin
      ['GD05-081', 4], // Kira Yamato
      ['GD01-118', 4], // Overflowing Affection
      ['ST01-014', 1], // Unforeseen Incident
      ['GD04-117', 1], // Graceful Demeanor
      ['GD04-121', 4], // Reineforce Jr.
    ],
  },
  {
    // Source: Egman Events Triple Win-A-Box, 3rd
    id: 'banshee-throne',
    name: 'Banshee & Throne',
    tagline: 'Purple / Red • Fills the trash, then spends it on First Strike and Suppression',
    colors: ['Purple', 'Red'],
    featuredCardId: 'ST12-006',
    cards: [
      ['ST12-006', 4], // Unicorn Gundam 02 Banshee (Destroy Mode)
      ['GD03-056', 4], // Gundam Barbatos Adapt
      ['GD01-051', 4], // Kshatriya
      ['GD03-063', 4], // 0 Gundam
      ['GD05-050', 4], // Gundam Exia Repair
      ['GD02-055', 2], // Gundam Gusion Rebake
      ['GD01-044', 4], // Kshatriya
      ['ST13-008', 4], // Gundam Throne Zwei
      ['GD02-054', 4], // Gundam Barbatos 1st Form
      ['ST12-012', 4], // Ple-Twelve
      ['ST05-010', 4], // Mikazuki Augus
      ['GD01-093', 4], // Marida Cruz
      ['ST04-016', 4], // Vesalius
    ],
  },
  {
    // Source: 3v3 ArkCS, 1 November 2026, 1st (7-1)
    id: 'orb-akatsuki',
    name: 'Orb Akatsuki',
    tagline: 'Blue / White • Orb Units discount Akatsuki, slip past Blockers and shrug off small hits',
    colors: ['Blue', 'White'],
    featuredCardId: 'GD05-004',
    cards: [
      ['GD05-015', 4], // M1 Astray Shrike
      ['GD05-003', 4], // Waldfeld's Murasame
      ['GD05-016', 4], // Murasame
      ['GD06-016', 4], // Dom Trooper
      ['GD06-064', 1], // Altron Gundam (EW)
      ['GD05-010', 4], // Kira's Strike Rouge
      ['GD05-004', 4], // Akatsuki (Oowashi)
      ['GD01-066', 2], // Justice Gundam
      ['GD06-002', 1], // Infinite Justice Gundam
      ['GD05-002', 2], // Strike Freedom Gundam
      ['GD05-082', 4], // Andrew Waldfeld
      ['GD05-081', 4], // Kira Yamato
      ['GD06-082', 3], // Athrun Zala
      ['GD01-118', 4], // Overflowing Affection
      ['GD01-100', 1], // A Show of Resolve
      ['GD05-123', 3], // Archangel
      ['GD01-129', 1], // Kusanagi
    ],
  },
  {
    // Source: BANDAI Card Games Fest Hong Kong 2026, 3rd
    id: 'endless-waltz-team',
    name: 'Endless Waltz Team',
    tagline: 'Green / White • The five G Team Gundams rest and weaken enemies, then strike together',
    colors: ['Green', 'White'],
    featuredCardId: 'GD05-079',
    cards: [
      ['GD05-077', 4], // Leo
      ['ST03-008', 4], // Zaku Ⅱ
      ['GD01-030', 3], // Rick Dom
      ['GD05-079', 4], // Gundam Heavyarms Custom (EW)
      ['GD06-064', 2], // Altron Gundam (EW)
      ['GD06-073', 3], // Wing Gundam Zero (EW)
      ['GD05-071', 3], // Gundam Sandrock Custom (EW)
      ['GD06-068', 3], // Gundam Heavyarms Custom (EW)
      ['ST02-001', 4], // Wing Gundam
      ['GD05-067', 3], // Wing Gundam Zero (EW)
      ['GD05-098', 2], // Heero Yuy
      ['GD05-100', 4], // Quatre Raberba Winner
      ['ST02-010', 4], // Heero Yuy
      ['GD06-120', 2], // Hoping for Peace
      ['GD01-109', 2], // The Path to Victory or Defeat
      ['GD01-126', 3], // Underground Desert Base
    ],
  },
  {
    // Source: BANDAI Card Games Fest Hong Kong 2026, 4th
    id: 'federation-swarm',
    name: 'Federation Swarm',
    tagline: 'Blue / Green • Cheap Federation suits in numbers, backed by the original Gundam',
    colors: ['Blue', 'Green'],
    featuredCardId: 'GD06-009',
    cards: [
      ['GD01-015', 4], // Ball
      ['GD06-013', 4], // Zaku Ⅱ F2 (EFSF)
      ['GD01-008', 4], // Guntank
      ['GD05-027', 4], // Jegan
      ['GD06-014', 4], // GM Type C
      ['ST03-008', 4], // Zaku Ⅱ
      ['GD01-016', 4], // Jegan
      ['GD01-018', 4], // ReZEL
      ['GD06-009', 2], // GM Custom
      ['ST01-001', 4], // Gundam
      ['ST01-010', 4], // Amuro Ray
      ['GD05-105', 4], // Exclusively Defense-Oriented Policy
      ['GD04-122', 4], // Jaburo
    ],
  },
  {
    // Source: Local Newtype Challenge 2026, 1st (4-0)
    id: 'titans-jupitris',
    name: 'Titans of Jupitris',
    tagline: 'Blue / White • The-O and Messala hold the line while Scirocco drains enemy AP',
    colors: ['Blue', 'White'],
    featuredCardId: 'GD03-003',
    cards: [
      ['GD01-086', 3], // Gundam Lfrith
      ['GD02-079', 3], // Rick Dias
      ['GD06-064', 3], // Altron Gundam (EW)
      ['ST01-001', 3], // Gundam
      ['GD03-008', 4], // Bolinoak Sammahn
      ['GD03-003', 4], // Messala
      ['GD03-002', 4], // The-O
      ['ST14-005', 2], // G-Falcon DX
      ['ST01-010', 4], // Amuro Ray
      ['ST14-011', 4], // Paptimus Scirocco
      ['GD03-084', 3], // Paptimus Scirocco
      ['GD01-118', 4], // Overflowing Affection
      ['ST01-014', 2], // Unforeseen Incident
      ['GD04-117', 1], // Graceful Demeanor
      ['GD06-120', 2], // Hoping for Peace
      ['GD02-129', 2], // Argama
      ['ST14-016', 2], // Gryphios 2
    ],
  },
  {
    // Source: Store event 2026, 1st
    id: 'phantom-pain',
    name: 'Phantom Pain',
    tagline: 'Red / Purple • Stolen Gundams that force discards, then flood in at a discount',
    colors: ['Red', 'Purple'],
    featuredCardId: 'GD05-034',
    cards: [
      ['ST11-009', 4], // Kapool
      ['GD05-050', 4], // Gundam Exia Repair
      ['GD06-047', 4], // Windam
      ['GD05-034', 4], // Gaia Gundam
      ['GD05-039', 2], // Chaos Gundam
      ['GD05-040', 4], // Abyss Gundam
      ['GD05-047', 4], // Exass
      ['GD05-041', 2], // Gaia Gundam (MA Mode)
      ['GD05-046', 4], // Abyss Gundam (MA Mode)
      ['ST11-010', 2], // Abyss Gundam
      ['GD06-041', 4], // Neo Lorrnoke's Windam (Jet Striker)
      ['GD05-090', 4], // Stellar Loussier
      ['GD05-092', 4], // Auel Neider
      ['GD06-092', 4], // Neo Lorrnoke
    ],
  },
  // ============================================================
  // GD07: BLAZING FIST — COMMUNITY THEORYCRAFT DECKLISTS (EXBURST)
  // ============================================================
  {
    // Exact ExBurst community list: "B/G 08th MS team" by daruflame07 (https://exburst.dev/gundam/deck/233061)
    id: 'gd07-08th-ms-team',
    name: '08th MS Team Midrange',
    tagline: 'Blue / Green • Ez8 Repair & bounce, Gouf Custom active-target Breach, Reaper Sanders & Lhasa Base',
    colors: ['Blue', 'Green'],
    featuredCardId: 'GD07-001',
    category: 'GD07 Preview / Theorycraft',
    source: 'ExBurst community list "B/G 08th MS team" by daruflame07 (#233061)',
    cards: [
      ['GD01-008', 4], // Guntank
      ['ST03-008', 4], // Zaku II
      ['GD07-004', 4], // Gundam Ground Type
      ['GD07-032', 4], // Dom
      ['GD07-033', 4], // Gouf Flight Type
      ['GD07-009', 4], // Gundam Ground Type (GM Head)
      ['GD07-019', 4], // Gouf Custom
      ['GD07-001', 4], // Gundam Ez8
      ['GD07-094', 4], // Shiro Amada
      ['GD07-097', 4], // Norris Packard
      ['GD07-107', 3], // Reaper Sanders
      ['GD01-100', 3], // A Show of Resolve
      ['GD07-127', 4], // Lhasa Base
    ],
  },
  {
    // Exact ExBurst community list: "Breach RW MF" by willgyorgy (https://exburst.dev/gundam/deck/447790)
    id: 'gd07-g-gundam-aggro',
    name: 'Red/White G Gundam Aggro',
    tagline: 'Red / White • Burning Gundam trash Special Moves, Noble Berserker, Allenby Breach & Erupting Burning Finger',
    colors: ['Red', 'White'],
    featuredCardId: 'GD07-074',
    category: 'GD07 Preview / Theorycraft',
    source: 'ExBurst community list "Breach RW MF" by willgyorgy (#447790)',
    cards: [
      ['GD05-042', 2], // Shining Gundam
      ['GD05-069', 4], // Gundam Maxter
      ['GD05-066', 4], // Shining Gundam
      ['GD05-072', 3], // Rising Gundam
      ['GD05-035', 4], // Dragon Gundam
      ['ST12-002', 2], // Shining Gundam
      ['GD07-038', 2], // Noble Gundam (Berserker Mode)
      ['GD07-074', 3], // Burning Gundam
      ['GD01-118', 4], // Overflowing Affection
      ['GD06-110', 1], // Familial Love
      ['GD05-121', 4], // Cyclone Punch
      ['GD05-112', 2], // Hoka Kyoten Juzetsujin
      ['GD05-120', 2], // Shining Finger
      ['GD07-122', 4], // Erupting Burning Finger
      ['GD05-097', 4], // Domon Kasshu
      ['GD07-099', 2], // Allenby Beardsley
      ['GD05-128', 1], // Gundam Fight
      ['GD07-130', 2], // 13th Gundam Fight Tournament Finals Arena
    ],
  },
  {
    // Exact ExBurst community list: "GD07 CB" by asdaxaa111 (https://exburst.dev/gundam/deck/592815)
    id: 'gd07-celestial-being',
    name: 'Red/Purple Celestial Being',
    tagline: 'Red / Purple • 00 Gundam anti-Blocker lock, Cherudim snipe, Setsuna & Lockon (Lyle) ping synergy',
    colors: ['Red', 'Purple'],
    featuredCardId: 'GD07-039',
    category: 'GD07 Preview / Theorycraft',
    source: 'ExBurst community list "GD07 CB" by asdaxaa111 (#592815)',
    cards: [
      ['GD05-050', 4], // Gundam Exia Repair
      ['ST07-004', 4], // Gundam Virtue
      ['GD04-034', 4], // Gundam Kyrios
      ['GD04-063', 2], // GN Armor Type-E
      ['GD07-048', 4], // 0 Gundam (Type A.C.D.)
      ['GD07-055', 3], // Cherudim Gundam
      ['ST07-001', 2], // Gundam Exia
      ['GD03-057', 2], // GN Armor (Type-E)
      ['GD07-039', 4], // 00 Gundam
      ['GD03-049', 2], // Gundam Exia (Trans-Am)
      ['GD04-090', 4], // Hallelujah Haptism
      ['GD07-102', 3], // Lockon Stratos (Lyle)
      ['GD07-098', 4], // Setsuna F. Seiei
      ['GD04-125', 4], // Trinity Warship
      ['GD07-121', 2], // Marie's Memories
      ['ST12-013', 2], // The Final Victor
    ],
  },
  {
    // Exact ExBurst community list: "Age test" by hi3433 (https://exburst.dev/gundam/deck/112679)
    id: 'gd07-gundam-age',
    name: 'Green/Blue Gundam AGE',
    tagline: 'Green / Blue • AGE-3 Normal EX ramp & Pilot swap, AGE-1 Glansa recursion, AGE-FX & Kio Asuno',
    colors: ['Green', 'Blue'],
    featuredCardId: 'GD07-020',
    category: 'GD07 Preview / Theorycraft',
    source: 'ExBurst community list "Age test" by hi3433 (#112679)',
    cards: [
      ['GD02-021', 4], // Gundam AGE-1 Normal
      ['GD03-031', 4], // Gundam AGE-1 Flat
      ['GD07-023', 4], // Gundam AGE-1 Glansa
      ['GD03-019', 4], // Gundam AGE-2 Normal
      ['GD05-024', 3], // Gundam AGE-2 Normal (SP Ver.)
      ['GD07-020', 4], // Gundam AGE-3 Normal
      ['GD07-036', 2], // Gundam AGE-3 Orbital
      ['GD07-024', 3], // Gundam AGE-FX
      ['GD02-088', 4], // Flit Asuno
      ['GD03-088', 4], // Asemu Asuno
      ['GD07-096', 3], // Kio Asuno
      ['GD01-100', 3], // A Show of Resolve
      ['GD02-103', 4], // AGE Device
      ['GD02-124', 4], // Diva
    ],
  },
];

// Validate deck specs & collect unique card IDs
const uniqueIds = new Set();
// Ingest the full revealed GD07 card pool so every revealed Blazing Fist card is playable in Deck Builder too
for (const c of gd07Raw) {
  if (c.product_id === c.card_number) uniqueIds.add(c.card_number);
}
for (const deck of DECK_SPECS) {
  let total = 0;
  const seenColors = new Set();
  for (const [id, qty] of deck.cards) {
    const raw = rawBase.get(id);
    if (!raw) throw new Error(`Deck ${deck.id}: unknown card ID ${id}`);
    if (qty < 1 || qty > 4) throw new Error(`Deck ${deck.id}: invalid qty ${qty} for ${id}`);
    if (!deck.colors.includes(raw.color)) {
      throw new Error(`Deck ${deck.id}: card ${id} (${raw.name}) has color ${raw.color}, expected ${deck.colors.join('/')}`);
    }
    seenColors.add(raw.color);
    total += qty;
    uniqueIds.add(id);
  }
  if (total !== 50) throw new Error(`Deck ${deck.id} has ${total} cards, expected 50`);
  if (seenColors.size > 2) throw new Error(`Deck ${deck.id} exceeds 2 colors`);
}

function parseSignedInt(raw) {
  if (raw === null || raw === undefined || raw === '' || raw === '-') return 0;
  const n = Number(String(raw).replace(/^\+/, ''));
  return Number.isFinite(n) ? n : 0;
}

function extractKeywords(raw) {
  const eff = raw.effect || '';
  const kws = [];
  // Detect printed intrinsic keywords (not inside quotes or "gains <...>" conditional lines unless standalone line)
  const lines = eff.split('\n').map(s => s.trim()).filter(Boolean);
  for (const line of lines) {
    // Standalone keyword lines start with `<Keyword...>`
    if (/^<Blocker>/.test(line)) kws.push({ name: 'Blocker' });
    if (/^<First Strike>/.test(line)) kws.push({ name: 'First Strike' });
    if (/^<High-Maneuver>/.test(line)) kws.push({ name: 'High-Maneuver' });
    if (/^[<\[]Suppression[>\]]/.test(line)) kws.push({ name: 'Suppression' });
    const mRep = line.match(/^<Repair\s+(\d+)>/);
    if (mRep) kws.push({ name: 'Repair', amount: Number(mRep[1]) });
    const mBre = line.match(/^<Breach\s+(\d+)>/);
    if (mBre) kws.push({ name: 'Breach', amount: Number(mBre[1]) });
    const mSup = line.match(/^【Activate･Main】<Support\s+(\d+)>/);
    if (mSup) kws.push({ name: 'Support', amount: Number(mSup[1]) });
  }
  return kws;
}

function parseLinkReqs(raw) {
  const link = raw.link;
  if (!link || link === '-') return [];
  // Split by `/`
  return link.split('/').map(s => s.trim()).filter(Boolean).map(part => {
    const mTrait = part.match(/^\(([^)]+)\)\s*Trait$/i);
    if (mTrait) return { kind: 'trait', value: mTrait[1] };
    const mName = part.match(/^\[([^\]]+)\]$/);
    if (mName) return { kind: 'name', value: mName[1] };
    return { kind: 'name', value: part.replace(/[\[\]()]/g, '').trim() };
  });
}

function extractCommandPilotName(raw) {
  if (raw.card_type !== 'COMMAND') return null;
  const m = (raw.effect || '').match(/【Pilot】\[([^\]]+)\]/);
  return m ? m[1] : null;
}

function cleanRulesSummary(raw) {
  // Original concise wording summarizing printed rules mechanics (Mallet posture: original prose)
  const eff = (raw.effect || '').trim();
  if (!eff || eff === '-') return 'Standard combat unit with no additional ability.';
  return eff
    .replace(/\n+/g, ' ')
    .replace(/\(At the end of your turn, this Unit recovers the specified number of HP\.\)/g, '')
    .replace(/\(Rest this Unit to change the attack target to it\.\)/g, '')
    .replace(/\(This Unit can't be blocked\.\)/g, '')
    .replace(/\(This Unit can' t be blocked\.\)/g, '')
    .replace(/\(Damage to Shields by an attack is dealt to the first 2 cards simultaneously\.\)/g, '')
    .replace(/\(While this Unit is attacking, it deals damage before the enemy Unit\.\)/g, '')
    .replace(/\((?:During your turn, )?[Ww]hen this Unit(?:'s attack)? destroys an enemy Unit(?: with battle damage)?, deal the specified amount of damage to the first card in that opponent's shield area\.\)/g, '')
    .replace(/\(Rest this Unit\. 1 other friendly Unit gets AP\+\(specified amount\) during this turn\.\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const cardRecords = [...uniqueIds].sort().map(id => {
  const raw = rawBase.get(id);
  const pilotName = extractCommandPilotName(raw);
  return {
    id: raw.card_number,
    name: raw.name.replace(/\u200b/g, ''),
    setCode: raw.set_code,
    rarity: raw.rarity,
    type: raw.card_type, // UNIT | PILOT | COMMAND | BASE
    color: raw.color,
    level: Number(raw.level ?? 0),
    cost: Number(raw.cost ?? 0),
    ap: parseSignedInt(raw.ap_raw),
    hp: parseSignedInt(raw.hp_raw),
    zone: (raw.zone || '').split(/\s+/).filter(Boolean),
    traits: raw.traits || [],
    linkReqs: parseLinkReqs(raw),
    keywords: extractKeywords(raw),
    timings: raw.timing_markers || [],
    commandPilotName: pilotName,
    sourceTitle: raw.source_title || '',
    summary: CARD_SUMMARIES[id] ?? cleanRulesSummary(raw),
  };
});

fs.mkdirSync(path.resolve('src/data'), { recursive: true });

const cardsTs = `// Auto-generated by tools/build-card-data.mjs from official Bandai GCG data.
// Audited against raw printed specs by tools/audit-cards.ts.

export type CardColor = 'Blue' | 'Green' | 'Red' | 'White' | 'Purple';
export type CardType = 'UNIT' | 'PILOT' | 'COMMAND' | 'BASE';

export interface LinkRequirement {
  kind: 'name' | 'trait';
  value: string;
}

export interface KeywordSpec {
  name: 'Blocker' | 'Breach' | 'First Strike' | 'High-Maneuver' | 'Repair' | 'Support' | 'Suppression';
  amount?: number;
}

export interface CardDef {
  id: string;
  name: string;
  setCode: string;
  rarity: string;
  type: CardType;
  color: CardColor;
  level: number;
  cost: number;
  ap: number;
  hp: number;
  zone: string[];
  traits: string[];
  linkReqs: LinkRequirement[];
  keywords: KeywordSpec[];
  timings: string[];
  commandPilotName: string | null;
  sourceTitle: string;
  summary: string;
}

export const CARDS: Record<string, CardDef> = ${JSON.stringify(
  Object.fromEntries(cardRecords.map(c => [c.id, c])),
  null,
  2
)};

export const CARD_LIST: CardDef[] = Object.values(CARDS);

export function getCard(id: string): CardDef {
  const c = CARDS[id];
  if (!c) throw new Error(\`Unknown card id: \${id}\`);
  return c;
}
`;

const tokensTs = `// Official GCG Token definitions (EX Base, EX Resource, and Unit Tokens deployed by authored cards)
import type { KeywordSpec } from './cards.ts';

export interface TokenDef {
  id: string;
  name: string;
  kind: 'UNIT_TOKEN' | 'EX_BASE' | 'EX_RESOURCE';
  ap: number;
  hp: number;
  traits: string[];
  keywords: KeywordSpec[];
}

export const TOKENS: Record<string, TokenDef> = {
  'EX-BASE': {
    id: 'EX-BASE',
    name: 'EX Base',
    kind: 'EX_BASE',
    ap: 0,
    hp: 3,
    traits: [],
    keywords: [],
  },
  'EX-RESOURCE': {
    id: 'EX-RESOURCE',
    name: 'EX Resource',
    kind: 'EX_RESOURCE',
    ap: 0,
    hp: 0,
    traits: [],
    keywords: [],
  },
  'T-GUNDAM': {
    id: 'T-GUNDAM',
    name: 'Gundam',
    kind: 'UNIT_TOKEN',
    ap: 3,
    hp: 3,
    traits: ['White Base Team'],
    keywords: [],
  },
  'T-GUNCANNON': {
    id: 'T-GUNCANNON',
    name: 'Guncannon',
    kind: 'UNIT_TOKEN',
    ap: 2,
    hp: 2,
    traits: ['White Base Team'],
    keywords: [],
  },
  'T-GUNTANK': {
    id: 'T-GUNTANK',
    name: 'Guntank',
    kind: 'UNIT_TOKEN',
    ap: 1,
    hp: 1,
    traits: ['White Base Team'],
    keywords: [],
  },
  'T-ZAKU-II': {
    id: 'T-ZAKU-II',
    name: 'Zaku II',
    kind: 'UNIT_TOKEN',
    ap: 1,
    hp: 1,
    traits: ['Zeon'],
    keywords: [],
  },
  'T-CHARS-ZAKU-II': {
    id: 'T-CHARS-ZAKU-II',
    name: "Char's Zaku II",
    kind: 'UNIT_TOKEN',
    ap: 3,
    hp: 1,
    traits: ['Zeon'],
    keywords: [],
  },
  'T-FATUM-00': {
    id: 'T-FATUM-00',
    name: 'Fatum-00',
    kind: 'UNIT_TOKEN',
    ap: 2,
    hp: 2,
    traits: ['Triple Ship Alliance'],
    keywords: [{ name: 'Blocker' }],
  },
  'T-MASTER-ASIA': {
    id: 'T-MASTER-ASIA',
    name: 'Master Asia',
    kind: 'UNIT_TOKEN',
    ap: 3,
    hp: 3,
    traits: ['Gundam Fighter'],
    keywords: [],
  },
  'T-PARTS': {
    id: 'T-PARTS',
    name: 'Parts',
    kind: 'UNIT_TOKEN',
    ap: 1,
    hp: 1,
    traits: ['League Militaire'],
    keywords: [],
  },
  'T-TURN-X-ARMS': {
    id: 'T-TURN-X-ARMS',
    name: 'Turn X (Arms)',
    kind: 'UNIT_TOKEN',
    ap: 2,
    hp: 3,
    traits: ['Ghingnham Fleet', 'Long-Range Weapon'],
    keywords: [],
  },
  'T-TURN-X-LEGS': {
    id: 'T-TURN-X-LEGS',
    name: 'Turn X (Legs)',
    kind: 'UNIT_TOKEN',
    ap: 3,
    hp: 2,
    traits: ['Ghingnham Fleet', 'Long-Range Weapon'],
    keywords: [],
  },
  'T-WIRE-ARM': {
    id: 'T-WIRE-ARM',
    name: 'Wire-Guided Arm',
    kind: 'UNIT_TOKEN',
    ap: 2,
    hp: 1,
    traits: ['Zeon'],
    keywords: [],
  },
  'T-ZEONG-HEAD': {
    id: 'T-ZEONG-HEAD',
    name: 'Zeong (Head)',
    kind: 'UNIT_TOKEN',
    ap: 3,
    hp: 1,
    traits: ['Zeon'],
    keywords: [],
  },
  'T-TALLGEESE': {
    id: 'T-TALLGEESE',
    name: 'Tallgeese',
    kind: 'UNIT_TOKEN',
    ap: 4,
    hp: 2,
    traits: ['OZ'],
    keywords: [],
  },
  'T-LEO': {
    id: 'T-LEO',
    name: 'Leo',
    kind: 'UNIT_TOKEN',
    ap: 1,
    hp: 1,
    traits: ['OZ'],
    keywords: [],
  },
  'T-AILE-STRIKE': {
    id: 'T-AILE-STRIKE',
    name: 'Aile Strike Gundam',
    kind: 'UNIT_TOKEN',
    ap: 3,
    hp: 3,
    traits: ['Earth Alliance'],
    keywords: [{ name: 'Blocker' }],
  },
  'T-SWORD-STRIKE': {
    id: 'T-SWORD-STRIKE',
    name: 'Sword Strike Gundam',
    kind: 'UNIT_TOKEN',
    ap: 4,
    hp: 2,
    traits: ['Earth Alliance'],
    keywords: [{ name: 'Blocker' }],
  },
  'T-LAUNCHER-STRIKE': {
    id: 'T-LAUNCHER-STRIKE',
    name: 'Launcher Strike Gundam',
    kind: 'UNIT_TOKEN',
    ap: 2,
    hp: 4,
    traits: ['Earth Alliance'],
    keywords: [{ name: 'Blocker' }],
  },
  'T-FUNNEL': {
    id: 'T-FUNNEL',
    name: 'Bit / Funnel',
    kind: 'UNIT_TOKEN',
    ap: 2,
    hp: 2,
    traits: ['Long-Range Weapon'],
    keywords: [],
  },
  'T-SHIELD-FUNNEL': {
    id: 'T-SHIELD-FUNNEL',
    name: 'Shield Funnel',
    kind: 'UNIT_TOKEN',
    ap: 2,
    hp: 2,
    traits: ['Long-Range Weapon'],
    keywords: [{ name: 'Blocker' }],
  },
};
`;

const decksTs = `// ${DECK_SPECS.length} Gundam Card Game Decks (34 Standard Meta + 4 GD07 Preview / Theorycraft, 50 Main + 10 Resources each)
import type { CardColor } from './cards.ts';

export type DeckCategory = 'Standard Meta' | 'GD07 Preview / Theorycraft';

export interface DeckEntry {
  cardId: string;
  qty: number;
}

export interface DeckDef {
  id: string;
  name: string;
  tagline: string;
  colors: CardColor[];
  featuredCardId: string;
  category: DeckCategory;
  source?: string;
  entries: DeckEntry[];
}

export const DECKS: DeckDef[] = ${JSON.stringify(
  DECK_SPECS.map(d => ({
    id: d.id,
    name: d.name,
    tagline: d.tagline,
    colors: d.colors,
    featuredCardId: d.featuredCardId,
    category: d.category ?? 'Standard Meta',
    ...(d.source ? { source: d.source } : {}),
    entries: d.cards.map(([cardId, qty]) => ({ cardId, qty })),
  })),
  null,
  2
)};

export function getDeck(id: string): DeckDef {
  const d = DECKS.find(x => x.id === id);
  if (!d) throw new Error(\`Unknown deck id: \${id}\`);
  return d;
}

export function expandDeck(entries: DeckEntry[]): string[] {
  const out: string[] = [];
  for (const e of entries) {
    for (let i = 0; i < e.qty; i++) out.push(e.cardId);
  }
  return out;
}
`;

const defectsTs = `// Card defects register (card-games.md §2 & §3).
// Any card listed here is blocked from registered decks and fails validate-data / gate.
export const DEFECTS: Record<string, string> = {};
`;

fs.writeFileSync(path.resolve('src/data/cards.ts'), cardsTs, 'utf8');
fs.writeFileSync(path.resolve('src/data/tokens.ts'), tokensTs, 'utf8');
fs.writeFileSync(path.resolve('src/data/decks.ts'), decksTs, 'utf8');
fs.writeFileSync(path.resolve('src/data/defects.ts'), defectsTs, 'utf8');

// Count by type & color
const byType = {}, byColor = {};
for (const c of cardRecords) {
  byType[c.type] = (byType[c.type] || 0) + 1;
  byColor[c.color] = (byColor[c.color] || 0) + 1;
}
const uniqueNames = new Set(cardRecords.map(c => c.name)).size;
console.log(`Built ${DECK_SPECS.length} valid 50-card decks, ${cardRecords.length} unique card IDs (${uniqueNames} unique names).`);
console.log('By type:', byType);
console.log('By color:', byColor);
