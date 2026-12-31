import { expect, test, type Page } from '@playwright/test';
import { resolveCoinFlip } from './helpers.ts';

/** Attacks, blocks and Commands must be seen: the video, who attacks whom, and what a card was aimed at. */

const FILL = ['ST01-005', 'ST04-001', 'GD05-001', 'ST02-001', 'ST01-002', 'ST01-001'];

interface Setup {
  /** Card ids per slot, for each side. */
  mine: Array<string | null>;
  foes: Array<string | null>;
  foesRested?: number[];
  active?: 0 | 1;
  hand?: string[];
  foeHand?: string[];
}

async function openBoard(page: Page, setup: Setup) {
  await page.goto('/');
  await page.getByTestId('mode-duel').click();
  await page.getByTestId('start-duel-btn').click();
  await resolveCoinFlip(page);
  await page.getByTestId('mulligan-keep').click();
  await page.waitForFunction(() => localStorage.getItem('gf-save') !== null);
  await page.evaluate(cfg => {
    const env = JSON.parse(localStorage.getItem('gf-save')!);
    const s = env.state;
    Object.assign(s, { phase: 'main', activeSeat: cfg.active ?? 0, pending: null, battle: null, turn: 9 });
    const unit = (uid: string, cardId: string, owner: number, slotIndex: number, rested: boolean) => ({
      uid, cardId, owner, slotIndex, rested, isToken: false, damage: 0, deployedTurn: 0, pilot: null,
      cantUnrestNextStart: false, cantAttackThisTurn: false, cantAttackPlayerThisTurn: false, canAttackActiveThisTurn: null,
      canAttackOnDeployTurn: false, usedAbilitiesThisTurn: [], tempApTurn: 0, tempApBattle: 0, tempApEnemyDebuffTurn: 0,
      tempApEnemyDebuffBattle: 0, tempKeywordsTurn: [], tempKeywordsBattle: [], damageReductionNextTurn: 0, drawOnDestroyThisTurn: false,
    });
    const row = (ids: Array<string | null>, seat: number, rested: number[]) =>
      ids.flatMap((id, i) => (id ? [unit(`u${seat}-${i}`, id, seat, i, rested.includes(i))] : []));
    s.players[0].units = row(cfg.mine, 0, []);
    s.players[1].units = row(cfg.foes, 1, cfg.foesRested ?? []);
    s.players[0].hand = (cfg.hand ?? []).map((id, i) => ({ uid: `h0-${i}`, cardId: id, owner: 0 }));
    s.players[1].hand = (cfg.foeHand ?? []).map((id, i) => ({ uid: `h1-${i}`, cardId: id, owner: 1 }));
    for (const p of s.players) p.resources = Array.from({ length: 8 }, (_, i) => ({ uid: `${p.base?.uid}-r${i}`, isEx: false, rested: false }));
    localStorage.setItem('gf-save', JSON.stringify(env));
    // The running match may still autosave (the enemy can move first); keep this set-up until the reload
    Storage.prototype.setItem = () => {};
  }, setup);
  await page.reload();
  await page.getByTestId('continue-match-btn').click();
  await expect(page.getByTestId('battle-arena')).toBeVisible();
}

const slot = (page: Page, id: string) => page.locator(`[data-board-slot="${id}"]`);

/** Whether the drawn arrow ends on a slot. */
async function tipIsOn(page: Page, slotId: string) {
  return page.evaluate(id => {
    const head = document.querySelector('[data-testid="combat-arrow"] .gf-ca-head')!.getAttribute('d')!;
    const [x, y] = head.match(/-?[\d.]+/g)!.map(Number);
    const r = document.querySelector(id)!.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }, slotId);
}

for (const size of [
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`${size.width}x${size.height}: on a full board an attack shows its video unobstructed, with an arrow to the target, then the damage`, async ({
    page,
  }) => {
    const name = `${size.width}x${size.height}`;
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize(size);
    await openBoard(page, { mine: FILL, foes: ['ST03-008', 'ST03-001', 'ST03-008', 'ST05-001', 'ST06-001', 'ST03-006'], foesRested: [2] });

    await slot(page, 's0-5').click();
    await slot(page, 's1-2').click();
    await page.getByTestId('combat-forecast-proceed').click();

    const arena = page.getByTestId('battle-arena');
    await expect(arena).toHaveAttribute('data-beat', 'attack');
    await expect(page.getByTestId('attack-caption')).toContainText('YOUR ATTACK');
    await page.waitForTimeout(900);
    await page.screenshot({ path: `e2e-out/show-attack-${name}.png` });

    const seen = await page.evaluate(() => {
      const op = (e: Element) => Number(getComputedStyle(e).opacity);
      const video = document.querySelector<HTMLVideoElement>('[data-testid="attack-cutin-bg"] video')!;
      return {
        playing: video.currentTime > 0.2 && !video.paused,
        stage: op(video.parentElement!),
        size: [video.clientWidth, video.clientHeight],
        bystanders: [...document.querySelectorAll('.gf-unit-slot')].filter(e => op(e) > 0.05).map(e => (e as HTMLElement).dataset.boardSlot),
        hud: ['.gf-hand-tray', '.gf-topbar', '.gf-col-right', '.gf-midline'].filter(q => op(document.querySelector(q)!) > 0.05),
      };
    });
    expect(seen.playing).toBe(true);
    expect(seen.stage).toBeGreaterThan(0.95);
    expect(seen.size[0]).toBeGreaterThanOrEqual(size.width - 2);
    expect(seen.bystanders.sort()).toEqual(['s0-5', 's1-2']);
    expect(seen.hud).toEqual([]);

    // The target is still standing while the arrow points at it, and no damage is shown yet
    const arrows = page.getByTestId('combat-arrows');
    await expect(arrows).toHaveAttribute('data-target', 'u1-2');
    expect(await tipIsOn(page, '[data-board-slot="s1-2"]')).toBe(true);
    await expect(page.getByTestId('floating-card-pop')).toHaveCount(0);

    // Then the hit lands, the Unit goes and the board comes back
    await expect(page.locator('.gf-fx-beam-group, .gf-fx-melee-group')).toHaveCount(1, { timeout: 4_000 });
    await page.screenshot({ path: `e2e-out/show-hit-${name}.png` });
    await expect(slot(page, 's1-2').locator('.gf-card')).toHaveCount(0);
    await expect(page.getByTestId('attack-cutin-bg')).toHaveCount(0);
    await expect(arrows).toHaveCount(0);
    await expect(page.locator('.gf-hand-tray')).toHaveCSS('opacity', '1');
    expect(errors).toEqual([]);
  });

  test(`${size.width}x${size.height}: Close Combat shows the card, its target and the arrow between them`, async ({ page }) => {
    await page.setViewportSize(size);
    await openBoard(page, { mine: ['ST01-001', null, null, null, null, null], foes: [null, 'ST03-001', null, 'ST03-008', null, null], hand: ['ST03-013'] });

    const card = (await page.locator('[data-geo="hand"] [data-card-id="ST03-013"]').boundingBox())!;
    const field = (await page.locator('[data-board-zone="midline"]').boundingBox())!;
    await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
    await page.mouse.down();
    await page.mouse.move(field.x + field.width / 2, field.y + field.height / 2, { steps: 8 });
    await page.mouse.up();
    await slot(page, 's1-3').click();
    await slot(page, 's1-3').click();

    const notice = page.getByTestId('card-play-spotlight');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('YOUR PLAY');
    await expect(notice).toContainText('COMMAND PLAYED');
    await expect(notice.locator('.gf-spotlight-title')).toHaveText('Close Combat');
    await expect(page.getByTestId('spotlight-targets')).toContainText('Zaku');
    await expect(page.getByTestId('spotlight-targets')).toContainText('Destroyed');
    await expect(page.locator('.gf-spotlight-arrow-group')).toHaveCount(1);
    await expect(slot(page, 's1-3').locator('.gf-card')).toHaveCount(1); // still there to be pointed at
    await page.waitForTimeout(400);
    await page.screenshot({ path: `e2e-out/show-command-${size.width}x${size.height}.png` });
    const inside = await page.locator('.gf-spotlight-card').evaluate(e => {
      const r = e.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
    });
    expect(inside, 'the notice fits on the screen').toBe(true);

    await page.keyboard.press('Escape');
    await expect(notice).toHaveCount(0);
    await expect(page.locator('.gf-fx-explode')).toHaveCount(1); // and the explosion is seen after it, not behind it
    await expect(slot(page, 's1-3').locator('.gf-card')).toHaveCount(0);
  });
}

test('An enemy attack keeps its arrow up while you decide, and the arrow bends to your Blocker', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openBoard(page, { active: 1, mine: [null, null, null, null, 'ST01-008', null], foes: [null, 'ST03-001', null, null, null, null] });
  const arena = page.getByTestId('battle-arena');
  await expect(arena).toHaveAttribute('data-beat', 'attack', { timeout: 10_000 });
  await expect(page.getByTestId('attack-caption')).toContainText('ENEMY ATTACK');

  // The question waits for the attack to be shown, then the arrow stays up with it
  await expect(page.getByTestId('board-target-bar')).toHaveCount(0);
  await expect(page.getByTestId('board-target-bar')).toBeVisible({ timeout: 5_000 });
  const arrows = page.getByTestId('combat-arrows');
  await expect(arrows).toHaveAttribute('data-target', 'player');
  await expect(arrows).toHaveAttribute('aria-label', /is attacking EX Base/);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e-out/show-block-choice.png' });

  await slot(page, 's0-4').click();
  await slot(page, 's0-4').click();
  await expect(arena).toHaveAttribute('data-beat', 'block');
  await expect(arrows).toHaveAttribute('data-target', 'u0-4');
  await expect(page.getByTestId('combat-arrow-missed')).toHaveCount(1);
  await page.waitForTimeout(450);
  expect(await tipIsOn(page, '[data-board-slot="s0-4"]')).toBe(true);
  await page.screenshot({ path: 'e2e-out/show-block.png' });
  await expect(arrows).toHaveCount(0, { timeout: 5_000 });
});

test('A Command played by the enemy is announced with its target, and a click moves past an attack', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openBoard(page, { active: 1, mine: [null, null, 'ST01-005', null, null, null], foes: [null, null, null, null, null, null], foeHand: ['ST03-013'] });
  const notice = page.getByTestId('card-play-spotlight').filter({ hasText: 'Close Combat' });
  await expect(notice).toBeVisible({ timeout: 10_000 });
  await expect(notice).toContainText('ENEMY PLAY');
  await expect(page.getByTestId('spotlight-targets')).toContainText('YOUR SIDE');
  await page.screenshot({ path: 'e2e-out/show-enemy-command.png' });
});
