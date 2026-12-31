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

/** The busiest legal-looking board: 6 v 6 Units, both Bases, 15 Resources, 10 cards in hand, every pile filled. */
async function openFullBoard(page: Page) {
  await page.goto('/');
  await page.getByTestId('mode-duel').click();
  await page.getByTestId('start-duel-btn').click();
  await resolveCoinFlip(page);
  await page.getByTestId('mulligan-keep').click();
  await page.waitForFunction(() => localStorage.getItem('gf-save') !== null);
  await page.evaluate(() => {
    const env = JSON.parse(localStorage.getItem('gf-save')!);
    const s = env.state;
    Object.assign(s, { phase: 'main', activeSeat: 0, pending: null, battle: null, turn: 9 });
    const unit = (uid: string, cardId: string, owner: number, slotIndex: number, rested: boolean, pilot: string | null) => ({
      uid, cardId, owner, slotIndex, rested, isToken: false, damage: slotIndex % 3 === 1 ? 1 : 0, deployedTurn: 0,
      pilot: pilot ? { uid: `${uid}-p`, cardId: pilot, owner } : null,
      cantUnrestNextStart: false, cantAttackThisTurn: false, cantAttackPlayerThisTurn: false, canAttackActiveThisTurn: null,
      canAttackOnDeployTurn: false, usedAbilitiesThisTurn: [], tempApTurn: 0, tempApBattle: 0, tempApEnemyDebuffTurn: 0,
      tempApEnemyDebuffBattle: 0, tempKeywordsTurn: [], tempKeywordsBattle: [], damageReductionNextTurn: 0, drawOnDestroyThisTurn: false,
    });
    const mine = ['ST01-001', 'ST01-005', 'ST04-001', 'GD05-001', 'ST02-001', 'ST01-002'];
    const foes = ['ST03-008', 'ST03-001', 'GD05-052', 'ST05-001', 'ST06-001', 'ST03-006'];
    const bases = ['ST01-015', 'ST03-015'];
    for (const seat of [0, 1]) {
      const p = s.players[seat];
      p.units = (seat === 0 ? mine : foes).map((id, i) => unit(`fb-${seat}-${i}`, id, seat, i, i === 2 || i === 4, i === 0 ? 'ST01-010' : null));
      p.base = { uid: `fb-b${seat}`, cardId: bases[seat], isToken: false, owner: seat, rested: false, damage: 1, usedAbilitiesThisTurn: [] };
      while (p.hand.length < 10) p.hand.push(p.deck.pop());
      if (p.shields.length === 0) p.shields = p.deck.splice(0, 6);
      if (seat === 1) p.shields = p.shields.slice(0, 4);
      p.trash = p.deck.splice(0, 9);
      p.exile = p.deck.splice(0, 3);
      p.resources = Array.from({ length: 15 }, (_, i) => ({ uid: `fb-r${seat}-${i}`, isEx: i >= 10, rested: i % 4 === 0 }));
    }
    localStorage.setItem('gf-save', JSON.stringify(env));
    // The running match may still autosave (the enemy can move first); keep this set-up until the reload
    Storage.prototype.setItem = () => {};
  });
  await page.reload();
  await page.getByTestId('continue-match-btn').click();
  await expect(page.getByTestId('battle-arena')).toBeVisible();
}

test.describe('Battle board (Rules 28, 30, 39)', () => {
  test('a completely full board fits all six screen sizes: no overlap, no clipping, matching rails, readable minimum sizes', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize(SIZES[2]);
    await openFullBoard(page);

    await page.mouse.move(2, 2);
    for (const size of SIZES) {
      const name = `${size.width}x${size.height}`;
      await page.setViewportSize(size);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `e2e-out/board-full-${name}.png` });
      const m = await page.evaluate(() => {
        const box = (e: Element) => {
          const r = e.getBoundingClientRect();
          return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
        };
        const zones = [...document.querySelectorAll<HTMLElement>('[data-geo]')].map(e => ({ n: e.dataset.geo!, ...box(e) }));
        const problems: string[] = [];
        for (const z of zones) {
          if (z.w < 8 || z.h < 8) problems.push(`${z.n} collapsed`);
          if (z.l < -1 || z.t < -1 || z.r > innerWidth + 1 || z.b > innerHeight + 1) problems.push(`${z.n} leaves the screen`);
        }
        for (let i = 0; i < zones.length; i++)
          for (let j = i + 1; j < zones.length; j++) {
            const [a, b] = [zones[i], zones[j]];
            const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l);
            const oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
            if (ox > 1.5 && oy > 1.5) problems.push(`${a.n} overlaps ${b.n} by ${Math.round(ox)}x${Math.round(oy)}`);
          }
        // Nothing drawn inside a zone may stick out of it (rotated rested cards may lean a little)
        for (const zoneEl of document.querySelectorAll<HTMLElement>('[data-geo]:not([data-geo="topbar"])')) {
          const z = box(zoneEl);
          for (const child of zoneEl.querySelectorAll('.gf-card, .gf-pile-btn, .gf-res-cell, .gf-shield-cell, .gf-lever-text, .gf-zone-label')) {
            const lean = child.classList.contains('is-rested') ? 14 : 2;
            const c = box(child);
            if (c.l < z.l - lean || c.r > z.r + lean || c.t < z.t - lean || c.b > z.b + lean)
              problems.push(`${zoneEl.dataset.geo}: ${child.className} sticks out`);
          }
        }
        const doc = document.documentElement;
        if (doc.scrollWidth > innerWidth || doc.scrollHeight > innerHeight) problems.push('page scrolls');
        const w = (sel: string) => document.querySelector(sel)!.getBoundingClientRect().width;
        return {
          problems: [...new Set(problems)],
          leftRail: w('.gf-col-left'),
          rightRail: w('.gf-col-right'),
          base: w('.gf-my-shield-zone .gf-card'),
          pile: w('.gf-my-deck .gf-pile-stack'),
          hand: w('.gf-hand-card'),
          unit: w('[data-board-slot="s0-0"] .gf-card'),
          deckLeftOfHand:
            document.querySelector('[data-geo="my-deck"]')!.getBoundingClientRect().right <=
            document.querySelector('[data-geo="hand"]')!.getBoundingClientRect().left + 1,
          discardRightOfHand:
            document.querySelector('[data-geo="my-discard"]')!.getBoundingClientRect().left >=
            document.querySelector('[data-geo="hand"]')!.getBoundingClientRect().right - 1,
        };
      });
      expect.soft(m.problems, name).toEqual([]);
      expect.soft(Math.abs(m.leftRail - m.rightRail), `${name} rails match`).toBeLessThan(1);
      expect.soft(m.deckLeftOfHand && m.discardRightOfHand, `${name} hand sits between deck and discard`).toBe(true);
      expect.soft(m.unit, `${name} unit card`).toBeGreaterThan(size.height >= 1080 ? 170 : size.width >= 1024 ? 100 : 62);
      expect.soft(m.base, `${name} base card`).toBeGreaterThan(size.height >= 1080 ? 130 : size.width >= 1024 ? 100 : 50);
      expect.soft(m.hand, `${name} hand card`).toBeGreaterThan(size.height >= 1080 ? 150 : 58);
      expect.soft(m.pile, `${name} pile`).toBeGreaterThan(size.height >= 1080 ? 84 : 30);
    }
    expect(errors).toEqual([]);
  });

  test('the playmat is a real picture, Bases light their half, and every pile on both sides opens', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await openFullBoard(page);
    await expect.poll(() => page.getByTestId('playmat').evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(400);
    await expect(page.getByTestId('atmo-my')).toHaveAttribute('data-atmo', 'live');
    await expect(page.getByTestId('atmo-opp')).toHaveAttribute('data-atmo', 'live');
    for (const label of [/^DECK: \d/, /^TRASH: 9 cards, top card/, /^EXILE: 3/, /^FOE TRASH: 9/, /^FOE EXILE: 3/]) {
      await page.getByRole('button', { name: label }).click();
      await expect(page.getByTestId('pile-viewer-modal')).toBeVisible();
      await page.getByTestId('pile-viewer-modal').getByRole('button', { name: 'CLOSE' }).click();
    }
    // The enemy draw pile only ever gives its count
    await page.getByRole('button', { name: /^FOE DECK: \d/ }).click();
    await expect(page.getByTestId('pile-viewer-modal')).toHaveCount(0);
    await expect(page.getByTestId('battle-toast')).toContainText('face-down');
  });
});
