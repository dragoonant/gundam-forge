import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/data/cards.ts';
import {
  PILOT_PROFILES,
  RIVAL_EXCHANGES,
  pickPilotDeployCallout,
  pickRivalClashExchange,
  resolvePilotName,
} from '../src/data/pilotQuotes.ts';
import { getPilotVoiceUrl } from '../src/data/pilotVoiceManifest.ts';

describe('Pilot Callout Quotes & Rival Banter coverage', () => {
  it('covers every single Pilot card and Command-as-Pilot card with >= 3 varied lines', () => {
    const pilotCards = Object.values(CARDS).filter(c => c.type === 'PILOT' || Boolean(c.commandPilotName));
    expect(pilotCards.length).toBeGreaterThanOrEqual(55);

    for (const c of pilotCards) {
      const name = resolvePilotName(c.id);
      expect(name, `Card ${c.id} should resolve a pilot name`).toBeTruthy();
      const profile = PILOT_PROFILES[name!];
      expect(profile, `Missing PILOT_PROFILES entry for "${name}" (${c.id})`).toBeDefined();
      expect(profile.deployLines.length, `${name} should have >= 3 deploy lines`).toBeGreaterThanOrEqual(3);
      const picked = pickPilotDeployCallout(c.id, false);
      expect(picked?.line.text.length).toBeGreaterThan(5);
    }
  });

  it('cycles non-repeating lines when the same pilot is played repeatedly', () => {
    const first = pickPilotDeployCallout('ST01-010', false)!.line.text;
    const second = pickPilotDeployCallout('ST01-010', false)!.line.text;
    expect(second).not.toBe(first);
  });

  it('resolves bidirectional rival clash banter for iconic rivals (Amuro vs Char, Banagher vs Full Frontal, etc.)', () => {
    expect(RIVAL_EXCHANGES.length).toBeGreaterThanOrEqual(30);

    // Amuro attacks Char
    const aToC = pickRivalClashExchange('ST01-010', 'ST03-011');
    expect(aToC).not.toBeNull();
    expect(aToC!.attackerName).toBe('Amuro Ray');
    expect(aToC!.defenderName).toBe('Char Aznable');

    // Char attacks Amuro (reverse direction!)
    const cToA = pickRivalClashExchange('ST03-011', 'ST01-010');
    expect(cToA).not.toBeNull();
    expect(cToA!.attackerName).toBe('Char Aznable');
    expect(cToA!.defenderName).toBe('Amuro Ray');

    // Banagher vs Full Frontal
    const bToF = pickRivalClashExchange('GD01-088', 'ST03-010');
    expect(bToF).not.toBeNull();

    // Non-rivals return null cleanly
    expect(pickRivalClashExchange('ST01-010', 'ST01-011')).toBeNull();
  });

  it('wires Japanese MP3 voiceover clips for every pilot deploy, link, and rival clash line', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    let checked = 0;
    for (const [pilotName, profile] of Object.entries(PILOT_PROFILES)) {
      if (profile.voicePending) continue;
      for (const line of [...profile.deployLines, ...(profile.linkLines ?? [])]) {
        const url = getPilotVoiceUrl(pilotName, line.text);
        expect(url, `Missing voice URL for ${pilotName}: ${line.text}`).toBeTruthy();
        const rel = url!.replace(/^\.\//, '').split('?')[0];
        const filePath = path.join(publicDir, rel);
        expect(fs.existsSync(filePath), `Missing MP3 file ${rel}`).toBe(true);
        expect(fs.statSync(filePath).size, `Empty MP3 file ${rel}`).toBeGreaterThan(4000);
        checked++;
      }
    }
    for (const pair of RIVAL_EXCHANGES) {
      for (const ex of pair.aToB) {
        expect(getPilotVoiceUrl(pair.pilotA, ex.attacker.text)).toBeTruthy();
        expect(getPilotVoiceUrl(pair.pilotB, ex.defender.text)).toBeTruthy();
        checked += 2;
      }
      for (const ex of pair.bToA) {
        expect(getPilotVoiceUrl(pair.pilotB, ex.attacker.text)).toBeTruthy();
        expect(getPilotVoiceUrl(pair.pilotA, ex.defender.text)).toBeTruthy();
        checked += 2;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(474);
  });
});
