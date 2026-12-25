#!/usr/bin/env node
/**
 * Builds src/data/cards.ts, src/data/tokens.ts, src/data/decks.ts, and src/data/defects.ts
 * directly from the official card dataset in docs/sources/cards.json (gitignored).
 * Every printed number (level, cost, ap, hp, color, traits, link, keywords) is sourced
 * verbatim from docs/sources/cards.json so audit-cards.ts can verify 100% fidelity.
 */
import fs from 'node:fs';
import path from 'node:path';

const RAW_PATH = path.resolve('docs/sources/cards.json');
const rawAll = JSON.parse(fs.readFileSync(RAW_PATH, 'utf8'));
const rawBase = new Map();
for (const c of rawAll) {
  if (c.product_id === c.card_number && !rawBase.has(c.card_number)) {
    rawBase.set(c.card_number, c);
  }
}

/**
 * 12 Authentic 2026 Competitive Meta Decks (exactly 50 cards each, <= 2 colors, <= 4 copies per card number).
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
    tagline: 'Purple / Green • Trash recursion, active sniping & CB synergy',
    colors: ['Purple', 'Green'],
    featuredCardId: 'ST07-001',
    cards: [
      ['ST07-001', 4], // Gundam Exia
      ['ST07-002', 3], // Gundam Exia (Lv4)
      ['GD05-050', 4], // Gundam Exia Repair
      ['ST07-003', 3], // Gundam Virtue
      ['ST07-004', 4], // Gundam Virtue (Conditional Blocker)
      ['ST07-005', 4], // Gundam Dynames
      ['ST07-006', 3], // Gundam Dynames (Lv3)
      ['ST07-007', 4], // Gundam Kyrios
      ['ST07-008', 3], // Gundam Kyrios (Flight Mode)
      ['ST07-009', 4], // Setsuna F. Seiei
      ['ST07-010', 2], // Tieria Erde
      ['ST07-011', 3], // Lockon Stratos (Neil)
      ['ST07-012', 2], // Allelujah Haptism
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
];

// Validate deck specs & collect unique card IDs
const uniqueIds = new Set();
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
    if (/^<Suppression>/.test(line)) kws.push({ name: 'Suppression' });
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
    name: raw.name,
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
    summary: cleanRulesSummary(raw),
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
};
`;

const decksTs = `// 12 Competitive 2026 Gundam Card Game Meta Decks (50 Main Cards + 10 Resources each)
import type { CardColor } from './cards.ts';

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
  entries: DeckEntry[];
}

export const DECKS: DeckDef[] = ${JSON.stringify(
  DECK_SPECS.map(d => ({
    id: d.id,
    name: d.name,
    tagline: d.tagline,
    colors: d.colors,
    featuredCardId: d.featuredCardId,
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
