import { expect, test, type Page } from '@playwright/test';
import { resolveCoinFlip } from './helpers.ts';

const SIZES = [
  { width: 3440, height: 1440 },
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
];

const HAND = (id: string) => `[data-geo="hand"] [data-card-id="${id}"]`;
const MINE = (id: string) => `[data-geo="my-units"] [data-card-id="${id}"]`;
const FOE = (id: string) => `[data-geo="opp-units"] [data-card-id="${id}"]`;
const SLOT = (n: number) => `[data-board-slot="s0-${n}"]`;
const FOE_WALL = '[data-geo="opp-shields"]';
const FIELD = '[data-board-zone="midline"]';

/** Close any announcement that is covering the board, the way an impatient player would. */
async function skipCallouts(page: Page) {
  for (let i = 0; i < 12 && (await page.locator('.gf-spotlight-backdrop, .gf-beat-skip').count()) > 0; i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(60);
  }
}

async function centre(page: Page, sel: string) {
  const el = page.locator(sel).first();
  await expect(el).toBeVisible();
  const b = (await el.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

async function drag(page: Page, from: string, to: string) {
  await skipCallouts(page);
  const a = await centre(page, from);
  const b = await centre(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}

async function openLesson(page: Page, id: string) {
  await page.goto('/');
  await page.getByTestId('mode-dojo').click();
  await page.getByTestId(`lesson-${id}`).click();
  await expect(page.getByTestId('lesson-coach')).toBeVisible();
}

/** Every lesson, played with the mouse exactly as the coach asks. */
type Move = (page: Page) => Promise<void>;
const play = (card: string, to: string): Move => p => drag(p, HAND(card), to);
const tap =
  (...sels: string[]): Move =>
  async p => {
    for (const sel of sels) {
      await skipCallouts(p);
      const c = await centre(p, sel);
      await p.mouse.click(c.x, c.y);
    }
  };
const endTurn = tap('[data-testid="end-turn-btn"]');
/** Point at a target on the board, then press Confirm if the board asks for it. */
const choose =
  (sel: string): Move =>
  async p => {
    await tap(sel)(p);
    const ok = p.getByTestId('board-target-confirm');
    if (await ok.isVisible().catch(() => false)) await ok.click();
  };

const attackUnit =
  (from: string, to: string): Move =>
  async p => {
    await tap(MINE(from), FOE(to))(p);
    const go = p.getByTestId('combat-forecast-proceed');
    await expect(go).toBeInViewport();
    await go.click();
  };

const SCRIPTS: Record<string, { after: number; do: Move }[]> = {
  resources: [
    { after: 0, do: play('ST01-005', SLOT(1)) },
    { after: 1, do: endTurn },
    { after: 3, do: play('ST01-001', SLOT(2)) },
  ],
  link: [
    { after: 0, do: play('ST01-001', SLOT(2)) },
    { after: 1, do: play('ST01-010', MINE('ST01-001')) },
    { after: 2, do: choose(FOE('ST03-003')) },
    { after: 3, do: attackUnit('ST01-001', 'ST03-003') },
  ],
  shields: [
    { after: 0, do: tap(MINE('ST01-001'), FOE_WALL) },
    { after: 1, do: tap(MINE('ST01-005'), FOE_WALL) },
    { after: 2, do: endTurn },
    {
      after: 3,
      do: async p => {
        await p.getByTestId('choice-modal').locator('.gf-card').first().click({ timeout: 15_000 });
        await p.getByTestId('choice-modal').locator('.gf-btn-primary').click();
      },
    },
  ],
  blocking: [
    { after: 0, do: endTurn },
    {
      after: 2,
      do: async p => {
        await expect(p.getByTestId('board-block-pass').or(p.getByTestId('block-modal'))).toBeVisible({ timeout: 15_000 });
        await choose(MINE('GD01-086'))(p);
      },
    },
  ],
  commands: [
    { after: 0, do: play('GD01-100', FIELD) },
    {
      after: 1,
      do: async p => {
        await endTurn(p);
        await tap('[data-testid="pass-action-btn"]')(p);
      },
    },
    {
      after: 2,
      do: async p => {
        await expect(p.locator('.gf-phase-tag')).toHaveText('COMBAT ACTION', { timeout: 15_000 });
        await play('ST03-013', FIELD)(p);
        await choose(FOE('ST03-003'))(p);
      },
    },
  ],
  keywords: [
    {
      after: 0,
      do: async p => {
        await p.locator('[data-geo="my-units"]').getByRole('button', { name: 'ACTIVATE' }).first().click();
        await choose(MINE('GD01-030'))(p);
      },
    },
    { after: 1, do: attackUnit('GD01-030', 'GD01-086') },
    { after: 2, do: attackUnit('GD05-055', 'ST07-003') },
    { after: 3, do: tap(MINE('GD02-053'), FOE_WALL) },
    { after: 4, do: endTurn },
  ],
  finish: [
    {
      after: 0,
      do: async p => {
        await play('ST02-014', FIELD)(p);
        await choose(FOE('GD01-086'))(p);
      },
    },
    { after: 1, do: tap(MINE('ST01-005'), FOE_WALL) },
    { after: 2, do: tap(MINE('ST01-001'), FOE_WALL) },
  ],
};

async function playLesson(page: Page, id: string) {
  for (const s of SCRIPTS[id]) {
    // Keep clearing announcements until the coach reaches this step
    await expect(async () => {
      await skipCallouts(page);
      await expect(page.locator('.gf-coach-dots .is-done')).toHaveCount(s.after, { timeout: 150 });
    }).toPass({ timeout: 20_000, intervals: [80] });
    await s.do(page);
  }
  await expect(async () => {
    await skipCallouts(page);
    await expect(page.locator('.gf-coach.is-complete')).toBeVisible({ timeout: 150 });
  }).toPass({ timeout: 20_000, intervals: [80] });
}

test.describe('Tutorial Dojo (Rule 38)', () => {
  for (const id of Object.keys(SCRIPTS)) {
    test(`lesson "${id}" can be played start to finish with the mouse`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.setViewportSize({ width: 1280, height: 720 });
      await openLesson(page, id);
      await expect(page.getByTestId('beacon').first()).toBeVisible();
      await playLesson(page, id);
      await page.screenshot({ path: `e2e-out/dojo-done-${id}.png` });
      await expect(page.getByTestId('match-end-modal')).toHaveCount(0);
      await page.getByTestId('lesson-next').click();
      if (id === 'finish') await expect(page.getByTestId('dojo-screen')).toBeVisible();
      else await expect(page.locator('.gf-coach:not(.is-complete)')).toBeVisible();
      expect(await page.evaluate(() => localStorage.getItem('gf-save'))).toBeNull();
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('gf-tutorial')!))).toEqual([id]);
      expect(errors).toEqual([]);
    });
  }

  test('lesson 1 explains every pin and every board area, then hands over to lesson 2', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await expect(page.getByTestId('mode-dojo')).toContainText('START HERE');
    await page.getByTestId('mode-dojo').click();
    await page.getByTestId('lesson-anatomy').click();
    for (const pin of await page.locator('[data-testid^="pin-"]').all()) {
      await pin.click();
      await expect(page.locator('.gf-anat-legend li.is-active')).toHaveCount(1);
    }
    await page.getByTestId('anatomy-to-board').click();
    const seen = new Set<string>();
    for (;;) {
      seen.add((await page.getByTestId('tour-info').locator('h3').textContent())!);
      if (await page.getByTestId('tour-next').isDisabled()) break;
      await page.getByTestId('tour-next').click();
    }
    expect(seen.size).toBe(await page.locator('.gf-tour-zone').count());
    await page.getByTestId('anatomy-next').click();
    await expect(page.getByTestId('lesson-coach')).toContainText('Resources & Deploying');
    await page.getByTestId('lesson-exit').click();
    await expect(page.getByTestId('dojo-progress')).toHaveText('1 of 8 done');
  });

  test('a wrong move is refused with a hint, a saved match survives, and Keep Playing hands over to the normal AI', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByTestId('mode-duel').click();
    await page.getByTestId('start-duel-btn').click();
    await resolveCoinFlip(page);
    await page.getByTestId('mulligan-keep').click();
    await page.waitForFunction(() => localStorage.getItem('gf-save') !== null);
    await page.waitForTimeout(400);
    const readSaved = () => page.evaluate(() => localStorage.getItem('gf-save'));

    await openLesson(page, 'link');
    const saved = await readSaved();
    await tap('[data-testid="end-turn-btn"]')(page);
    await expect(page.locator('.gf-coach-nudge')).toContainText('Deploy Gundam first');
    await playLesson(page, 'link');
    await page.getByTestId('lesson-keep').click();
    await expect(page.getByTestId('lesson-coach')).toHaveCount(0);
    await skipCallouts(page);
    await endTurn(page);
    await expect(async () => {
      await skipCallouts(page);
      await expect(page.locator('.gf-turn-pill')).toContainText('TURN 9', { timeout: 150 });
    }).toPass({ timeout: 25_000, intervals: [80] });
    expect(await readSaved()).toBe(saved);
    await page.getByRole('button', { name: 'MENU' }).click();
    await expect(page.getByTestId('dojo-screen')).toBeVisible();
    await page.getByTestId('dojo-back').click();
    await expect(page.getByTestId('continue-match-btn')).toBeVisible();
  });

  test('every Dojo screen fits all six screen sizes', async ({ page }) => {
    test.setTimeout(60_000);
    const sideways = () => page.evaluate(() => {
      const el = document.querySelector('.gf-screen, .gf-arena')!;
      return el.scrollWidth - el.clientWidth;
    });
    for (const s of SIZES) {
      const n = `${s.width}x${s.height}`;
      await page.setViewportSize(s);
      await page.goto('/');
      expect.soft(await sideways(), `title ${n}`).toBeLessThanOrEqual(1);
      await page.getByTestId('mode-dojo').click();
      expect.soft(await sideways(), `list ${n}`).toBeLessThanOrEqual(1);
      await page.getByTestId('lesson-anatomy').click();
      expect.soft(await sideways(), `cards ${n}`).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `e2e-out/dojo-cards-${n}.png` });
      await page.getByTestId('anatomy-to-board').click();
      expect.soft(await sideways(), `board ${n}`).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `e2e-out/dojo-board-${n}.png` });

      // The busiest lesson: five of your Units, two enemy Units and the coach strip
      await openLesson(page, 'keywords');
      await page.mouse.move(2, 2);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `e2e-out/dojo-lesson7-${n}.png` });
      const problems = await page.evaluate(() => {
        const zones = [...document.querySelectorAll<HTMLElement>('[data-geo]')]
          .map(e => ({ n: e.dataset.geo!, r: e.getBoundingClientRect() }))
          .filter(z => z.r.width > 0);
        const out: string[] = [];
        for (const { n, r } of zones)
          if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`${n} leaves the screen`);
        zones.forEach((a, i) =>
          zones.slice(i + 1).forEach(b => {
            const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
            const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
            if (ox > 1.5 && oy > 1.5) out.push(`${a.n} overlaps ${b.n}`);
          })
        );
        const text = document.querySelector('.gf-coach-text')!;
        if (text.scrollHeight > text.clientHeight + 2) out.push('coach text is cut off');
        return out;
      });
      expect.soft(problems, `lesson ${n}`).toEqual([]);
    }
  });

  test('a lesson also works on a phone screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openLesson(page, 'link');
    await playLesson(page, 'link');
    await page.screenshot({ path: 'e2e-out/dojo-done-phone.png' });
    await expect(page.getByTestId('lesson-next')).toBeInViewport();
  });
});
