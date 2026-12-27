// Official GCG Token definitions (EX Base, EX Resource, and Unit Tokens deployed by authored cards)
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
};
