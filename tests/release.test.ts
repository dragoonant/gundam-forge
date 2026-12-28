import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RELEASE } from '../src/release.ts';

const readJson = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

describe('Rule 42: one release name for the whole project', () => {
  it('src/release.ts, package.json and package-lock.json agree', () => {
    expect(RELEASE.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(readJson('../package.json').version).toBe(RELEASE.version);
    expect(readJson('../package-lock.json').version).toBe(RELEASE.version);
  });

  it('has a short human title (2–5 words)', () => {
    const words = RELEASE.title.trim().split(/\s+/);
    expect(words.length).toBeGreaterThanOrEqual(2);
    expect(words.length).toBeLessThanOrEqual(5);
  });
});
