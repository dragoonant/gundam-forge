/**
 * Single source of truth for what this build is called (Rule 42).
 * Bump both fields on every notable update; `tests/release.test.ts` keeps package.json in step.
 */
export const RELEASE = {
  version: '0.16.1',
  title: 'Chibi Pilots & AI Cut-Ins',
} as const;

export const RELEASE_LABEL = `v${RELEASE.version} · ${RELEASE.title}`;
