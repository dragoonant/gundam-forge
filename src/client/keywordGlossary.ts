import type { CardDef } from '../data/cards.ts';
import type { EffectiveUnitStats } from '../engine/types.ts';

export interface KeywordHelpItem {
  key: string;
  label: string;
  description: string;
  accent: 'cyan' | 'gold' | 'crimson' | 'emerald' | 'purple';
}

const CORE_GLOSSARY: Record<string, Omit<KeywordHelpItem, 'key' | 'label'>> = {
  Blocker: {
    description: 'Rest this active Unit during the Block Step to intercept an incoming attack.',
    accent: 'cyan',
  },
  'First Strike': {
    description: 'Deals battle damage first; if it destroys the defender, takes no counter-damage.',
    accent: 'crimson',
  },
  'High-Maneuver': {
    description: 'Cannot be blocked by enemy Units with <Blocker>.',
    accent: 'cyan',
  },
  Suppression: {
    description: 'Attacking an opponent with 2+ Shields destroys their top 2 Shields at once.',
    accent: 'crimson',
  },
  Breach: {
    description: 'Destroying an enemy Unit in battle on your turn deals X damage to enemy Base/Shields.',
    accent: 'crimson',
  },
  Repair: {
    description: 'At the end of your turn, if this Unit is damaged, recover X HP.',
    accent: 'emerald',
  },
  Support: {
    description: 'Rest this active Unit in your Main Phase to give another ally +X AP this turn.',
    accent: 'emerald',
  },
  Burst: {
    description: 'When revealed from a broken Shield, you may activate this effect immediately for free.',
    accent: 'gold',
  },
  Action: {
    description: 'Can be played during Battle Action or End Action windows, including on the enemy turn.',
    accent: 'purple',
  },
  Deploy: {
    description: 'Triggers automatically when this card enters play.',
    accent: 'cyan',
  },
  Attack: {
    description: 'Triggers when this Unit declares an attack.',
    accent: 'crimson',
  },
  Destroyed: {
    description: 'Triggers when destroyed in battle or by an effect (not when scrapped or replaced).',
    accent: 'crimson',
  },
  Link: {
    description: 'Pair with a matching Pilot to form a Link Unit — it can attack the same turn it deploys!',
    accent: 'gold',
  },
  Pair: {
    description: 'Active while paired with any Pilot card.',
    accent: 'gold',
  },
  CommandPilot: {
    description: 'May be dragged onto an unpaired friendly Unit in Main Phase to pair as a Pilot instead.',
    accent: 'purple',
  },
};

export function collectCardKeywords(
  card: CardDef | null | undefined,
  pilot: CardDef | null | undefined,
  unitStats: EffectiveUnitStats | null | undefined
): KeywordHelpItem[] {
  const out: KeywordHelpItem[] = [];
  const seen = new Set<string>();

  const add = (key: string, label: string, overrideDesc?: string) => {
    if (seen.has(key)) return;
    const base = CORE_GLOSSARY[key];
    if (!base) return;
    seen.add(key);
    out.push({
      key,
      label,
      description: overrideDesc ?? base.description,
      accent: base.accent,
    });
  };

  // 1. Live unit effective keywords (includes temporary granted keywords!)
  if (unitStats) {
    const kw = unitStats.keywords;
    if (kw.blocker) add('Blocker', '<Blocker>');
    if (kw.firstStrike) add('First Strike', '<First Strike>');
    if (kw.highManeuver) add('High-Maneuver', '<High-Maneuver>');
    if (kw.suppression) add('Suppression', '<Suppression>');
    if (kw.breach > 0) {
      add(
        'Breach',
        `<Breach ${kw.breach}>`,
        `Destroying an enemy Unit in battle on your turn deals ${kw.breach} damage to enemy Base/Shields.`
      );
    }
    if (kw.repair > 0) {
      add('Repair', `<Repair ${kw.repair}>`, `At the end of your turn, if damaged, recover ${kw.repair} HP.`);
    }
    if (kw.support > 0) {
      add(
        'Support',
        `<Support ${kw.support}>`,
        `Rest this active Unit in your Main Phase to give another ally +${kw.support} AP this turn.`
      );
    }
  }

  // 2. Printed keywords & timings on card + paired pilot
  const sources = [card, pilot].filter((x): x is CardDef => Boolean(x));
  for (const src of sources) {
    for (const kw of src.keywords) {
      if (kw.name === 'Breach' && kw.amount) {
        add(
          'Breach',
          `<Breach ${kw.amount}>`,
          `Destroying an enemy Unit in battle on your turn deals ${kw.amount} damage to enemy Base/Shields.`
        );
      } else if (kw.name === 'Repair' && kw.amount) {
        add('Repair', `<Repair ${kw.amount}>`, `At the end of your turn, if damaged, recover ${kw.amount} HP.`);
      } else if (kw.name === 'Support' && kw.amount) {
        add(
          'Support',
          `<Support ${kw.amount}>`,
          `Rest this active Unit in your Main Phase to give another ally +${kw.amount} AP this turn.`
        );
      } else {
        add(kw.name, `<${kw.name}>`);
      }
    }

    // Scan summary text for referenced keywords (e.g. Commands that grant <Breach 3> or target <Blocker>)
    const text = src.summary ?? '';
    if (text.includes('<Blocker>')) add('Blocker', '<Blocker>');
    if (text.includes('<First Strike>')) add('First Strike', '<First Strike>');
    if (text.includes('<High-Maneuver>')) add('High-Maneuver', '<High-Maneuver>');
    if (text.includes('<Suppression>')) add('Suppression', '<Suppression>');
    const breachMatch = text.match(/<Breach\s*(\d+)>/i);
    if (breachMatch) {
      add(
        'Breach',
        `<Breach ${breachMatch[1]}>`,
        `Destroying an enemy Unit in battle on your turn deals ${breachMatch[1]} damage to enemy Base/Shields.`
      );
    } else if (text.includes('<Breach')) {
      add('Breach', '<Breach X>');
    }
    const repairMatch = text.match(/<Repair\s*(\d+)>/i);
    if (repairMatch) {
      add('Repair', `<Repair ${repairMatch[1]}>`, `At the end of your turn, if damaged, recover ${repairMatch[1]} HP.`);
    } else if (text.includes('<Repair')) {
      add('Repair', '<Repair X>');
    }
    const supportMatch = text.match(/<Support\s*(\d+)>/i);
    if (supportMatch) {
      add(
        'Support',
        `<Support ${supportMatch[1]}>`,
        `Rest this active Unit in your Main Phase to give another ally +${supportMatch[1]} AP this turn.`
      );
    }

    // Timing / mechanic tags
    if (src.timings.includes('Burst') || text.includes('【Burst】')) add('Burst', '【Burst】');
    if (src.timings.includes('Action') || text.includes('【Action】')) add('Action', '【Action】');
    if (src.commandPilotName) add('CommandPilot', '【Pilot】 Command');
    if (text.includes('【Deploy】')) add('Deploy', '【Deploy】');
    if (text.includes('【Attack】')) add('Attack', '【Attack】');
    if (text.includes('【Destroyed】')) add('Destroyed', '【Destroyed】');
    if (text.includes('【During Link】') || text.includes('【When Linked】') || src.linkReqs.length > 0) {
      add('Link', 'LINK UNIT');
    }
    if (text.includes('【During Pair】') || text.includes('【When Paired】')) {
      add('Pair', '【During Pair】');
    }
  }

  return out.slice(0, 6);
}
