import { CARDS, CARD_LIST } from '../src/data/cards.ts';
import { DECKS, expandDeck } from '../src/data/decks.ts';
import { DEFECTS } from '../src/data/defects.ts';
import { IMPLEMENTED_CARD_IDS } from '../src/engine/effects.ts';

const errors: string[] = [];

if (Object.keys(DEFECTS).length > 0) {
  errors.push(`DEFECTS register is non-empty (${Object.keys(DEFECTS).join(', ')})`);
}

for (const c of CARD_LIST) {
  if (!IMPLEMENTED_CARD_IDS.has(c.id)) {
    errors.push(`Card ${c.id} (${c.name}) missing from IMPLEMENTED_CARD_IDS`);
  }
  if (c.level < 0 || c.cost < 0) errors.push(`Card ${c.id}: negative level/cost`);
}

if (DECKS.length < 10) {
  errors.push(`Expected at least 10 decks, got ${DECKS.length}`);
}

const seenDeckIds = new Set<string>();
for (const d of DECKS) {
  if (seenDeckIds.has(d.id)) errors.push(`Duplicate deck id: ${d.id}`);
  seenDeckIds.add(d.id);

  if (!CARDS[d.featuredCardId]) errors.push(`Deck ${d.id}: unknown featuredCardId ${d.featuredCardId}`);

  const expanded = expandDeck(d.entries);
  if (expanded.length !== 50) {
    errors.push(`Deck ${d.id} (${d.name}): expected 50 cards, got ${expanded.length}`);
  }

  const colors = new Set<string>();
  const counts = new Map<string, number>();
  for (const cardId of expanded) {
    const def = CARDS[cardId];
    if (!def) {
      errors.push(`Deck ${d.id}: unknown card ${cardId}`);
      continue;
    }
    if (DEFECTS[cardId]) {
      errors.push(`Deck ${d.id}: contains defective card ${cardId}: ${DEFECTS[cardId]}`);
    }
    colors.add(def.color);
    counts.set(cardId, (counts.get(cardId) ?? 0) + 1);
  }
  if (colors.size > 2) errors.push(`Deck ${d.id}: exceeds 2 colors (${[...colors].join(', ')})`);
  for (const [cid, n] of counts) {
    if (n > 4) errors.push(`Deck ${d.id}: ${cid} has ${n} copies (max 4)`);
  }
}

if (errors.length > 0) {
  console.error(`validate-data FAILED (${errors.length} errors):`);
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(`validate-data OK: ${DECKS.length} valid 50-card decks, ${CARD_LIST.length} unique cards, 0 defects.`);
