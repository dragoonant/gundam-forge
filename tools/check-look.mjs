#!/usr/bin/env node
/**
 * Rule 21 + Rule 8 + Rule 24 + Rule 29 automated look & UI hygiene check.
 * Ensures Gundam Forge's Anime Mecha Cel Collector skin is visually unique
 * (distinct from Poke Forge, Lorecannae, Magitek Wars, Xross Forge),
 * has zero pixel-look fonts, obeys Rule 24 mobile no-select, and has zero Rule 8 native tooltips.
 */
import fs from 'node:fs';
import path from 'node:path';

const errors = [];

const cssPath = 'src/client/styles.css';
if (fs.existsSync(cssPath)) {
  const css = fs
    .readdirSync('src/client')
    .filter(f => f.endsWith('.css'))
    .map(f => fs.readFileSync(path.join('src/client', f), 'utf8'))
    .join('\n');
  const bannedCss = [
    { pattern: /Cinzel|Alegreya|Press Start 2P|Silkscreen|VT323/i, why: 'Sibling/pixel typeface not allowed in Anime Mecha Cel Collector UI' },
    { pattern: /image-rendering:\s*pixelated/i, why: 'Rule 29: never pixel-look interface' },
    { pattern: /filigree|parchment|clockface|rec-ticker|pokeball|stadium-ring/i, why: 'Rule 21: must not reuse Lorecannae / Magitek Wars / Xross Forge / Poke Forge skin tokens' },
  ];
  for (const b of bannedCss) {
    if (b.pattern.test(css)) errors.push(`src/client/*.css matched ${b.pattern}: ${b.why}`);
  }
  if (!css.includes('user-select: none') || !css.includes('-webkit-touch-callout: none')) {
    errors.push('styles.css missing Rule 24 mobile no-select block');
  }
} else {
  errors.push('Missing src/client/styles.css');
}

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (ent.name.endsWith('.tsx')) {
      const txt = fs.readFileSync(p, 'utf8');
      if (/\btitle\s*=\s*["'{]/.test(txt)) {
        errors.push(`${p}: contains native title= tooltip attribute (Rule 8 violation)`);
      }
      if (/<title[\s>]/.test(txt)) {
        errors.push(`${p}: contains SVG/HTML <title> tooltip tag (Rule 8 violation)`);
      }
    }
  }
}
walk('src');

if (errors.length > 0) {
  console.error(`check-look FAILED (${errors.length} errors):`);
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}
console.log('check-look OK: Anime Mecha Cel Collector skin unique (Rule 21), zero native tooltips (Rule 8), Rule 24/29 verified.');
