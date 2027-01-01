// 38 Gundam Card Game Decks (34 Standard Meta + 4 GD07 Preview / Theorycraft, 50 Main + 10 Resources each)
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
    "category": "Standard Meta",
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
    "category": "Standard Meta",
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
    "category": "Standard Meta",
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
    "category": "Standard Meta",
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
    "category": "Standard Meta",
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
    "tagline": "Purple / Green • Trans-Am Exia & Virtue finishers, trash recursion & CB synergy",
    "colors": [
      "Purple",
      "Green"
    ],
    "featuredCardId": "GD03-049",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD03-049",
        "qty": 3
      },
      {
        "cardId": "GD04-054",
        "qty": 2
      },
      {
        "cardId": "GD04-019",
        "qty": 3
      },
      {
        "cardId": "ST07-001",
        "qty": 3
      },
      {
        "cardId": "ST07-002",
        "qty": 2
      },
      {
        "cardId": "GD05-050",
        "qty": 3
      },
      {
        "cardId": "ST07-003",
        "qty": 2
      },
      {
        "cardId": "ST07-004",
        "qty": 3
      },
      {
        "cardId": "ST07-005",
        "qty": 3
      },
      {
        "cardId": "ST07-006",
        "qty": 2
      },
      {
        "cardId": "ST07-007",
        "qty": 3
      },
      {
        "cardId": "ST07-008",
        "qty": 2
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
        "qty": 3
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
    "category": "Standard Meta",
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
    "category": "Standard Meta",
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
    "category": "Standard Meta",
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
    "category": "Standard Meta",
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
    "category": "Standard Meta",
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
    "category": "Standard Meta",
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
  },
  {
    "id": "oz-epyon-tallgeese",
    "name": "OZ Aristocracy: Epyon & Tallgeese",
    "tagline": "Blue / Green • OZ rest-lock, resource ramp & multi-attack Epyon",
    "colors": [
      "Blue",
      "Green"
    ],
    "featuredCardId": "GD02-002",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD02-002",
        "qty": 3
      },
      {
        "cardId": "ST02-006",
        "qty": 4
      },
      {
        "cardId": "GD02-005",
        "qty": 3
      },
      {
        "cardId": "GD01-012",
        "qty": 4
      },
      {
        "cardId": "ST02-008",
        "qty": 4
      },
      {
        "cardId": "GD03-018",
        "qty": 3
      },
      {
        "cardId": "GD01-029",
        "qty": 3
      },
      {
        "cardId": "ST02-002",
        "qty": 4
      },
      {
        "cardId": "ST02-005",
        "qty": 4
      },
      {
        "cardId": "ST02-011",
        "qty": 4
      },
      {
        "cardId": "GD01-091",
        "qty": 3
      },
      {
        "cardId": "ST02-014",
        "qty": 3
      },
      {
        "cardId": "GD01-107",
        "qty": 3
      },
      {
        "cardId": "GD01-100",
        "qty": 2
      },
      {
        "cardId": "GD01-123",
        "qty": 3
      }
    ]
  },
  {
    "id": "gundam-x-v2-satellite",
    "name": "Satellite Cannon: Gundam X & V2",
    "tagline": "Purple / Blue • Vulture trash artillery, Suppression & V2 untap",
    "colors": [
      "Purple",
      "Blue"
    ],
    "featuredCardId": "GD04-049",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD04-049",
        "qty": 3
      },
      {
        "cardId": "GD02-053",
        "qty": 3
      },
      {
        "cardId": "GD02-056",
        "qty": 4
      },
      {
        "cardId": "GD02-059",
        "qty": 4
      },
      {
        "cardId": "GD02-060",
        "qty": 3
      },
      {
        "cardId": "GD02-065",
        "qty": 4
      },
      {
        "cardId": "GD05-001",
        "qty": 3
      },
      {
        "cardId": "GD04-003",
        "qty": 4
      },
      {
        "cardId": "GD01-017",
        "qty": 3
      },
      {
        "cardId": "GD02-094",
        "qty": 4
      },
      {
        "cardId": "GD04-081",
        "qty": 4
      },
      {
        "cardId": "GD01-100",
        "qty": 3
      },
      {
        "cardId": "ST09-009",
        "qty": 2
      },
      {
        "cardId": "GD01-099",
        "qty": 2
      },
      {
        "cardId": "GD04-127",
        "qty": 2
      },
      {
        "cardId": "GD02-127",
        "qty": 2
      }
    ]
  },
  {
    "id": "turn-a-moonlight-butterfly",
    "name": "Moonlight Butterfly: ∀ & Turn X",
    "tagline": "White / Green • Keyword copy ∀ Gundam, SUMO fortress & Turn X tokens",
    "colors": [
      "White",
      "Green"
    ],
    "featuredCardId": "GD04-067",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD04-067",
        "qty": 4
      },
      {
        "cardId": "GD04-073",
        "qty": 4
      },
      {
        "cardId": "GD06-065",
        "qty": 3
      },
      {
        "cardId": "GD04-077",
        "qty": 4
      },
      {
        "cardId": "GD04-078",
        "qty": 4
      },
      {
        "cardId": "GD06-019",
        "qty": 3
      },
      {
        "cardId": "GD06-031",
        "qty": 4
      },
      {
        "cardId": "ST02-002",
        "qty": 3
      },
      {
        "cardId": "GD04-097",
        "qty": 4
      },
      {
        "cardId": "GD06-097",
        "qty": 3
      },
      {
        "cardId": "GD06-085",
        "qty": 3
      },
      {
        "cardId": "GD06-109",
        "qty": 2
      },
      {
        "cardId": "GD01-107",
        "qty": 2
      },
      {
        "cardId": "ST01-014",
        "qty": 3
      },
      {
        "cardId": "ST04-013",
        "qty": 2
      },
      {
        "cardId": "ST04-015",
        "qty": 2
      }
    ]
  },
  {
    "id": "wfm-calibarn-pharact",
    "name": "Witch from Mercury: Calibarn & Pharact",
    "tagline": "Green / White • Permet EX-Resource ramp, Breach 5 & bounce control",
    "colors": [
      "Green",
      "White"
    ],
    "featuredCardId": "GD05-018",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD05-018",
        "qty": 3
      },
      {
        "cardId": "GD04-018",
        "qty": 4
      },
      {
        "cardId": "GD05-022",
        "qty": 3
      },
      {
        "cardId": "GD04-024",
        "qty": 3
      },
      {
        "cardId": "GD05-030",
        "qty": 3
      },
      {
        "cardId": "GD01-067",
        "qty": 3
      },
      {
        "cardId": "ST01-006",
        "qty": 3
      },
      {
        "cardId": "GD01-075",
        "qty": 3
      },
      {
        "cardId": "GD01-086",
        "qty": 4
      },
      {
        "cardId": "ST01-008",
        "qty": 3
      },
      {
        "cardId": "GD04-085",
        "qty": 4
      },
      {
        "cardId": "GD05-087",
        "qty": 3
      },
      {
        "cardId": "ST01-011",
        "qty": 3
      },
      {
        "cardId": "GD01-117",
        "qty": 2
      },
      {
        "cardId": "ST01-014",
        "qty": 2
      },
      {
        "cardId": "GD04-124",
        "qty": 2
      },
      {
        "cardId": "ST01-016",
        "qty": 2
      }
    ]
  },
  {
    "id": "hathaway-xi-penelope",
    "name": "Hathaway's Flash: Ξ & Penelope",
    "tagline": "Red / Blue • Minovsky aerial cost-reduction, AoE burn & Federation draw",
    "colors": [
      "Red",
      "Blue"
    ],
    "featuredCardId": "ST08-001",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "ST08-001",
        "qty": 3
      },
      {
        "cardId": "GD03-036",
        "qty": 4
      },
      {
        "cardId": "ST08-002",
        "qty": 3
      },
      {
        "cardId": "ST08-004",
        "qty": 4
      },
      {
        "cardId": "ST08-006",
        "qty": 3
      },
      {
        "cardId": "GD04-002",
        "qty": 3
      },
      {
        "cardId": "ST08-008",
        "qty": 4
      },
      {
        "cardId": "GD01-017",
        "qty": 3
      },
      {
        "cardId": "ST01-005",
        "qty": 3
      },
      {
        "cardId": "ST08-010",
        "qty": 4
      },
      {
        "cardId": "ST08-011",
        "qty": 4
      },
      {
        "cardId": "ST08-013",
        "qty": 3
      },
      {
        "cardId": "ST03-013",
        "qty": 3
      },
      {
        "cardId": "GD01-100",
        "qty": 2
      },
      {
        "cardId": "ST08-014",
        "qty": 2
      },
      {
        "cardId": "ST08-015",
        "qty": 2
      }
    ]
  },
  {
    "id": "oyw-zeong-elmeth-kampfer",
    "name": "One Year War: Zeong, Elmeth & Kämpfer",
    "tagline": "Blue / Green • Classic UC 0079–0080 Psycommu tokens, ambush & Alex Repair",
    "colors": [
      "Blue",
      "Green"
    ],
    "featuredCardId": "GD04-017",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD04-017",
        "qty": 3
      },
      {
        "cardId": "GD02-020",
        "qty": 3
      },
      {
        "cardId": "GD01-023",
        "qty": 3
      },
      {
        "cardId": "GD03-017",
        "qty": 4
      },
      {
        "cardId": "GD01-030",
        "qty": 4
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
        "cardId": "GD03-001",
        "qty": 4
      },
      {
        "cardId": "ST01-005",
        "qty": 3
      },
      {
        "cardId": "GD02-089",
        "qty": 3
      },
      {
        "cardId": "GD03-090",
        "qty": 3
      },
      {
        "cardId": "GD03-085",
        "qty": 3
      },
      {
        "cardId": "ST03-011",
        "qty": 3
      },
      {
        "cardId": "GD01-100",
        "qty": 2
      },
      {
        "cardId": "GD01-099",
        "qty": 2
      },
      {
        "cardId": "GD01-125",
        "qty": 2
      }
    ]
  },
  {
    "id": "double-zeta-neo-zeong",
    "name": "Double Zeta Mega-Cannon",
    "tagline": "Red / Green • Ramp into Lv9 ZZ Gundam board wipe & Neo Zeong barrage",
    "colors": [
      "Red",
      "Green"
    ],
    "featuredCardId": "GD06-033",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD06-033",
        "qty": 3
      },
      {
        "cardId": "GD04-033",
        "qty": 3
      },
      {
        "cardId": "GD06-035",
        "qty": 4
      },
      {
        "cardId": "GD06-046",
        "qty": 4
      },
      {
        "cardId": "GD06-018",
        "qty": 4
      },
      {
        "cardId": "ST03-001",
        "qty": 3
      },
      {
        "cardId": "ST03-003",
        "qty": 3
      },
      {
        "cardId": "ST02-002",
        "qty": 4
      },
      {
        "cardId": "ST03-008",
        "qty": 3
      },
      {
        "cardId": "GD06-088",
        "qty": 4
      },
      {
        "cardId": "GD06-084",
        "qty": 3
      },
      {
        "cardId": "ST03-010",
        "qty": 2
      },
      {
        "cardId": "GD06-110",
        "qty": 3
      },
      {
        "cardId": "GD01-107",
        "qty": 3
      },
      {
        "cardId": "GD06-125",
        "qty": 2
      },
      {
        "cardId": "ST03-015",
        "qty": 2
      }
    ]
  },
  {
    "id": "zaft-le-creuset-red",
    "name": "ZAFT Le Creuset: Providence & Duel",
    "tagline": "Mono-Red • Pure ZAFT 5-AP synergy, Buster untap Support & DRAGOON burn",
    "colors": [
      "Red"
    ],
    "featuredCardId": "GD03-033",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD03-033",
        "qty": 4
      },
      {
        "cardId": "GD01-045",
        "qty": 4
      },
      {
        "cardId": "GD01-046",
        "qty": 4
      },
      {
        "cardId": "GD01-049",
        "qty": 4
      },
      {
        "cardId": "GD01-054",
        "qty": 4
      },
      {
        "cardId": "GD01-055",
        "qty": 4
      },
      {
        "cardId": "ST04-006",
        "qty": 4
      },
      {
        "cardId": "ST03-005",
        "qty": 4
      },
      {
        "cardId": "GD03-091",
        "qty": 4
      },
      {
        "cardId": "GD01-094",
        "qty": 3
      },
      {
        "cardId": "GD01-095",
        "qty": 3
      },
      {
        "cardId": "GD01-113",
        "qty": 3
      },
      {
        "cardId": "ST03-013",
        "qty": 2
      },
      {
        "cardId": "GD01-127",
        "qty": 3
      }
    ]
  },
  {
    "id": "gjallarhorn-bael-kimaris",
    "name": "Gjallarhorn: Gundam Bael & Kimaris",
    "tagline": "Red / White • High-Maneuver Bael recursion, Vidar sniping & Graze walls",
    "colors": [
      "Red",
      "White"
    ],
    "featuredCardId": "GD06-034",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD06-034",
        "qty": 3
      },
      {
        "cardId": "GD06-038",
        "qty": 3
      },
      {
        "cardId": "GD06-036",
        "qty": 4
      },
      {
        "cardId": "GD06-043",
        "qty": 4
      },
      {
        "cardId": "GD02-070",
        "qty": 3
      },
      {
        "cardId": "GD02-082",
        "qty": 4
      },
      {
        "cardId": "ST05-007",
        "qty": 4
      },
      {
        "cardId": "ST05-008",
        "qty": 4
      },
      {
        "cardId": "ST01-008",
        "qty": 3
      },
      {
        "cardId": "GD06-089",
        "qty": 3
      },
      {
        "cardId": "GD06-090",
        "qty": 4
      },
      {
        "cardId": "ST05-012",
        "qty": 3
      },
      {
        "cardId": "ST03-013",
        "qty": 3
      },
      {
        "cardId": "ST01-014",
        "qty": 2
      },
      {
        "cardId": "GD06-126",
        "qty": 3
      }
    ]
  },
  {
    "id": "gundam-age-generations",
    "name": "Gundam AGE Generations",
    "tagline": "Green / Purple • Asuno EX-Resource ramp to Lv7+ & Vagan High-Maneuver",
    "colors": [
      "Green",
      "Purple"
    ],
    "featuredCardId": "GD03-019",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD03-019",
        "qty": 4
      },
      {
        "cardId": "GD02-021",
        "qty": 4
      },
      {
        "cardId": "GD05-021",
        "qty": 3
      },
      {
        "cardId": "GD02-023",
        "qty": 4
      },
      {
        "cardId": "GD02-027",
        "qty": 3
      },
      {
        "cardId": "GD03-054",
        "qty": 3
      },
      {
        "cardId": "GD03-059",
        "qty": 4
      },
      {
        "cardId": "ST05-004",
        "qty": 3
      },
      {
        "cardId": "ST03-007",
        "qty": 3
      },
      {
        "cardId": "GD02-088",
        "qty": 4
      },
      {
        "cardId": "GD03-088",
        "qty": 4
      },
      {
        "cardId": "GD03-094",
        "qty": 3
      },
      {
        "cardId": "GD02-103",
        "qty": 3
      },
      {
        "cardId": "ST09-009",
        "qty": 2
      },
      {
        "cardId": "GD02-124",
        "qty": 3
      }
    ]
  },
  {
    "id": "aquatic-assault",
    "name": "Aquatic Assault",
    "tagline": "Blue / Purple • Marine mobile suits that bottom-deck small Units, hide Z'Gok and block in packs",
    "colors": [
      "Blue",
      "Purple"
    ],
    "featuredCardId": "ST11-001",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "ST11-001",
        "qty": 4
      },
      {
        "cardId": "ST11-003",
        "qty": 4
      },
      {
        "cardId": "ST11-009",
        "qty": 4
      },
      {
        "cardId": "ST11-007",
        "qty": 4
      },
      {
        "cardId": "GD01-008",
        "qty": 4
      },
      {
        "cardId": "GD05-050",
        "qty": 4
      },
      {
        "cardId": "ST01-001",
        "qty": 4
      },
      {
        "cardId": "GD03-056",
        "qty": 4
      },
      {
        "cardId": "ST11-008",
        "qty": 4
      },
      {
        "cardId": "GD03-001",
        "qty": 1
      },
      {
        "cardId": "ST11-011",
        "qty": 4
      },
      {
        "cardId": "ST01-010",
        "qty": 4
      },
      {
        "cardId": "GD01-100",
        "qty": 2
      },
      {
        "cardId": "ST02-016",
        "qty": 2
      },
      {
        "cardId": "ST01-015",
        "qty": 1
      }
    ]
  },
  {
    "id": "maxter-fighters",
    "name": "Gundam Maxter Fighters",
    "tagline": "Red / White • Special Move Commands fired mid-attack by Maxter, Master and Shining",
    "colors": [
      "Red",
      "White"
    ],
    "featuredCardId": "GD05-069",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD05-069",
        "qty": 3
      },
      {
        "cardId": "GD06-064",
        "qty": 3
      },
      {
        "cardId": "GD05-066",
        "qty": 4
      },
      {
        "cardId": "GD05-072",
        "qty": 3
      },
      {
        "cardId": "GD01-067",
        "qty": 2
      },
      {
        "cardId": "GD05-036",
        "qty": 1
      },
      {
        "cardId": "GD05-033",
        "qty": 4
      },
      {
        "cardId": "ST01-011",
        "qty": 1
      },
      {
        "cardId": "GD05-097",
        "qty": 4
      },
      {
        "cardId": "GD05-100",
        "qty": 1
      },
      {
        "cardId": "GD05-089",
        "qty": 3
      },
      {
        "cardId": "GD05-111",
        "qty": 4
      },
      {
        "cardId": "GD01-118",
        "qty": 4
      },
      {
        "cardId": "ST01-014",
        "qty": 1
      },
      {
        "cardId": "GD05-110",
        "qty": 4
      },
      {
        "cardId": "GD05-120",
        "qty": 2
      },
      {
        "cardId": "GD01-128",
        "qty": 4
      },
      {
        "cardId": "GD02-129",
        "qty": 2
      }
    ]
  },
  {
    "id": "gyan-neo-zeon",
    "name": "Gyan & Neo Zeon",
    "tagline": "Green / Purple • Funnel tokens from Qubeley, Sazabi removal and sturdy Gyan bodies",
    "colors": [
      "Green",
      "Purple"
    ],
    "featuredCardId": "ST13-001",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "ST03-008",
        "qty": 4
      },
      {
        "cardId": "ST03-006",
        "qty": 4
      },
      {
        "cardId": "GD02-054",
        "qty": 2
      },
      {
        "cardId": "GD06-062",
        "qty": 4
      },
      {
        "cardId": "GD03-056",
        "qty": 4
      },
      {
        "cardId": "GD02-055",
        "qty": 4
      },
      {
        "cardId": "GD06-053",
        "qty": 2
      },
      {
        "cardId": "GD04-017",
        "qty": 1
      },
      {
        "cardId": "GD06-050",
        "qty": 1
      },
      {
        "cardId": "GD05-049",
        "qty": 4
      },
      {
        "cardId": "ST13-001",
        "qty": 4
      },
      {
        "cardId": "ST05-010",
        "qty": 4
      },
      {
        "cardId": "GD05-093",
        "qty": 4
      },
      {
        "cardId": "ST13-011",
        "qty": 3
      },
      {
        "cardId": "GD05-114",
        "qty": 1
      },
      {
        "cardId": "GD05-129",
        "qty": 4
      }
    ]
  },
  {
    "id": "tekkadan-heavy",
    "name": "Tekkadan Heavy",
    "tagline": "Blue / Purple • Barbatos and Flauros clear small Units while Strike Freedom closes",
    "colors": [
      "Blue",
      "Purple"
    ],
    "featuredCardId": "GD05-060",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "ST05-004",
        "qty": 4
      },
      {
        "cardId": "ST05-006",
        "qty": 4
      },
      {
        "cardId": "GD02-054",
        "qty": 4
      },
      {
        "cardId": "GD03-056",
        "qty": 4
      },
      {
        "cardId": "GD03-050",
        "qty": 3
      },
      {
        "cardId": "GD05-005",
        "qty": 4
      },
      {
        "cardId": "GD05-002",
        "qty": 4
      },
      {
        "cardId": "GD05-058",
        "qty": 2
      },
      {
        "cardId": "GD05-060",
        "qty": 2
      },
      {
        "cardId": "GD02-055",
        "qty": 4
      },
      {
        "cardId": "GD05-081",
        "qty": 4
      },
      {
        "cardId": "ST05-010",
        "qty": 4
      },
      {
        "cardId": "GD05-114",
        "qty": 2
      },
      {
        "cardId": "GD01-100",
        "qty": 1
      },
      {
        "cardId": "GD05-129",
        "qty": 3
      },
      {
        "cardId": "ST05-015",
        "qty": 1
      }
    ]
  },
  {
    "id": "aerial-rick-dias",
    "name": "Aerial & Rick Dias",
    "tagline": "Red / White • Aerial burns the board on every attack behind a wall of Blockers",
    "colors": [
      "Red",
      "White"
    ],
    "featuredCardId": "ST13-006",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD04-068",
        "qty": 4
      },
      {
        "cardId": "ST13-006",
        "qty": 4
      },
      {
        "cardId": "GD01-086",
        "qty": 4
      },
      {
        "cardId": "GD02-079",
        "qty": 4
      },
      {
        "cardId": "ST04-006",
        "qty": 3
      },
      {
        "cardId": "GD03-035",
        "qty": 1
      },
      {
        "cardId": "GD01-066",
        "qty": 4
      },
      {
        "cardId": "ST13-012",
        "qty": 4
      },
      {
        "cardId": "ST04-011",
        "qty": 4
      },
      {
        "cardId": "GD01-118",
        "qty": 4
      },
      {
        "cardId": "GD05-110",
        "qty": 4
      },
      {
        "cardId": "ST03-013",
        "qty": 3
      },
      {
        "cardId": "ST04-012",
        "qty": 2
      },
      {
        "cardId": "GD04-109",
        "qty": 2
      },
      {
        "cardId": "GD02-126",
        "qty": 3
      }
    ]
  },
  {
    "id": "league-militaire",
    "name": "League Militaire",
    "tagline": "Blue / White • V-Dash rests enemies with help from its squad, then breaches the shields",
    "colors": [
      "Blue",
      "White"
    ],
    "featuredCardId": "GD04-006",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD04-016",
        "qty": 4
      },
      {
        "cardId": "GD02-079",
        "qty": 4
      },
      {
        "cardId": "GD06-064",
        "qty": 4
      },
      {
        "cardId": "GD04-003",
        "qty": 4
      },
      {
        "cardId": "ST04-001",
        "qty": 4
      },
      {
        "cardId": "GD04-006",
        "qty": 4
      },
      {
        "cardId": "GD05-002",
        "qty": 4
      },
      {
        "cardId": "ST04-010",
        "qty": 4
      },
      {
        "cardId": "GD04-081",
        "qty": 4
      },
      {
        "cardId": "GD05-081",
        "qty": 4
      },
      {
        "cardId": "GD01-118",
        "qty": 4
      },
      {
        "cardId": "ST01-014",
        "qty": 1
      },
      {
        "cardId": "GD04-117",
        "qty": 1
      },
      {
        "cardId": "GD04-121",
        "qty": 4
      }
    ]
  },
  {
    "id": "banshee-throne",
    "name": "Banshee & Throne",
    "tagline": "Purple / Red • Fills the trash, then spends it on First Strike and Suppression",
    "colors": [
      "Purple",
      "Red"
    ],
    "featuredCardId": "ST12-006",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "ST12-006",
        "qty": 4
      },
      {
        "cardId": "GD03-056",
        "qty": 4
      },
      {
        "cardId": "GD01-051",
        "qty": 4
      },
      {
        "cardId": "GD03-063",
        "qty": 4
      },
      {
        "cardId": "GD05-050",
        "qty": 4
      },
      {
        "cardId": "GD02-055",
        "qty": 2
      },
      {
        "cardId": "GD01-044",
        "qty": 4
      },
      {
        "cardId": "ST13-008",
        "qty": 4
      },
      {
        "cardId": "GD02-054",
        "qty": 4
      },
      {
        "cardId": "ST12-012",
        "qty": 4
      },
      {
        "cardId": "ST05-010",
        "qty": 4
      },
      {
        "cardId": "GD01-093",
        "qty": 4
      },
      {
        "cardId": "ST04-016",
        "qty": 4
      }
    ]
  },
  {
    "id": "orb-akatsuki",
    "name": "Orb Akatsuki",
    "tagline": "Blue / White • Orb Units discount Akatsuki, slip past Blockers and shrug off small hits",
    "colors": [
      "Blue",
      "White"
    ],
    "featuredCardId": "GD05-004",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD05-015",
        "qty": 4
      },
      {
        "cardId": "GD05-003",
        "qty": 4
      },
      {
        "cardId": "GD05-016",
        "qty": 4
      },
      {
        "cardId": "GD06-016",
        "qty": 4
      },
      {
        "cardId": "GD06-064",
        "qty": 1
      },
      {
        "cardId": "GD05-010",
        "qty": 4
      },
      {
        "cardId": "GD05-004",
        "qty": 4
      },
      {
        "cardId": "GD01-066",
        "qty": 2
      },
      {
        "cardId": "GD06-002",
        "qty": 1
      },
      {
        "cardId": "GD05-002",
        "qty": 2
      },
      {
        "cardId": "GD05-082",
        "qty": 4
      },
      {
        "cardId": "GD05-081",
        "qty": 4
      },
      {
        "cardId": "GD06-082",
        "qty": 3
      },
      {
        "cardId": "GD01-118",
        "qty": 4
      },
      {
        "cardId": "GD01-100",
        "qty": 1
      },
      {
        "cardId": "GD05-123",
        "qty": 3
      },
      {
        "cardId": "GD01-129",
        "qty": 1
      }
    ]
  },
  {
    "id": "endless-waltz-team",
    "name": "Endless Waltz Team",
    "tagline": "Green / White • The five G Team Gundams rest and weaken enemies, then strike together",
    "colors": [
      "Green",
      "White"
    ],
    "featuredCardId": "GD05-079",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD05-077",
        "qty": 4
      },
      {
        "cardId": "ST03-008",
        "qty": 4
      },
      {
        "cardId": "GD01-030",
        "qty": 3
      },
      {
        "cardId": "GD05-079",
        "qty": 4
      },
      {
        "cardId": "GD06-064",
        "qty": 2
      },
      {
        "cardId": "GD06-073",
        "qty": 3
      },
      {
        "cardId": "GD05-071",
        "qty": 3
      },
      {
        "cardId": "GD06-068",
        "qty": 3
      },
      {
        "cardId": "ST02-001",
        "qty": 4
      },
      {
        "cardId": "GD05-067",
        "qty": 3
      },
      {
        "cardId": "GD05-098",
        "qty": 2
      },
      {
        "cardId": "GD05-100",
        "qty": 4
      },
      {
        "cardId": "ST02-010",
        "qty": 4
      },
      {
        "cardId": "GD06-120",
        "qty": 2
      },
      {
        "cardId": "GD01-109",
        "qty": 2
      },
      {
        "cardId": "GD01-126",
        "qty": 3
      }
    ]
  },
  {
    "id": "federation-swarm",
    "name": "Federation Swarm",
    "tagline": "Blue / Green • Cheap Federation suits in numbers, backed by the original Gundam",
    "colors": [
      "Blue",
      "Green"
    ],
    "featuredCardId": "GD06-009",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD01-015",
        "qty": 4
      },
      {
        "cardId": "GD06-013",
        "qty": 4
      },
      {
        "cardId": "GD01-008",
        "qty": 4
      },
      {
        "cardId": "GD05-027",
        "qty": 4
      },
      {
        "cardId": "GD06-014",
        "qty": 4
      },
      {
        "cardId": "ST03-008",
        "qty": 4
      },
      {
        "cardId": "GD01-016",
        "qty": 4
      },
      {
        "cardId": "GD01-018",
        "qty": 4
      },
      {
        "cardId": "GD06-009",
        "qty": 2
      },
      {
        "cardId": "ST01-001",
        "qty": 4
      },
      {
        "cardId": "ST01-010",
        "qty": 4
      },
      {
        "cardId": "GD05-105",
        "qty": 4
      },
      {
        "cardId": "GD04-122",
        "qty": 4
      }
    ]
  },
  {
    "id": "titans-jupitris",
    "name": "Titans of Jupitris",
    "tagline": "Blue / White • The-O and Messala hold the line while Scirocco drains enemy AP",
    "colors": [
      "Blue",
      "White"
    ],
    "featuredCardId": "GD03-003",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "GD01-086",
        "qty": 3
      },
      {
        "cardId": "GD02-079",
        "qty": 3
      },
      {
        "cardId": "GD06-064",
        "qty": 3
      },
      {
        "cardId": "ST01-001",
        "qty": 3
      },
      {
        "cardId": "GD03-008",
        "qty": 4
      },
      {
        "cardId": "GD03-003",
        "qty": 4
      },
      {
        "cardId": "GD03-002",
        "qty": 4
      },
      {
        "cardId": "ST14-005",
        "qty": 2
      },
      {
        "cardId": "ST01-010",
        "qty": 4
      },
      {
        "cardId": "ST14-011",
        "qty": 4
      },
      {
        "cardId": "GD03-084",
        "qty": 3
      },
      {
        "cardId": "GD01-118",
        "qty": 4
      },
      {
        "cardId": "ST01-014",
        "qty": 2
      },
      {
        "cardId": "GD04-117",
        "qty": 1
      },
      {
        "cardId": "GD06-120",
        "qty": 2
      },
      {
        "cardId": "GD02-129",
        "qty": 2
      },
      {
        "cardId": "ST14-016",
        "qty": 2
      }
    ]
  },
  {
    "id": "phantom-pain",
    "name": "Phantom Pain",
    "tagline": "Red / Purple • Stolen Gundams that force discards, then flood in at a discount",
    "colors": [
      "Red",
      "Purple"
    ],
    "featuredCardId": "GD05-034",
    "category": "Standard Meta",
    "entries": [
      {
        "cardId": "ST11-009",
        "qty": 4
      },
      {
        "cardId": "GD05-050",
        "qty": 4
      },
      {
        "cardId": "GD06-047",
        "qty": 4
      },
      {
        "cardId": "GD05-034",
        "qty": 4
      },
      {
        "cardId": "GD05-039",
        "qty": 2
      },
      {
        "cardId": "GD05-040",
        "qty": 4
      },
      {
        "cardId": "GD05-047",
        "qty": 4
      },
      {
        "cardId": "GD05-041",
        "qty": 2
      },
      {
        "cardId": "GD05-046",
        "qty": 4
      },
      {
        "cardId": "ST11-010",
        "qty": 2
      },
      {
        "cardId": "GD06-041",
        "qty": 4
      },
      {
        "cardId": "GD05-090",
        "qty": 4
      },
      {
        "cardId": "GD05-092",
        "qty": 4
      },
      {
        "cardId": "GD06-092",
        "qty": 4
      }
    ]
  },
  {
    "id": "gd07-08th-ms-team",
    "name": "08th MS Team Midrange",
    "tagline": "Blue / Green • Ez8 Repair & bounce, Gouf Custom active-target Breach, Reaper Sanders & Lhasa Base",
    "colors": [
      "Blue",
      "Green"
    ],
    "featuredCardId": "GD07-001",
    "category": "GD07 Preview / Theorycraft",
    "source": "ExBurst community list \"B/G 08th MS team\" by daruflame07 (#233061)",
    "entries": [
      {
        "cardId": "GD01-008",
        "qty": 4
      },
      {
        "cardId": "ST03-008",
        "qty": 4
      },
      {
        "cardId": "GD07-004",
        "qty": 4
      },
      {
        "cardId": "GD07-032",
        "qty": 4
      },
      {
        "cardId": "GD07-033",
        "qty": 4
      },
      {
        "cardId": "GD07-009",
        "qty": 4
      },
      {
        "cardId": "GD07-019",
        "qty": 4
      },
      {
        "cardId": "GD07-001",
        "qty": 4
      },
      {
        "cardId": "GD07-094",
        "qty": 4
      },
      {
        "cardId": "GD07-097",
        "qty": 4
      },
      {
        "cardId": "GD07-107",
        "qty": 3
      },
      {
        "cardId": "GD01-100",
        "qty": 3
      },
      {
        "cardId": "GD07-127",
        "qty": 4
      }
    ]
  },
  {
    "id": "gd07-g-gundam-aggro",
    "name": "Red/White G Gundam Aggro",
    "tagline": "Red / White • Burning Gundam trash Special Moves, Noble Berserker, Allenby Breach & Erupting Burning Finger",
    "colors": [
      "Red",
      "White"
    ],
    "featuredCardId": "GD07-074",
    "category": "GD07 Preview / Theorycraft",
    "source": "ExBurst community list \"Breach RW MF\" by willgyorgy (#447790)",
    "entries": [
      {
        "cardId": "GD05-042",
        "qty": 2
      },
      {
        "cardId": "GD05-069",
        "qty": 4
      },
      {
        "cardId": "GD05-066",
        "qty": 4
      },
      {
        "cardId": "GD05-072",
        "qty": 3
      },
      {
        "cardId": "GD05-035",
        "qty": 4
      },
      {
        "cardId": "ST12-002",
        "qty": 2
      },
      {
        "cardId": "GD07-038",
        "qty": 2
      },
      {
        "cardId": "GD07-074",
        "qty": 3
      },
      {
        "cardId": "GD01-118",
        "qty": 4
      },
      {
        "cardId": "GD06-110",
        "qty": 1
      },
      {
        "cardId": "GD05-121",
        "qty": 4
      },
      {
        "cardId": "GD05-112",
        "qty": 2
      },
      {
        "cardId": "GD05-120",
        "qty": 2
      },
      {
        "cardId": "GD07-122",
        "qty": 4
      },
      {
        "cardId": "GD05-097",
        "qty": 4
      },
      {
        "cardId": "GD07-099",
        "qty": 2
      },
      {
        "cardId": "GD05-128",
        "qty": 1
      },
      {
        "cardId": "GD07-130",
        "qty": 2
      }
    ]
  },
  {
    "id": "gd07-celestial-being",
    "name": "Red/Purple Celestial Being",
    "tagline": "Red / Purple • 00 Gundam anti-Blocker lock, Cherudim snipe, Setsuna & Lockon (Lyle) ping synergy",
    "colors": [
      "Red",
      "Purple"
    ],
    "featuredCardId": "GD07-039",
    "category": "GD07 Preview / Theorycraft",
    "source": "ExBurst community list \"GD07 CB\" by asdaxaa111 (#592815)",
    "entries": [
      {
        "cardId": "GD05-050",
        "qty": 4
      },
      {
        "cardId": "ST07-004",
        "qty": 4
      },
      {
        "cardId": "GD04-034",
        "qty": 4
      },
      {
        "cardId": "GD04-063",
        "qty": 2
      },
      {
        "cardId": "GD07-048",
        "qty": 4
      },
      {
        "cardId": "GD07-055",
        "qty": 3
      },
      {
        "cardId": "ST07-001",
        "qty": 2
      },
      {
        "cardId": "GD03-057",
        "qty": 2
      },
      {
        "cardId": "GD07-039",
        "qty": 4
      },
      {
        "cardId": "GD03-049",
        "qty": 2
      },
      {
        "cardId": "GD04-090",
        "qty": 4
      },
      {
        "cardId": "GD07-102",
        "qty": 3
      },
      {
        "cardId": "GD07-098",
        "qty": 4
      },
      {
        "cardId": "GD04-125",
        "qty": 4
      },
      {
        "cardId": "GD07-121",
        "qty": 2
      },
      {
        "cardId": "ST12-013",
        "qty": 2
      }
    ]
  },
  {
    "id": "gd07-gundam-age",
    "name": "Green/Blue Gundam AGE",
    "tagline": "Green / Blue • AGE-3 Normal EX ramp & Pilot swap, AGE-1 Glansa recursion, AGE-FX & Kio Asuno",
    "colors": [
      "Green",
      "Blue"
    ],
    "featuredCardId": "GD07-020",
    "category": "GD07 Preview / Theorycraft",
    "source": "ExBurst community list \"Age test\" by hi3433 (#112679)",
    "entries": [
      {
        "cardId": "GD02-021",
        "qty": 4
      },
      {
        "cardId": "GD03-031",
        "qty": 4
      },
      {
        "cardId": "GD07-023",
        "qty": 4
      },
      {
        "cardId": "GD03-019",
        "qty": 4
      },
      {
        "cardId": "GD05-024",
        "qty": 3
      },
      {
        "cardId": "GD07-020",
        "qty": 4
      },
      {
        "cardId": "GD07-036",
        "qty": 2
      },
      {
        "cardId": "GD07-024",
        "qty": 3
      },
      {
        "cardId": "GD02-088",
        "qty": 4
      },
      {
        "cardId": "GD03-088",
        "qty": 4
      },
      {
        "cardId": "GD07-096",
        "qty": 3
      },
      {
        "cardId": "GD01-100",
        "qty": 3
      },
      {
        "cardId": "GD02-103",
        "qty": 4
      },
      {
        "cardId": "GD02-124",
        "qty": 4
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
