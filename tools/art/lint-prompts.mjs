#!/usr/bin/env node
/**
 * Rule 41 gate: every card scene must be its own place. Fails on
 *  - a scene without a subject, setting, light or camera, or for an unknown card
 *  - words that make image models paint lettering
 *  - two cards with the same setting, light or camera
 *  - any run of 6+ identical words used by more than 3 cards
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadScenes, panelPrompt } from './scene-prompts.mjs';

const TEXT_MAGNETS = /\b(text|letters?|lettering|words?|logo|emblem|sign|signs|signage|banner|poster|billboard|label|title|caption|card|trading card|number|numbers|numerals?|graffiti|newspaper|book cover|screen readout)\b/i;
const FIELDS = ['subject', 'setting', 'light', 'camera'];
const RUN = 6;
const MAX_CARDS_PER_RUN = 3;

const words = s => s.toLowerCase().replace(/[^a-z0-9' -]/g, ' ').split(/\s+/).filter(Boolean);

export function lintScenes(scenes, knownIds) {
  const problems = [];
  const seen = { setting: new Map(), light: new Map(), camera: new Map() };
  const runs = new Map();
  for (const [id, s] of Object.entries(scenes)) {
    if (knownIds && !knownIds.has(id)) problems.push(`${id}: no such card`);
    if (!['unit', 'pilot', 'scene'].includes(s.kind)) problems.push(`${id}: kind must be unit, pilot or scene`);
    for (const f of FIELDS) {
      if (typeof s[f] !== 'string' || words(s[f]).length < 4) {
        problems.push(`${id}: ${f} is missing or too vague`);
        continue;
      }
      const magnet = s[f].match(TEXT_MAGNETS);
      if (magnet) problems.push(`${id}: "${magnet[0]}" in ${f} invites painted lettering`);
      if (seen[f]) {
        const key = words(s[f]).join(' ');
        if (seen[f].has(key)) problems.push(`${id}: same ${f} as ${seen[f].get(key)}`);
        else seen[f].set(key, id);
      }
    }
    if (problems.some(p => p.startsWith(`${id}: `) && p.includes('missing'))) continue;
    const w = words(panelPrompt(s));
    for (let i = 0; i + RUN <= w.length; i++) {
      const key = w.slice(i, i + RUN).join(' ');
      if (!runs.has(key)) runs.set(key, new Set());
      runs.get(key).add(id);
    }
  }
  for (const [run, ids] of runs)
    if (ids.size > MAX_CARDS_PER_RUN) problems.push(`"${run}" is repeated on ${ids.size} cards: ${[...ids].slice(0, 5).join(', ')}`);
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = fs.readFileSync(new URL('../../src/data/cards.ts', import.meta.url), 'utf8');
  const known = new Set([...src.matchAll(/^ {2}"([A-Z0-9]+-\d+)": \{/gm)].map(m => m[1]));
  const scenes = loadScenes();
  const problems = lintScenes(scenes, known);
  if (problems.length) {
    console.error(`lint-prompts FAILED:\n  - ${problems.join('\n  - ')}`);
    process.exit(1);
  }
  console.log(`lint-prompts OK: ${Object.keys(scenes).length} bespoke scenes, no repeated backdrops (Rule 41).`);
}
