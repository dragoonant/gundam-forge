import fs from 'node:fs';
import path from 'node:path';
import { CARD_LIST } from '../src/data/cards.ts';
import { DEFECTS } from '../src/data/defects.ts';
import { IMPLEMENTED_CARD_IDS } from '../src/engine/effects.ts';

const RAW_PATH = path.resolve('docs/sources/cards.json');
const GD07_RAW_PATH = path.resolve('docs/sources/gd07-revealed.json');
const errors: string[] = [];

// Always check structural + implementation completeness
for (const c of CARD_LIST) {
  if (!IMPLEMENTED_CARD_IDS.has(c.id)) {
    errors.push(`${c.id}: not marked implemented`);
  }
  if (DEFECTS[c.id]) {
    errors.push(`${c.id}: present in DEFECTS`);
  }
}

if (fs.existsSync(RAW_PATH)) {
  const rawAll = JSON.parse(fs.readFileSync(RAW_PATH, 'utf8')) as Array<Record<string, unknown>>;
  const gd07Raw = fs.existsSync(GD07_RAW_PATH)
    ? (JSON.parse(fs.readFileSync(GD07_RAW_PATH, 'utf8')) as Array<Record<string, unknown>>)
    : [];
  const rawMap = new Map<string, Record<string, unknown>>();
  for (const r of rawAll) {
    if (r.product_id === r.card_number && !rawMap.has(String(r.card_number))) {
      rawMap.set(String(r.card_number), r);
    }
  }
  for (const r of gd07Raw) {
    if (r.product_id === r.card_number && !rawMap.has(String(r.card_number))) {
      rawMap.set(String(r.card_number), r);
    }
  }

  for (const c of CARD_LIST) {
    const raw = rawMap.get(c.id);
    if (!raw) {
      errors.push(`${c.id}: missing from docs/sources/cards.json`);
      continue;
    }
    if (c.name !== String(raw.name).replace(/\u200b/g, '')) errors.push(`${c.id}: name mismatch (${c.name} vs ${raw.name})`);
    if (c.type !== raw.card_type) errors.push(`${c.id}: type mismatch (${c.type} vs ${raw.card_type})`);
    if (c.color !== raw.color) errors.push(`${c.id}: color mismatch (${c.color} vs ${raw.color})`);
    if (c.level !== Number(raw.level ?? 0)) errors.push(`${c.id}: level mismatch (${c.level} vs ${raw.level})`);
    if (c.cost !== Number(raw.cost ?? 0)) errors.push(`${c.id}: cost mismatch (${c.cost} vs ${raw.cost})`);

    const rawAp = raw.ap_raw && raw.ap_raw !== '-' ? Number(String(raw.ap_raw).replace(/^\+/, '')) : 0;
    const rawHp = raw.hp_raw && raw.hp_raw !== '-' ? Number(String(raw.hp_raw).replace(/^\+/, '')) : 0;
    if (c.ap !== rawAp) errors.push(`${c.id}: AP mismatch (${c.ap} vs ${rawAp})`);
    if (c.hp !== rawHp) errors.push(`${c.id}: HP mismatch (${c.hp} vs ${rawHp})`);

    const rawTraits = (raw.traits as string[] | undefined) ?? [];
    if (JSON.stringify(c.traits) !== JSON.stringify(rawTraits)) {
      errors.push(`${c.id}: traits mismatch (${c.traits.join(',')} vs ${rawTraits.join(',')})`);
    }
  }
}

if (errors.length > 0) {
  console.error(`audit-cards FAILED (${errors.length} findings):`);
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(
  `audit-cards OK: ${CARD_LIST.length}/${CARD_LIST.length} cards verified (${fs.existsSync(RAW_PATH) ? 'against live docs/sources/cards.json' : 'CI structural mode'}), 0 defects.`
);
