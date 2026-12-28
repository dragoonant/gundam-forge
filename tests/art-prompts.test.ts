import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS build tool without type declarations
import { lintScenes } from '../tools/art/lint-prompts.mjs';
// @ts-expect-error plain JS build tool without type declarations
import { loadScenes } from '../tools/art/scene-prompts.mjs';

const real = Object.values(loadScenes()) as Record<string, string>[];
const scene = (n: number, over: Record<string, string> = {}) => ({ ...real[n], ...over });

describe('card scene check (Rule 41)', () => {
  it('accepts scenes that each have their own place', () => {
    expect(lintScenes({ a: scene(1), b: scene(2), c: scene(3), d: scene(4) })).toEqual([]);
  });
  it('rejects a shared backdrop, even when it is worded slightly differently per card', () => {
    const shared = (n: number) => scene(n, { setting: `starlit blue orbital space colony backdrop with trails ${'abcd'[n - 1]}` });
    const problems = lintScenes({ a: shared(1), b: shared(2), c: shared(3), d: shared(4) }).join('\n');
    expect(problems).toContain('is repeated on 4 cards');
    expect(lintScenes({ a: scene(1), b: scene(2, { setting: scene(1).setting }) }).join()).toContain('same setting as a');
  });
  it('rejects vague scenes, unknown cards and lettering bait', () => {
    expect(lintScenes({ a: scene(1, { light: 'day' }) }).join()).toContain('light is missing or too vague');
    expect(lintScenes({ a: scene(1) }, new Set(['b'])).join()).toContain('no such card');
    expect(lintScenes({ a: scene(1, { setting: 'a neon street with a giant billboard' }) }).join()).toContain('invites painted lettering');
  });
});
