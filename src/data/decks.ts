// 12 Competitive 2026 Gundam Card Game Meta Decks (50 Main Cards + 10 Resources each)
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

export const DECKS: DeckDef[] = [
  {
    "id": "white-base-aerial",
    "name": "Heroic Federation & Aerial",
    "tagline": "Blue / White • Repair tempo, Link pressure & Blocker control",
    "colors": [
      "Blue",
      "White"
    ],
    "featuredCardId": "ST01-001",
    "entries": [
      {
        "cardId": "ST01-001",
        "qty": 4
      },
      {
        "cardId": "GD01-001",
        "qty": 4
      },
      {
        "cardId": "ST01-002",
        "qty": 3
      },
      {
        "cardId": "ST01-004",
        "qty": 3
      },
      {
        "cardId": "ST01-005",
        "qty": 4
      },
      {
        "cardId": "ST01-006",
        "qty": 4
      },
      {
        "cardId": "GD01-067",
        "qty": 3
      },
      {
        "cardId": "ST01-008",
        "qty": 4
      },
      {
        "cardId": "ST01-009",
        "qty": 3
      },
      {
        "cardId": "ST01-010",
        "qty": 4
      },
      {
        "cardId": "ST01-011",
        "qty": 4
      },
      {
        "cardId": "ST01-012",
        "qty": 2
      },
      {
        "cardId": "ST01-014",
        "qty": 2
      },
      {
        "cardId": "GD01-100",
        "qty": 2
      },
      {
        "cardId": "ST01-015",
        "qty": 2
      },
      {
        "cardId": "ST01-016",
        "qty": 2
      }
    ]
  },
  {
    "id": "wing-zero-ew",
    "name": "Wing Zero Endless Waltz",
    "tagline": "Green / White • High-Maneuver sweeps, Breach & Suppression",
    "colors": [
      "Green",
      "White"
    ],
    "featuredCardId": "GD05-067",
    "entries": [
      {
        "cardId": "GD05-067",
        "qty": 4
      },
      {
        "cardId": "GD01-024",
        "qty": 3
      },
      {
        "cardId": "ST02-001",
        "qty": 4
      },
      {
        "cardId": "ST02-002",
        "qty": 4
      },
      {
        "cardId": "GD01-025",
        "qty": 3
      },
      {
        "cardId": "GD01-033",
        "qty": 3
      },
      {
        "cardId": "GD01-029",
        "qty": 3
      },
      {
        "cardId": "GD06-064",
        "qty": 4
      },
      {
        "cardId": "ST02-005",
        "qty": 4
      },
      {
        "cardId": "ST01-008",
        "qty": 3
      },
      {
        "cardId": "ST02-010",
        "qty": 4
      },
      {
        "cardId": "GD05-098",
        "qty": 2
      },
      {
        "cardId": "GD01-090",
        "qty": 3
      },
      {
        "cardId": "ST02-012",
        "qty": 2
      },
      {
        "cardId": "ST01-014",
        "qty": 2
      },
      {
        "cardId": "GD01-126",
        "qty": 2
      }
    ]
  },
  {
    "id": "zeon-crimson-rush",
    "name": "Zeon's Crimson Rush",
    "tagline": "Red / Green • Fast Zeon swarm, Support buffs & High-Maneuver",
    "colors": [
      "Red",
      "Green"
    ],
    "featuredCardId": "ST03-001",
    "entries": [
      {
        "cardId": "ST03-001",
        "qty": 4
      },
      {
        "cardId": "ST03-002",
        "qty": 3
      },
      {
        "cardId": "ST03-003",
        "qty": 4
      },
      {
        "cardId": "ST03-004",
        "qty": 4
      },
      {
        "cardId": "ST03-005",
        "qty": 3
      },
      {
        "cardId": "ST03-006",
        "qty": 4
      },
      {
        "cardId": "ST03-008",
        "qty": 4
      },
      {
        "cardId": "ST03-007",
        "qty": 3
      },
      {
        "cardId": "ST03-009",
        "qty": 3
      },
      {
        "cardId": "ST03-010",
        "qty": 3
      },
      {
        "cardId": "ST03-011",
        "qty": 4
      },
      {
        "cardId": "ST03-012",
        "qty": 3
      },
      {
        "cardId": "ST03-013",
        "qty": 4
      },
      {
        "cardId": "ST03-015",
        "qty": 2
      },
      {
        "cardId": "ST03-016",
        "qty": 2
      }
    ]
  },
  {
    "id": "seed-strike-freedom",
    "name": "SEED Strike Freedom",
    "tagline": "White / Blue • Blocker fortress, bounce tempo & Link draw",
    "colors": [
      "White",
      "Blue"
    ],
    "featuredCardId": "GD05-002",
    "entries": [
      {
        "cardId": "GD05-002",
        "qty": 3
      },
      {
        "cardId": "GD06-002",
        "qty": 3
      },
      {
        "cardId": "GD01-065",
        "qty": 3
      },
      {
        "cardId": "GD01-066",
        "qty": 3
      },
      {
        "cardId": "ST04-001",
        "qty": 4
      },
      {
        "cardId": "ST04-002",
        "qty": 4
      },
      {
        "cardId": "GD05-005",
        "qty": 4
      },
      {
        "cardId": "ST04-004",
        "qty": 4
      },
      {
        "cardId": "ST01-005",
        "qty": 3
      },
      {
        "cardId": "ST04-010",
        "qty": 4
      },
      {
        "cardId": "GD05-081",
        "qty": 3
      },
      {
        "cardId": "GD06-082",
        "qty": 3
      },
      {
        "cardId": "GD01-096",
        "qty": 2
      },
      {
        "cardId": "ST04-013",
        "qty": 3
      },
      {
        "cardId": "GD01-129",
        "qty": 2
      },
      {
        "cardId": "ST04-015",
        "qty": 2
      }
    ]
  },
  {
    "id": "tekkadan-iron-bloom",
    "name": "Tekkadan Iron Bloom",
    "tagline": "Purple / White • Self-damage berserkers, Suppression & removal",
    "colors": [
      "Purple",
      "White"
    ],
    "featuredCardId": "GD05-051",
    "entries": [
      {
        "cardId": "GD05-051",
        "qty": 3
      },
      {
        "cardId": "GD03-050",
        "qty": 3
      },
      {
        "cardId": "ST05-001",
        "qty": 4
      },
      {
        "cardId": "ST05-002",
        "qty": 4
      },
      {
        "cardId": "GD02-054",
        "qty": 4
      },
      {
        "cardId": "GD02-055",
        "qty": 3
      },
      {
        "cardId": "ST05-003",
        "qty": 4
      },
      {
        "cardId": "ST05-004",
        "qty": 3
      },
      {
        "cardId": "ST05-007",
        "qty": 4
      },
      {
        "cardId": "ST05-008",
        "qty": 3
      },
      {
        "cardId": "ST05-010",
        "qty": 4
      },
      {
        "cardId": "ST05-011",
        "qty": 2
      },
      {
        "cardId": "ST05-012",
        "qty": 2
      },
      {
        "cardId": "ST05-013",
        "qty": 2
      },
      {
        "cardId": "ST05-014",
        "qty": 3
      },
      {
        "cardId": "ST05-015",
        "qty": 2
      }
    ]
  },
  {
    "id": "celestial-being-transam",
    "name": "Celestial Being Trans-Am",
    "tagline": "Purple / Green • Trash recursion, active sniping & CB synergy",
    "colors": [
      "Purple",
      "Green"
    ],
    "featuredCardId": "ST07-001",
    "entries": [
      {
        "cardId": "ST07-001",
        "qty": 4
      },
      {
        "cardId": "ST07-002",
        "qty": 3
      },
      {
        "cardId": "GD05-050",
        "qty": 4
      },
      {
        "cardId": "ST07-003",
        "qty": 3
      },
      {
        "cardId": "ST07-004",
        "qty": 4
      },
      {
        "cardId": "ST07-005",
        "qty": 4
      },
      {
        "cardId": "ST07-006",
        "qty": 3
      },
      {
        "cardId": "ST07-007",
        "qty": 4
      },
      {
        "cardId": "ST07-008",
        "qty": 3
      },
      {
        "cardId": "ST07-009",
        "qty": 4
      },
      {
        "cardId": "ST07-010",
        "qty": 2
      },
      {
        "cardId": "ST07-011",
        "qty": 3
      },
      {
        "cardId": "ST07-012",
        "qty": 2
      },
      {
        "cardId": "ST07-014",
        "qty": 4
      },
      {
        "cardId": "ST07-015",
        "qty": 3
      }
    ]
  },
  {
    "id": "destiny-ignition-zaft",
    "name": "Destiny Ignition ZAFT",
    "tagline": "Purple / Red • Impulse trash re-deploy, High-Maneuver & Burst",
    "colors": [
      "Purple",
      "Red"
    ],
    "featuredCardId": "GD04-050",
    "entries": [
      {
        "cardId": "GD04-050",
        "qty": 3
      },
      {
        "cardId": "GD05-055",
        "qty": 3
      },
      {
        "cardId": "GD06-050",
        "qty": 3
      },
      {
        "cardId": "ST09-003",
        "qty": 3
      },
      {
        "cardId": "ST09-002",
        "qty": 4
      },
      {
        "cardId": "ST09-001",
        "qty": 4
      },
      {
        "cardId": "ST09-006",
        "qty": 3
      },
      {
        "cardId": "GD04-056",
        "qty": 3
      },
      {
        "cardId": "ST09-007",
        "qty": 3
      },
      {
        "cardId": "GD06-058",
        "qty": 3
      },
      {
        "cardId": "ST09-005",
        "qty": 4
      },
      {
        "cardId": "ST09-008",
        "qty": 4
      },
      {
        "cardId": "GD04-093",
        "qty": 3
      },
      {
        "cardId": "ST09-009",
        "qty": 2
      },
      {
        "cardId": "ST03-013",
        "qty": 2
      },
      {
        "cardId": "ST09-010",
        "qty": 3
      }
    ]
  },
  {
    "id": "unicorn-newtype-pulse",
    "name": "Unicorn & Banshee Newtype",
    "tagline": "Blue / White • Destroy Mode leaps, rest locks & Suppression",
    "colors": [
      "Blue",
      "White"
    ],
    "featuredCardId": "GD01-002",
    "entries": [
      {
        "cardId": "GD01-002",
        "qty": 4
      },
      {
        "cardId": "GD01-005",
        "qty": 4
      },
      {
        "cardId": "GD04-066",
        "qty": 3
      },
      {
        "cardId": "GD03-010",
        "qty": 2
      },
      {
        "cardId": "GD04-065",
        "qty": 3
      },
      {
        "cardId": "GD04-072",
        "qty": 3
      },
      {
        "cardId": "GD01-017",
        "qty": 4
      },
      {
        "cardId": "GD01-018",
        "qty": 4
      },
      {
        "cardId": "ST01-008",
        "qty": 4
      },
      {
        "cardId": "GD01-088",
        "qty": 4
      },
      {
        "cardId": "GD01-089",
        "qty": 3
      },
      {
        "cardId": "GD04-098",
        "qty": 2
      },
      {
        "cardId": "GD01-099",
        "qty": 3
      },
      {
        "cardId": "GD01-100",
        "qty": 2
      },
      {
        "cardId": "ST01-014",
        "qty": 2
      },
      {
        "cardId": "GD01-123",
        "qty": 3
      }
    ]
  },
  {
    "id": "cca-nu-sazabi",
    "name": "Axis & Londo Bell Counterattack",
    "tagline": "Green / Purple • Nu Gundam Breach 5 & Sazabi Suppression",
    "colors": [
      "Green",
      "Purple"
    ],
    "featuredCardId": "GD05-017",
    "entries": [
      {
        "cardId": "GD05-017",
        "qty": 3
      },
      {
        "cardId": "GD05-020",
        "qty": 4
      },
      {
        "cardId": "GD05-019",
        "qty": 4
      },
      {
        "cardId": "GD05-023",
        "qty": 4
      },
      {
        "cardId": "GD05-027",
        "qty": 4
      },
      {
        "cardId": "GD05-049",
        "qty": 3
      },
      {
        "cardId": "GD05-052",
        "qty": 3
      },
      {
        "cardId": "GD05-053",
        "qty": 4
      },
      {
        "cardId": "GD05-057",
        "qty": 3
      },
      {
        "cardId": "GD05-061",
        "qty": 4
      },
      {
        "cardId": "GD05-085",
        "qty": 4
      },
      {
        "cardId": "GD05-093",
        "qty": 3
      },
      {
        "cardId": "ST05-014",
        "qty": 3
      },
      {
        "cardId": "GD02-124",
        "qty": 2
      },
      {
        "cardId": "GD02-127",
        "qty": 2
      }
    ]
  },
  {
    "id": "mobile-fighter-g",
    "name": "Mobile Fighter Shining & Master",
    "tagline": "Red / White • Special Move combos, burn finishers & Super Mode",
    "colors": [
      "Red",
      "White"
    ],
    "featuredCardId": "GD05-068",
    "entries": [
      {
        "cardId": "GD05-033",
        "qty": 3
      },
      {
        "cardId": "GD05-068",
        "qty": 4
      },
      {
        "cardId": "GD05-066",
        "qty": 4
      },
      {
        "cardId": "GD05-036",
        "qty": 3
      },
      {
        "cardId": "GD05-072",
        "qty": 4
      },
      {
        "cardId": "GD05-075",
        "qty": 4
      },
      {
        "cardId": "GD05-042",
        "qty": 4
      },
      {
        "cardId": "GD05-043",
        "qty": 3
      },
      {
        "cardId": "ST04-006",
        "qty": 3
      },
      {
        "cardId": "GD05-097",
        "qty": 4
      },
      {
        "cardId": "GD05-089",
        "qty": 3
      },
      {
        "cardId": "GD05-110",
        "qty": 4
      },
      {
        "cardId": "ST03-012",
        "qty": 2
      },
      {
        "cardId": "ST03-013",
        "qty": 2
      },
      {
        "cardId": "ST08-014",
        "qty": 3
      }
    ]
  },
  {
    "id": "titans-the-o-dominion",
    "name": "The-O & Neo Zeon Control",
    "tagline": "Blue / Red • Repair fortress, ping damage & Qubeley Suppression",
    "colors": [
      "Blue",
      "Red"
    ],
    "featuredCardId": "GD03-002",
    "entries": [
      {
        "cardId": "GD03-002",
        "qty": 4
      },
      {
        "cardId": "GD02-001",
        "qty": 3
      },
      {
        "cardId": "GD02-007",
        "qty": 3
      },
      {
        "cardId": "GD02-036",
        "qty": 3
      },
      {
        "cardId": "GD01-044",
        "qty": 3
      },
      {
        "cardId": "GD03-005",
        "qty": 3
      },
      {
        "cardId": "GD06-001",
        "qty": 3
      },
      {
        "cardId": "GD02-039",
        "qty": 4
      },
      {
        "cardId": "ST01-005",
        "qty": 4
      },
      {
        "cardId": "ST01-004",
        "qty": 3
      },
      {
        "cardId": "GD03-084",
        "qty": 3
      },
      {
        "cardId": "GD02-085",
        "qty": 2
      },
      {
        "cardId": "GD02-091",
        "qty": 3
      },
      {
        "cardId": "GD01-093",
        "qty": 2
      },
      {
        "cardId": "ST03-013",
        "qty": 3
      },
      {
        "cardId": "GD02-122",
        "qty": 2
      },
      {
        "cardId": "GD03-123",
        "qty": 2
      }
    ]
  },
  {
    "id": "stardust-gquuuuuux-blitz",
    "name": "GQuuuuuuX & Stardust Blitz",
    "tagline": "Red / Purple • Clan Omega blitz, Delaz Fleet & Suppression",
    "colors": [
      "Red",
      "Purple"
    ],
    "featuredCardId": "GD03-034",
    "entries": [
      {
        "cardId": "GD03-034",
        "qty": 3
      },
      {
        "cardId": "GD02-038",
        "qty": 3
      },
      {
        "cardId": "ST06-001",
        "qty": 4
      },
      {
        "cardId": "ST06-002",
        "qty": 4
      },
      {
        "cardId": "GD06-054",
        "qty": 3
      },
      {
        "cardId": "GD06-063",
        "qty": 4
      },
      {
        "cardId": "GD06-049",
        "qty": 3
      },
      {
        "cardId": "GD06-055",
        "qty": 4
      },
      {
        "cardId": "GD06-057",
        "qty": 4
      },
      {
        "cardId": "GD06-059",
        "qty": 3
      },
      {
        "cardId": "ST08-002",
        "qty": 3
      },
      {
        "cardId": "ST06-009",
        "qty": 4
      },
      {
        "cardId": "GD06-093",
        "qty": 3
      },
      {
        "cardId": "ST03-013",
        "qty": 2
      },
      {
        "cardId": "ST06-014",
        "qty": 3
      }
    ]
  }
];

export function getDeck(id: string): DeckDef {
  const d = DECKS.find(x => x.id === id);
  if (!d) throw new Error(`Unknown deck id: ${id}`);
  return d;
}

export function expandDeck(entries: DeckEntry[]): string[] {
  const out: string[] = [];
  for (const e of entries) {
    for (let i = 0; i < e.qty; i++) out.push(e.cardId);
  }
  return out;
}
