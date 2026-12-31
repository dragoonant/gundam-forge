import { expect, test } from '@playwright/test';
import { DECKS } from '../../src/data/decks.ts';
import { resolveCoinFlip } from './helpers.ts';
import { RELEASE_LABEL } from '../../src/release.ts';

test.describe('Gundam Forge — E2E Verification (Rules 8, 21-24, 28-36)', () => {
  test('Title screen, zero console errors, zero tooltips, Rule 24 mobile no-select, & multi-viewport fit with Continue active', async ({
    browser,
  }) => {
    const viewports = [
      { name: 'desktop-1280', width: 1280, height: 720 },
      { name: 'desktop-1920', width: 1920, height: 1080 },
      { name: 'tablet-1024', width: 1024, height: 768 },
      { name: 'tablet-900', width: 900, height: 675 },
      { name: 'phone-portrait', width: 390, height: 844 },
      { name: 'phone-landscape', width: 844, height: 390 },
    ];

    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', err => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    // Quick Duel vs AI must be the first and largest mode button (ahead of Tutorial Dojo)
    const titleOrder = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll('[data-testid="mode-grid"] button')];
      const duel = document.querySelector('[data-testid="mode-duel"]')?.getBoundingClientRect();
      const dojo = document.querySelector('[data-testid="mode-dojo"]')?.getBoundingClientRect();
      return {
        firstId: buttons[0]?.getAttribute('data-testid'),
        secondId: buttons[1]?.getAttribute('data-testid'),
        duelWidth: duel?.width ?? 0,
        dojoWidth: dojo?.width ?? 0,
      };
    });
    expect(titleOrder.firstId).toBe('mode-duel');
    expect(titleOrder.secondId).toBe('mode-dojo');
    expect(titleOrder.duelWidth).toBeGreaterThan(titleOrder.dojoWidth);
    await page.screenshot({ path: 'e2e-out/title-desktop.png' });

    // Start a duel briefly so gf-save is created (Rule 22 Continue banner active on Title!)
    await page.getByTestId('mode-duel').click();
    await expect(page.getByTestId('deck-picker')).toBeVisible();
    await expect(page.getByTestId('player-hangar-bay')).toBeVisible();
    await expect(page.getByTestId('opp-hangar-bay')).toBeVisible();
    await expect(page.getByTestId('matchup-telemetry')).toBeVisible();
    await page.screenshot({ path: 'e2e-out/picker-desktop.png' });

    // Verify Concept C animated hero videos, carousel cycling & Peek 50-card visual modal
    const pHeroVideo = page.getByTestId('player-hero-video');
    const oHeroVideo = page.getByTestId('opp-hero-video');
    await expect(pHeroVideo).toBeVisible();
    await expect(oHeroVideo).toBeVisible();
    const firstPlayerVideoSrc = await pHeroVideo.getAttribute('src');
    expect(firstPlayerVideoSrc).toMatch(/^\.\/video\/attacks\/.+\.mp4\?v=[a-f0-9]{8}$/);
    expect(await oHeroVideo.getAttribute('src')).toMatch(/^\.\/video\/attacks\/.+\.mp4\?v=[a-f0-9]{8}$/);

    await page.getByRole('button', { name: 'Next player deck' }).click();
    const secondPlayerVideoSrc = await page.getByTestId('player-hero-video').getAttribute('src');
    expect(secondPlayerVideoSrc).not.toBe(firstPlayerVideoSrc);
    await page.getByTestId('peek-player-deck').click();
    await expect(page.getByTestId('deck-peek-modal')).toBeVisible();
    await page.getByRole('button', { name: 'CLOSE' }).click();
    await expect(page.getByTestId('deck-peek-modal')).toHaveCount(0);

    await page.getByTestId('start-duel-btn').click();
    // Official GCG Q9: Pre-mulligan coin flip hides hand face-down until winner chooses 1st/2nd
    await expect(page.getByTestId('coin-flip-modal')).toBeVisible();
    await expect(page.locator('[data-testid="player-hand"] .gf-hand-fan .gf-card-back-svg')).toHaveCount(5);
    await expect(page.locator('[data-testid="player-hand"] .gf-hand-fan .gf-card')).toHaveCount(0);
    await resolveCoinFlip(page, { prefer: 'second', screenshotPath: 'e2e-out/coin-flip.png' });
    await expect(page.getByTestId('mulligan-modal')).toBeVisible({ timeout: 6_000 });
    await expect(page.getByTestId('mulligan-turn-order')).toContainText(/GOING (FIRST|SECOND)/);
    await page.screenshot({ path: 'e2e-out/mulligan-order.png' });
    await page.getByTestId('mulligan-keep').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'e2e-out/battle-desktop.png' });

    // Return to Title and verify Continue banner + zero horizontal overflow across all 6 viewports
    if ((await page.getByTestId('card-play-spotlight').count()) > 0) {
      await page.mouse.click(40, 220);
      await expect(page.getByTestId('card-play-spotlight')).toHaveCount(0);
    }
    await page.getByRole('button', { name: 'MENU' }).click();
    await expect(page.getByTestId('continue-banner')).toBeVisible();

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(120);
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const bodyStyle = getComputedStyle(document.body);
        const titled = document.querySelectorAll('[title], svg title').length;
        const modeCards = [...document.querySelectorAll('[data-testid="mode-grid"] button')];
        const badge = document.querySelector('[data-testid="release-version-badge"]')!.getBoundingClientRect();
        const badgeInView = badge.width > 40 && badge.top >= 0 && badge.left >= 0 && badge.right <= innerWidth && badge.bottom <= innerHeight;
        const clipped = modeCards.some(el => el.getBoundingClientRect().right > window.innerWidth + 2);
        return {
          overflowX: doc.scrollWidth > window.innerWidth + 2,
          userSelect: bodyStyle.userSelect,
          titled,
          clipped,
          badgeInView,
        };
      });
      expect(metrics.badgeInView, `Release badge above the fold on ${vp.name}`).toBe(true);
      await expect(page.getByTestId('release-version-badge')).toHaveText(RELEASE_LABEL);
      expect(metrics.overflowX, `Title horizontal overflow on ${vp.name}`).toBe(false);
      expect(metrics.clipped, `Mode card clipped on ${vp.name}`).toBe(false);
      expect(metrics.titled, `Native tooltip found on ${vp.name}`).toBe(0);
      expect(metrics.userSelect, `Rule 24 userSelect on ${vp.name}`).toBe('none');
    }

    // Verify battle arena fits all 5 viewports cleanly without horizontal overflow
    await page.getByTestId('continue-match-btn').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    for (const vp of [
      { name: '1280x720', width: 1280, height: 720 },
      { name: '1920x1080', width: 1920, height: 1080 },
      { name: '2560x1080', width: 2560, height: 1080 },
      { name: '390x844', width: 390, height: 844 },
      { name: '844x390', width: 844, height: 390 },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(100);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(ov, `Battle arena horizontal overflow on ${vp.name}`).toBe(false);
    }

    expect(errors, `Console/page errors: ${errors.join('; ')}`).toEqual([]);
    await context.close();
  });

  test('Rule 22 Autosave reload persistence & corrupt save notice', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('mode-duel').click();
    await page.getByTestId('start-duel-btn').click();
    await resolveCoinFlip(page);
    await page.getByTestId('mulligan-keep').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();

    // Wait for Turn 1 Main Phase and reload browser
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.getByTestId('continue-banner')).toBeVisible();
    await page.getByTestId('continue-match-btn').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();

    // Test corrupt save handling (Rule 22: never silent!)
    await page.evaluate(() => localStorage.setItem('gf-save', '{bad json!!!'));
    await page.reload();
    await expect(page.getByTestId('corrupt-save-banner')).toBeVisible();
    await page.getByRole('button', { name: 'Discard Corrupt Save' }).click();
    await expect(page.getByTestId('corrupt-save-banner')).toHaveCount(0);
  });

  test('Rule 24/31/32/36 Touch playability: tap never plays/zooms, hold zooms & dismisses, no text selection', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await ctx.newPage();
    await page.goto('/');
    await page.getByTestId('mode-duel').tap();
    await page.getByTestId('start-duel-btn').tap();
    await resolveCoinFlip(page, { useTap: true });
    await page.getByTestId('mulligan-keep').tap();
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    // Wait until it is the human player's Main Phase (END TURN enabled)
    await expect(page.getByTestId('end-turn-btn')).toBeEnabled({ timeout: 15_000 });
    await page.screenshot({ path: 'e2e-out/battle-phone-portrait.png' });

    // Triple click on HUD text leaves selection empty (Rule 24)
    await page.locator('.gf-turn-pill').click({ clickCount: 3 });
    const sel = await page.evaluate(() => window.getSelection()?.toString() ?? '');
    expect(sel).toBe('');

    // Tapping a hand card must NOT open zoom and must NOT play the card (Rule 31 & 32)
    const targetHandCard = page.locator('[data-testid="player-hand"] .gf-card').last();
    const handCountBefore = await page.locator('[data-testid="player-hand"] .gf-card').count();
    await targetHandCard.tap();
    await page.waitForTimeout(150);
    await expect(page.getByTestId('card-zoom-overlay')).toHaveCount(0);
    const handCountAfterTap = await page.locator('[data-testid="player-hand"] .gf-card').count();
    expect(handCountAfterTap).toBe(handCountBefore);

    // Touch tap-and-hold (450ms) opens zoom overlay, pointerup dismisses immediately (Rule 32)
    const box = await targetHandCard.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await targetHandCard.dispatchEvent('pointerdown', {
        pointerId: 7,
        pointerType: 'touch',
        clientX: cx,
        clientY: cy,
        isPrimary: true,
      });
      await page.waitForTimeout(460);
      await expect(page.getByTestId('card-zoom-overlay')).toBeVisible();
      await page.evaluate(
        ({ x, y }) => {
          window.dispatchEvent(
            new PointerEvent('pointerup', {
              bubbles: true,
              pointerId: 7,
              pointerType: 'touch',
              clientX: x,
              clientY: y,
            })
          );
        },
        { x: cx, y: cy }
      );
      await expect(page.getByTestId('card-zoom-overlay')).toHaveCount(0);
    }

    await ctx.close();
  });

  test('Deck Builder & Orbital Cup Bracket flows work cleanly', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('mode-builder').click();
    await expect(page.getByTestId('deck-builder')).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();

    await page.getByTestId('mode-cup').click();
    await expect(page.getByTestId('cup-bracket')).toBeVisible();
    await page.getByTestId('enter-cup-btn').click();
    await expect(page.getByTestId('launch-cup-round-btn')).toBeVisible();
  });

  test('Live browser ?auto&fast sweep across every competitive deck', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    const pairings = Math.floor(DECKS.length / 2);
    for (let i = 0; i < pairings; i++) {
      const d0 = DECKS[i * 2];
      const d1 = DECKS[i * 2 + 1];
      await page.goto(`/?auto&fast&d0=${d0.id}&d1=${d1.id}&seed=${300 + i}`);
      await expect(page.getByTestId('battle-arena')).toBeVisible();
      // Let AI play both seats for several turns or until match end, checking for zero crashes/NaN/undefined
      await page.waitForTimeout(1300);
      const bodyText = await page.evaluate(() => document.body.innerText);
      expect(bodyText).not.toContain('NaN');
      expect(bodyText).not.toContain('undefined');
    }
    expect(errors).toEqual([]);
  });

  test('Live-play UX fixes: separated hand, enemy card backs, slot-filling board cards, interactive log refs, & auto-dismissing FX', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?auto&d0=blue-white-unicorn&d1=red-green-neo-zeon&seed=707');
    await expect(page.getByTestId('battle-arena')).toBeVisible();

    // Wait for first card play spotlight (reading-time scaled 4.5-7.2s pulsating center card + target arrows)
    const spotlight = page.getByTestId('card-play-spotlight');
    await expect(spotlight).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.gf-spotlight-arrows')).toBeVisible();
    // Hovering spotlight card pauses countdown (MTG Arena / LoR reading pattern; force:true because card pulsates continuously!)
    const spot = (await page.locator('.gf-spotlight-card').boundingBox())!;
    await page.mouse.move(spot.x + spot.width / 2, spot.y + spot.height / 2, { steps: 5 });
    await expect(page.locator('.gf-spotlight-skip-bar')).toContainText('PAUSED WHILE READING');
    await page.screenshot({ path: 'e2e-out/battle-spotlight.png' });
    // Click anywhere on screen -> skips immediately!
    await page.mouse.click(40, 220);
    await expect(spotlight).toHaveCount(0);

    // Switch to Quick speed & advance a couple plays by clicking through spotlights
    await page.getByRole('button', { name: /SPD:/ }).click();
    for (let k = 0; k < 4; k++) {
      await page.waitForTimeout(700);
      if ((await spotlight.count()) > 0) {
        await page.mouse.click(40, 220);
      }
    }
    await page.waitForTimeout(300);
    if ((await spotlight.count()) > 0) {
      await page.mouse.click(40, 220);
    }
    await page.screenshot({ path: 'e2e-out/battle-ux-updated.png' });

    // 1. Enemy hand renders unmistakable SVG card backs + FOE HAND label
    await expect(page.locator('.gf-opp-hand-label')).toHaveText('FOE HAND');
    const backCount = await page.locator('.gf-opp-hand .gf-card-back-svg').count();
    expect(backCount).toBeGreaterThan(0);

    // 2. Bottom hand cards do NOT overlap when they fit comfortably on desktop
    const handRects = await page
      .locator('[data-testid="player-hand"] .gf-hand-card-wrap')
      .evaluateAll(els => els.map(e => e.getBoundingClientRect()));
    if (handRects.length >= 2 && handRects.length <= 8) {
      expect(handRects[1].left, 'Bottom hand cards should be separated when space permits').toBeGreaterThan(
        handRects[0].right - 1
      );
    }

    // 3. Deployed board cards fill their slots cleanly while preserving 5:7 aspect ratio
    const slotMetrics = await page.locator('.gf-unit-slot:not(.is-empty)').evaluateAll(slots =>
      slots.map(slot => {
        const sr = slot.getBoundingClientRect();
        const card = slot.querySelector('.gf-card');
        const cr = card ? card.getBoundingClientRect() : null;
        return {
          sw: sr.width,
          sh: sr.height,
          cw: cr?.width ?? 0,
          ch: cr?.height ?? 0,
        };
      })
    );
    if (slotMetrics.length > 0) {
      const m = slotMetrics[0];
      expect(m.cw / m.sw, 'Board card should fill slot width cleanly').toBeGreaterThan(0.55);
      const ratio = m.cw / Math.max(1, m.ch);
      expect(ratio, 'Board card should preserve ~5:7 aspect ratio').toBeGreaterThan(0.62);
      expect(ratio, 'Board card should preserve ~5:7 aspect ratio').toBeLessThan(0.82);
    }

    // 4. Open Battle Log -> underlined interactive card links appear and tapping/clicking opens CardZoom + Keyword Guide
    await page.getByRole('button', { name: /LOG \(/ }).click();
    await expect(page.getByTestId('log-drawer')).toBeVisible();
    const logLinks = page.locator('[data-testid="log-drawer"] [data-log-card-ref="true"]');
    expect(await logLinks.count()).toBeGreaterThan(0);
    await logLinks.first().click();
    await expect(page.getByTestId('card-zoom-overlay')).toBeVisible();
    await page.screenshot({ path: 'e2e-out/battle-log-zoom.png' });
    await page.getByRole('button', { name: 'Close card preview' }).click();
    await expect(page.getByTestId('card-zoom-overlay')).toHaveCount(0);

    // Close log and verify hovering a keyworded card pops up the Keyword Guide side panel within viewport
    await page.getByRole('button', { name: 'CLOSE' }).click();
    const kwCard = page.locator('.gf-card:has(.gf-kw-pill)').first();
    if ((await kwCard.count()) > 0) {
      // ?auto may advance a log entry mid-hover (which intentionally clears unpinned zoom), so re-hover cleanly if needed
      await expect(async () => {
        await page.mouse.move(10, 10);
        await kwCard.hover();
        await expect(page.getByTestId('card-zoom-overlay')).toBeVisible({ timeout: 800 });
        await expect(page.getByTestId('card-zoom-keywords')).toBeVisible({ timeout: 800 });
      }).toPass({ timeout: 8_000 });
      const kwBox = await page.getByTestId('card-zoom-keywords').boundingBox();
      expect(kwBox).not.toBeNull();
      if (kwBox) {
        expect(kwBox.x).toBeGreaterThanOrEqual(0);
        expect(kwBox.x + kwBox.width).toBeLessThanOrEqual(1442);
      }
      await page.screenshot({ path: 'e2e-out/battle-hover-keywords.png' });
    }
  });

  test('Arena background attack cut-in video plays behind board on Unit attack declaration', async ({ page }) => {
    test.setTimeout(45_000);
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?auto&d0=red-green-neo-zeon&d1=blue-white-unicorn&seed=42');
    await expect(page.getByTestId('battle-arena')).toBeVisible();

    // Switch to Quick speed so turns advance rapidly while keeping attack videos active
    await page.getByRole('button', { name: /SPD:/ }).click();

    const cutIn = page.getByTestId('attack-cutin-bg');
    const spotlight = page.getByTestId('card-play-spotlight');
    let sawCutIn = false;
    for (let step = 0; step < 36; step++) {
      if ((await cutIn.count()) > 0) {
        sawCutIn = true;
        break;
      }
      if ((await spotlight.count()) > 0) {
        await page.mouse.click(40, 220);
      }
      await page.waitForTimeout(350);
    }

    expect(sawCutIn, 'Expected attack cut-in background video to trigger on Unit attack').toBe(true);
    const videoSrc = await cutIn.locator('video').getAttribute('src');
    expect(videoSrc).toMatch(/^\.\/video\/attacks\/.+\.mp4\?v=[a-f0-9]{8}$/);
    const styleCheck = await cutIn.evaluate(el => {
      const s = getComputedStyle(el);
      return { zIndex: s.zIndex, pointerEvents: s.pointerEvents };
    });
    expect(styleCheck.zIndex).toBe('0');
    expect(styleCheck.pointerEvents).toBe('none');
    await page.screenshot({ path: 'e2e-out/battle-attack-cutin.png' });
    expect(errors).toEqual([]);
  });

  test('Unit-vs-Unit Combat Forecast modal displays stats, flashing destruction warning, Cancel & Proceed, plus floating damage text', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByTestId('mode-duel').click();
    await page.getByTestId('start-duel-btn').click();
    await resolveCoinFlip(page);
    await page.getByTestId('mulligan-keep').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    await expect(page.getByTestId('end-turn-btn')).toBeEnabled({ timeout: 15_000 });

    // Seed a deterministic Unit-vs-Unit board into gf-save (Player: Gundam 3/4 active vs Enemy: Zaku II 1/2 rested)
    await page.evaluate(() => {
      const raw = localStorage.getItem('gf-save');
      if (!raw) throw new Error('Missing gf-save');
      const env = JSON.parse(raw);
      const baseUnit = {
        isToken: false,
        damage: 0,
        deployedTurn: 0,
        slotIndex: 0,
        pilot: null,
        cantUnrestNextStart: false,
        cantAttackThisTurn: false,
        cantAttackPlayerThisTurn: false,
        canAttackActiveThisTurn: null,
        canAttackOnDeployTurn: false,
        usedAbilitiesThisTurn: [],
        tempApTurn: 0,
        tempApBattle: 0,
        tempApEnemyDebuffTurn: 0,
        tempApEnemyDebuffBattle: 0,
        tempKeywordsTurn: [],
        tempKeywordsBattle: [],
        damageReductionNextTurn: 0,
        drawOnDestroyThisTurn: false,
      };
      env.state.phase = 'main';
      env.state.activeSeat = 0;
      env.state.pending = null;
      env.state.players[0].units = [{ ...baseUnit, uid: 'cf-att', cardId: 'ST01-001', owner: 0, rested: false }];
      env.state.players[1].units = [{ ...baseUnit, uid: 'cf-def', cardId: 'ST03-008', owner: 1, rested: true }];
      localStorage.setItem('gf-save', JSON.stringify(env));
      // The running match may still autosave (the enemy can move first); keep this set-up until the reload
      Storage.prototype.setItem = () => {};
    });

    await page.reload();
    await expect(page.getByTestId('continue-banner')).toBeVisible();
    await page.getByTestId('continue-match-btn').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();

    // Select player's Gundam (slot s0-0), then click rested enemy Zaku II (slot s1-0)
    await page.locator('[data-board-slot="s0-0"]').click();
    await page.locator('[data-board-slot="s1-0"]').click();

    // Combat Forecast modal appears with flashing WILL BE DESTROYED! on defender and SURVIVES on attacker
    const modal = page.getByTestId('combat-forecast-modal');
    await expect(modal).toBeVisible();
    await expect(page.getByTestId('forecast-defender-destroyed')).toBeVisible();
    await expect(page.getByTestId('forecast-attacker-survives')).toBeVisible();
    await expect(page.getByTestId('forecast-verdict')).toContainText('CLEAN DESTRUCTION');
    await page.screenshot({ path: 'e2e-out/combat-forecast.png' });

    // 1. Cancel Attack -> modal closes, both units still intact on board!
    await page.getByTestId('combat-forecast-cancel').click();
    await expect(modal).toHaveCount(0);
    await expect(page.locator('[data-board-slot="s1-0"] .gf-card')).toHaveCount(1);

    // 2. Re-open and Proceed Attack -> resolves combat, destroys enemy unit, shows floating damage text without a blocking center spotlight!
    await page.locator('[data-board-slot="s1-0"]').click();
    await expect(modal).toBeVisible();
    await page.getByTestId('combat-forecast-proceed').click();
    await expect(modal).toHaveCount(0);

    // Wait briefly for combat to settle -> enemy slot is now empty and NO center spotlight blocked the combat damage/destruction!
    await expect(page.locator('[data-board-slot="s1-0"] .gf-card')).toHaveCount(0, { timeout: 5_000 });
    await expect(page.getByTestId('card-play-spotlight')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('Drag-from-mecha to attack, Option A on-board mecha picking (no modal), & damage-card spotlight notification', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByTestId('mode-duel').click();
    await page.getByTestId('start-duel-btn').click();
    await resolveCoinFlip(page);
    await page.getByTestId('mulligan-keep').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    await expect(page.getByTestId('end-turn-btn')).toBeEnabled({ timeout: 15_000 });

    // Seed a deterministic board:
    // - Player has active Gundam (3/4) at s0-0 + ST03-013 Close Combat in hand + active resources
    // - Enemy has rested Zaku II (1/2) at s1-0 and active GM (2/2) at s1-1
    await page.evaluate(() => {
      const raw = localStorage.getItem('gf-save');
      if (!raw) throw new Error('Missing gf-save');
      const env = JSON.parse(raw);
      const baseUnit = {
        isToken: false,
        damage: 0,
        deployedTurn: 0,
        pilot: null,
        cantUnrestNextStart: false,
        cantAttackThisTurn: false,
        cantAttackPlayerThisTurn: false,
        canAttackActiveThisTurn: null,
        canAttackOnDeployTurn: false,
        usedAbilitiesThisTurn: [],
        tempApTurn: 0,
        tempApBattle: 0,
        tempApEnemyDebuffTurn: 0,
        tempApEnemyDebuffBattle: 0,
        tempKeywordsTurn: [],
        tempKeywordsBattle: [],
        damageReductionNextTurn: 0,
        drawOnDestroyThisTurn: false,
      };
      env.state.phase = 'main';
      env.state.activeSeat = 0;
      env.state.pending = null;
      env.state.players[0].resources = [
        { uid: 'r1', isEx: false, rested: false },
        { uid: 'r2', isEx: false, rested: false },
        { uid: 'r3', isEx: false, rested: false },
      ];
      env.state.players[0].units = [{ ...baseUnit, uid: 'da-att', cardId: 'ST01-001', owner: 0, slotIndex: 0, rested: false }];
      env.state.players[1].units = [
        { ...baseUnit, uid: 'da-def1', cardId: 'ST03-008', owner: 1, slotIndex: 0, rested: true },
        { ...baseUnit, uid: 'da-def2', cardId: 'ST01-005', owner: 1, slotIndex: 1, rested: false },
      ];
      // Add an active on-board SELECT_TARGET pending choice from a damage-dealing Unit effect (ST08-002 Xi Gundam 1 dmg)
      env.state.pending = {
        id: 'ch-board-pick',
        seat: 0,
        kind: 'SELECT_TARGET',
        prompt: 'Ξ Gundam: Choose 1 enemy Unit to deal 1 damage.',
        sourceCardId: 'ST08-002',
        min: 1,
        max: 1,
        options: [
          { id: 'da-def1', label: 'Zaku II (1/2)', cardId: 'ST03-008', unitUid: 'da-def1', seat: 1 },
          { id: 'da-def2', label: 'GM (2/2)', cardId: 'ST01-005', unitUid: 'da-def2', seat: 1 },
        ],
        continuation: { handler: 'DEAL_ENEMY_DAMAGE', data: { amount: 1, via: 'ST08-002' } },
      };
      localStorage.setItem('gf-save', JSON.stringify(env));
      // The running match may still autosave (the enemy can move first); keep this set-up until the reload
      Storage.prototype.setItem = () => {};
    });

    await page.reload();
    await page.getByTestId('continue-match-btn').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();

    // 1. On-Board Mecha Picking (Option A): NO dialog modal opens; midline bar & glowing board slots appear!
    await expect(page.getByTestId('choice-modal')).toHaveCount(0);
    await expect(page.getByTestId('board-target-bar')).toBeVisible();
    const def2Slot = page.locator('[data-board-slot="s1-1"]');
    await expect(def2Slot).toHaveClass(/is-board-pickable/);

    // 1st click selects GM (stays on board-target-bar until confirmed)
    await def2Slot.click();
    await expect(def2Slot).toHaveClass(/is-board-picked/);
    await page.screenshot({ path: 'e2e-out/on-board-pick.png' });

    // 2nd click on same mecha immediately confirms & deals 1 damage!
    await def2Slot.click();
    await expect(page.getByTestId('board-target-bar')).toHaveCount(0);

    // 2. Card-effect damage spotlight notification appears with targeting arrow, and click skips it!
    const spotlight = page.getByTestId('card-play-spotlight');
    await expect(spotlight).toBeVisible({ timeout: 5_000 });
    await expect(spotlight).toContainText('DAMAGE EFFECT');
    await page.mouse.click(40, 220);
    await expect(spotlight).toHaveCount(0);

    // 3. Drag from friendly Gundam (s0-0) to rested enemy Zaku II (s1-0) -> opens Combat Forecast modal!
    const attBox = await page.locator('[data-board-slot="s0-0"]').boundingBox();
    const defBox = await page.locator('[data-board-slot="s1-0"]').boundingBox();
    const baseBox = await page.locator('[data-attack-zone="enemy-player"]').boundingBox();
    expect(attBox && defBox && baseBox).toBeTruthy();

    await page.mouse.move(attBox!.x + attBox!.width / 2, attBox!.y + attBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(defBox!.x + defBox!.width / 2, defBox!.y + defBox!.height / 2, { steps: 6 });
    await expect(page.getByTestId('attack-drag-laser')).toBeVisible();
    await page.mouse.up();
    await expect(page.getByTestId('combat-forecast-modal')).toBeVisible();
    await page.getByTestId('combat-forecast-cancel').click();
    await expect(page.getByTestId('combat-forecast-modal')).toHaveCount(0);

    // 4. Drag from friendly Gundam (s0-0) directly to Enemy Base / Shields -> immediately attacks enemy Base!
    await page.mouse.move(attBox!.x + attBox!.width / 2, attBox!.y + attBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(baseBox!.x + baseBox!.width / 2, baseBox!.y + baseBox!.height / 2, { steps: 6 });
    await expect(page.getByTestId('attack-drag-laser')).toBeVisible();
    await page.mouse.up();
    // If human has an Action Command in hand (Combat Action window appears after the attack beat), pass Action Step to resolve damage
    const passActionBtn = page.getByRole('button', { name: 'PASS ACTION' });
    const oppBaseEmpty = page.locator('.gf-opp-shield-zone .gf-base-empty');
    await Promise.race([
      passActionBtn.waitFor({ state: 'visible', timeout: 4_000 }).catch(() => {}),
      oppBaseEmpty.waitFor({ state: 'visible', timeout: 4_000 }).catch(() => {}),
    ]);
    if (await passActionBtn.isVisible()) {
      await passActionBtn.click();
    }
    await expect(oppBaseEmpty).toBeVisible({ timeout: 5_000 });

    expect(errors).toEqual([]);
  });

  test('Rule 40: a spotlight under a resting mouse never freezes the game, but moving onto it still pauses', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    // Dead center, exactly where the card will appear, and at rest since before the board opened
    await page.goto('/');
    await page.mouse.move(640, 330);
    await page.goto('/?auto&d0=blue-white-unicorn&d1=red-green-neo-zeon&seed=707');
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    const bar = page.locator('.gf-spotlight-skip-bar');
    await expect(bar).toBeVisible({ timeout: 10_000 });
    await expect(bar).toContainText('Hover card to pause');
    const first = await bar.innerText();
    await expect.poll(() => bar.innerText(), { timeout: 3_000 }).not.toBe(first); // still counting down
    await page.mouse.move(655, 345, { steps: 5 }); // a real mouse sends a stream of small moves
    await expect(bar).toContainText('PAUSED WHILE READING');
    await page.keyboard.press('Escape');
    await expect(bar.filter({ hasText: 'PAUSED' })).toHaveCount(0);
  });

  test('Rule 40: Base damage and set-active effects are called out by name', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByTestId('mode-duel').click();
    await page.getByTestId('start-duel-btn').click();
    await resolveCoinFlip(page);
    await page.getByTestId('mulligan-keep').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    await page.waitForFunction(() => localStorage.getItem('gf-save') !== null);
    // Suletta (ST01-011) on Gundam attacks the enemy EX Base: readies 1 Resource, then damages the Base.
    await page.evaluate(() => {
      const env = JSON.parse(localStorage.getItem('gf-save')!);
      const s = env.state;
      Object.assign(s, { phase: 'main', activeSeat: 0, pending: null, battle: null, turn: 5 });
      s.players[0].resources = [
        { uid: 'r1', isEx: false, rested: true },
        { uid: 'r2', isEx: false, rested: true },
      ];
      s.players[1].hand = [];
      s.players[1].units = [];
      s.players[0].units = [
        {
          uid: 'co-att', cardId: 'ST01-005', owner: 0, slotIndex: 2, rested: false, isToken: false, damage: 0, deployedTurn: 0,
          pilot: { uid: 'co-pilot', cardId: 'ST01-011', owner: 0 },
          cantUnrestNextStart: false, cantAttackThisTurn: false, cantAttackPlayerThisTurn: false, canAttackActiveThisTurn: null,
          canAttackOnDeployTurn: false, usedAbilitiesThisTurn: [], tempApTurn: 0, tempApBattle: 0, tempApEnemyDebuffTurn: 0,
          tempApEnemyDebuffBattle: 0, tempKeywordsTurn: [], tempKeywordsBattle: [], damageReductionNextTurn: 0, drawOnDestroyThisTurn: false,
        },
      ];
      localStorage.setItem('gf-save', JSON.stringify(env));
      // The running match may still autosave (the enemy can move first); keep this set-up until the reload
      Storage.prototype.setItem = () => {};
    });
    await page.reload();
    await page.getByTestId('continue-match-btn').click();
    await page.locator('[data-board-slot="s0-2"]').click();
    await page.locator('[data-attack-zone="enemy-player"]').click();
    const pops = page.getByTestId('floating-card-pop');
    await expect(pops.filter({ hasText: 'RESOURCE READY' })).toContainText('Suletta Mercury');
    await expect(pops.filter({ hasText: /-\d BASE/ })).toBeVisible();
    await page.screenshot({ path: 'e2e-out/callouts.png' });
  });

  test('Anime Finisher End-of-Match: lethal climax, Ace showcase Victory, View Final Board toggle, & shattered-visor Defeat', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByTestId('mode-duel').click();
    await page.getByTestId('start-duel-btn').click();
    await resolveCoinFlip(page);
    await page.getByTestId('mulligan-keep').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    await page.waitForFunction(() => localStorage.getItem('gf-save') !== null);

    // 1. Seed a lethal Victory strike: Wing Gundam (ST02-001) + Heero Yuy (ST02-010, LINKED) vs undefended enemy with 0 shields
    await page.evaluate(() => {
      const env = JSON.parse(localStorage.getItem('gf-save')!);
      const s = env.state;
      Object.assign(s, { phase: 'main', activeSeat: 0, pending: null, battle: null, turn: 7, winner: null, winReason: null });
      s.players[1].base = null;
      s.players[1].shields = [];
      s.players[1].units = [];
      s.players[1].hand = [];
      s.players[0].hand = [];
      s.players[0].units = [
        {
          uid: 'fin-att', cardId: 'ST02-001', owner: 0, slotIndex: 2, rested: false, isToken: false, damage: 0, deployedTurn: 1,
          pilot: { uid: 'fin-pilot', cardId: 'ST02-010', owner: 0 },
          cantUnrestNextStart: false, cantAttackThisTurn: false, cantAttackPlayerThisTurn: false, canAttackActiveThisTurn: null,
          canAttackOnDeployTurn: false, usedAbilitiesThisTurn: [], tempApTurn: 0, tempApBattle: 0, tempApEnemyDebuffTurn: 0,
          tempApEnemyDebuffBattle: 0, tempKeywordsTurn: [], tempKeywordsBattle: [], damageReductionNextTurn: 0, drawOnDestroyThisTurn: false,
        },
      ];
      localStorage.setItem('gf-save', JSON.stringify(env));
    });

    await page.reload();
    await page.getByTestId('continue-match-btn').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();

    // Deliver finishing blow
    await page.locator('[data-board-slot="s0-2"]').click();
    await page.locator('[data-attack-zone="enemy-player"]').click();

    // Let attack beat finish or skip it so we enter the Lethal Blow Climax cleanly
    const beatSkip = page.getByTestId('beat-skip');
    const climax = page.getByTestId('match-end-climax');
    await Promise.race([
      beatSkip.waitFor({ state: 'visible', timeout: 4_000 }).catch(() => {}),
      climax.waitFor({ state: 'visible', timeout: 4_000 }).catch(() => {}),
    ]);
    if (await beatSkip.isVisible()) {
      await beatSkip.click();
    }

    // Verify Phase 1: Victory Climax plays before modal!
    await expect(climax).toBeVisible({ timeout: 5_000 });
    await expect(climax).toContainText('FINISHING BLOW!');
    await expect(climax).toContainText('Wing Gundam');
    await expect(page.getByTestId('match-end-modal')).toHaveCount(0);
    await page.waitForTimeout(380);
    await page.screenshot({ path: 'e2e-out/finale-victory-climax.png' });

    // Click climax to advance immediately to Phase 2: Upgraded Victory Cockpit Modal
    // (on a slow machine it may already have advanced by itself)
    await climax.click({ timeout: 1_500 }).catch(() => {});
    const modal = page.getByTestId('match-end-modal');
    await expect(modal).toBeVisible({ timeout: 3_000 });
    await expect(modal).toContainText('VICTORY!');
    await expect(page.getByTestId('match-end-showcase')).toContainText('Wing Gundam');
    await expect(page.getByTestId('match-end-showcase')).toContainText('Heero Yuy');
    await expect(page.getByTestId('match-end-showcase')).toContainText('LINKED');
    await expect(page.getByTestId('match-end-ace-video')).toBeVisible();
    await expect(page.getByTestId('match-end-stats')).toContainText('TURNS');
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'e2e-out/finale-victory-modal.png' });

    // Verify Phase 3: View Final Board toggle hides modal cleanly & reopens it
    await page.getByTestId('view-final-board-btn').click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByTestId('match-end-inspect-bar')).toBeVisible();
    await page.getByTestId('reopen-match-end-btn').click();
    await expect(modal).toBeVisible();

    // 2. Seed a lethal Defeat strike: enemy Sinanju (ST03-001) finishes undefended player
    await page.getByRole('button', { name: 'Return to Title' }).click();
    await page.getByTestId('mode-duel').click();
    await page.getByTestId('start-duel-btn').click();
    await resolveCoinFlip(page);
    await page.getByTestId('mulligan-keep').click();
    await page.waitForFunction(() => localStorage.getItem('gf-save') !== null);

    await page.evaluate(() => {
      const env = JSON.parse(localStorage.getItem('gf-save')!);
      const s = env.state;
      Object.assign(s, { phase: 'main', activeSeat: 0, pending: null, battle: null, turn: 8, winner: null, winReason: null });
      s.players[0].base = null;
      s.players[0].shields = [];
      s.players[0].units = [];
      s.players[0].hand = [];
      s.players[1].hand = [];
      s.players[1].units = [
        {
          uid: 'enemy-fin', cardId: 'ST03-001', owner: 1, slotIndex: 2, rested: false, isToken: false, damage: 0, deployedTurn: 1,
          pilot: null,
          cantUnrestNextStart: false, cantAttackThisTurn: false, cantAttackPlayerThisTurn: false, canAttackActiveThisTurn: null,
          canAttackOnDeployTurn: false, usedAbilitiesThisTurn: [], tempApTurn: 0, tempApBattle: 0, tempApEnemyDebuffTurn: 0,
          tempApEnemyDebuffBattle: 0, tempKeywordsTurn: [], tempKeywordsBattle: [], damageReductionNextTurn: 0, drawOnDestroyThisTurn: false,
        },
      ];
      localStorage.setItem('gf-save', JSON.stringify(env));
    });

    await page.reload();
    await page.getByTestId('continue-match-btn').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    // End turn -> AI immediately attacks with Sinanju for lethal
    await page.getByTestId('end-turn-btn').click();

    await Promise.race([
      beatSkip.waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {}),
      climax.waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {}),
    ]);
    if (await beatSkip.isVisible()) {
      await beatSkip.click();
    }

    await expect(climax).toBeVisible({ timeout: 8_000 });
    await expect(climax).toContainText('SIGNAL LOST');
    await expect(page.locator('.gf-visor-crack-svg')).toBeVisible();
    await page.waitForTimeout(320);
    await page.screenshot({ path: 'e2e-out/finale-defeat-climax.png' });

    await climax.click();
    await expect(modal).toBeVisible({ timeout: 3_000 });
    await expect(modal).toContainText('DEFEAT');
    await expect(page.getByTestId('match-end-showcase')).toContainText('DEFEATED BY');
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'e2e-out/finale-defeat-modal.png' });

    expect(errors).toEqual([]);
  });

  test('Pilot Commlink Callout Boxes on Pilot deploy/link & 2-beat Rival Clash Banter (Amuro vs Char)', async ({ page }) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByTestId('mode-duel').click();
    await page.getByTestId('start-duel-btn').click();
    await resolveCoinFlip(page);
    await page.getByTestId('mulligan-keep').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();
    await page.waitForFunction(() => localStorage.getItem('gf-save') !== null);

    // Seed: Player has Gundam (ST01-001) on board + Amuro Ray (ST01-010) in hand; Enemy has rested Char's Zaku II (ST03-002) piloted by Char Aznable (ST03-011)
    await page.evaluate(() => {
      const env = JSON.parse(localStorage.getItem('gf-save')!);
      const s = env.state;
      Object.assign(s, { phase: 'main', activeSeat: 0, pending: null, battle: null, turn: 5, winner: null, winReason: null });
      s.players[0].resources = [
        { uid: 'pr1', isEx: false, rested: false },
        { uid: 'pr2', isEx: false, rested: false },
        { uid: 'pr3', isEx: false, rested: false },
        { uid: 'pr4', isEx: false, rested: false },
        { uid: 'pr5', isEx: false, rested: false },
      ];
      s.players[0].hand = [{ uid: 'amuro-hand', cardId: 'ST01-010', owner: 0 }];
      s.players[0].units = [
        {
          uid: 'gundam-u', cardId: 'ST01-001', owner: 0, slotIndex: 2, rested: false, isToken: false, damage: 0, deployedTurn: 1,
          pilot: null,
          cantUnrestNextStart: false, cantAttackThisTurn: false, cantAttackPlayerThisTurn: false, canAttackActiveThisTurn: null,
          canAttackOnDeployTurn: false, usedAbilitiesThisTurn: [], tempApTurn: 0, tempApBattle: 0, tempApEnemyDebuffTurn: 0,
          tempApEnemyDebuffBattle: 0, tempKeywordsTurn: [], tempKeywordsBattle: [], damageReductionNextTurn: 0, drawOnDestroyThisTurn: false,
        },
      ];
      s.players[1].hand = [];
      s.players[1].units = [
        {
          uid: 'char-zaku', cardId: 'ST03-002', owner: 1, slotIndex: 2, rested: true, isToken: false, damage: 0, deployedTurn: 1,
          pilot: { uid: 'char-pilot', cardId: 'ST03-011', owner: 1 },
          cantUnrestNextStart: false, cantAttackThisTurn: false, cantAttackPlayerThisTurn: false, canAttackActiveThisTurn: null,
          canAttackOnDeployTurn: false, usedAbilitiesThisTurn: [], tempApTurn: 0, tempApBattle: 0, tempApEnemyDebuffTurn: 0,
          tempApEnemyDebuffBattle: 0, tempKeywordsTurn: [], tempKeywordsBattle: [], damageReductionNextTurn: 0, drawOnDestroyThisTurn: false,
        },
      ];
      localStorage.setItem('gf-save', JSON.stringify(env));
    });

    await page.reload();
    await page.getByTestId('continue-match-btn').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();

    // 1. Drag Amuro Ray from hand onto Gundam (s0-2) -> LINK SYNC Pilot Callout Box appears!
    const handCard = page.locator('[data-testid="player-hand"] .gf-hand-card-wrap').first();
    const gundamSlot = page.locator('[data-board-slot="s0-2"]');
    const hBox = (await handCard.boundingBox())!;
    const gBox = (await gundamSlot.boundingBox())!;
    await page.mouse.move(hBox.x + hBox.width / 2, hBox.y + hBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(gBox.x + gBox.width / 2, gBox.y + gBox.height / 2, { steps: 6 });
    await page.mouse.up();

    // Skip any card spotlight if shown so link settles cleanly
    const spot = page.getByTestId('card-play-spotlight');
    if (await spot.isVisible().catch(() => false)) {
      await page.mouse.click(40, 220);
    }

    const deployCallout = page.getByTestId('pilot-callout');
    await expect(deployCallout).toBeVisible({ timeout: 5_000 });
    await expect(deployCallout).toContainText('Amuro Ray');
    await expect(deployCallout).toContainText('LINK SYNC');
    await page.waitForTimeout(220);
    await page.screenshot({ path: 'e2e-out/pilot-callout-deploy.png' });

    // Click to dismiss deploy callout cleanly
    await deployCallout.click();
    await expect(deployCallout).toHaveCount(0);

    // Clear Amuro's "rest an enemy unit" Option A on-board target prompt (select enemy + Confirm)
    const boardBar = page.getByTestId('board-target-bar');
    if (await boardBar.isVisible().catch(() => false)) {
      await page.locator('[data-board-slot="s1-2"]').click();
      await page.getByTestId('board-target-confirm').click();
      await expect(boardBar).toHaveCount(0);
    }
    if (await spot.isVisible({ timeout: 1_500 }).catch(() => false)) {
      await page.mouse.click(40, 220);
      await expect(spot).toHaveCount(0);
    }

    // 2. Attack Char's Zaku II (s1-2) with Amuro's Gundam (s0-2) -> confirm Combat Forecast -> 2-beat Rival Clash Banter!
    await gundamSlot.click();
    await page.locator('[data-board-slot="s1-2"]').click();
    const forecast = page.getByTestId('combat-forecast-modal');
    if (await forecast.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await page.getByTestId('combat-forecast-proceed').click();
    }

    // Beat 1: Amuro Ray speaks first (RIVAL CLASH), Beat 2 (~1.05s later): Char Aznable replies (RIVAL COUNTER)
    const attCallout = page.getByTestId('rival-callout-attacker');
    const defCallout = page.getByTestId('rival-callout-defender');
    await expect(attCallout).toBeVisible({ timeout: 5_000 });
    await expect(attCallout).toContainText('Amuro Ray');
    await expect(attCallout).toContainText('RIVAL CLASH');
    await expect(defCallout).toBeVisible({ timeout: 4_000 });
    await expect(defCallout).toContainText('Char Aznable');
    await expect(defCallout).toContainText('RIVAL COUNTER');
    await page.waitForTimeout(220);
    await page.screenshot({ path: 'e2e-out/pilot-callout-rival.png' });

    // Clicking either rival callout dismisses the exchange cleanly
    await defCallout.click();
    await expect(page.getByTestId('rival-callout')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('Soundtrack Jukebox: 8 arranged Gundam tracks, Auto-Blend vs Loop toggle, and preference persistence', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await expect(page.getByTestId('title-screen')).toBeVisible();

    // Open Jukebox from Title Screen
    await page.getByTestId('bgm-jukebox-btn').click();
    const jukebox = page.getByTestId('bgm-jukebox');
    await expect(jukebox).toBeVisible();
    await expect(page.locator('[data-testid="bgm-track-list"] .gf-jukebox-row')).toHaveCount(8);
    await expect(page.getByTestId('bgm-track-just-communication')).toContainText('Just Communication');
    await expect(page.getByTestId('bgm-track-tracer')).toContainText('Tracer');
    await expect(page.getByTestId('bgm-track-tobe-gundam')).toContainText('Tobe! Gundam');
    await expect(page.getByTestId('bgm-track-plazma')).toContainText('Plazma');
    await page.screenshot({ path: 'e2e-out/bgm-jukebox.png' });

    // Test Next Blend & Track Selection & Loop mode persistence
    await page.getByTestId('bgm-next-btn').click();
    await expect(page.getByTestId('bgm-now-playing')).toContainText('Atmospheric Tracer');

    await page.getByTestId('bgm-track-plazma').click();
    await expect(page.getByTestId('bgm-now-playing')).toContainText('Kira-Kira Plazma');

    await page.getByTestId('bgm-mode-loop').click();
    await expect(page.getByTestId('bgm-now-playing')).toContainText('SEAMLESS LOOP');

    // Reload and verify BGM preferences persisted in localStorage
    await page.reload();
    await page.getByTestId('bgm-jukebox-btn').click();
    await expect(page.getByTestId('bgm-now-playing')).toContainText('Kira-Kira Plazma');
    await expect(page.getByTestId('bgm-now-playing')).toContainText('SEAMLESS LOOP');

    // Restore Auto-Blend mode and close
    await page.getByTestId('bgm-mode-blend').click();
    await expect(page.getByTestId('bgm-now-playing')).toContainText('AUTO-BLEND MIX');
    await page.getByRole('button', { name: 'CLOSE' }).click();
    await expect(jukebox).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('QA Fix: Human player can click 【Activate･Action】 abilities during Combat Action (ST13-006 Gundam Aerial)', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByTestId('mode-duel').click();
    await page.getByTestId('start-duel-btn').click();
    await resolveCoinFlip(page);
    await page.getByTestId('mulligan-keep').click();
    await page.waitForFunction(() => localStorage.getItem('gf-save') !== null);

    // Seed: battle_action with human priority, ST13-006 Gundam Aerial + an active ally + an enemy Lv.3 unit
    await page.evaluate(() => {
      const env = JSON.parse(localStorage.getItem('gf-save')!);
      const s = env.state;
      Object.assign(s, {
        phase: 'battle_action',
        activeSeat: 0,
        pending: null,
        turn: 6,
        winner: null,
        winReason: null,
        battle: {
          attackerSeat: 0,
          attackerUid: 'ba-aerial',
          defenderSeat: 1,
          target: { kind: 'player' },
          blockedByUid: null,
          actionPrioritySeat: 0,
          consecutivePasses: 0,
          damageOnly: false,
        },
      });
      const base = {
        isToken: false, damage: 0, deployedTurn: 1, pilot: null,
        cantUnrestNextStart: false, cantAttackThisTurn: false, cantAttackPlayerThisTurn: false,
        canAttackActiveThisTurn: null, canAttackOnDeployTurn: false, usedAbilitiesThisTurn: [],
        tempApTurn: 0, tempApBattle: 0, tempApEnemyDebuffTurn: 0, tempApEnemyDebuffBattle: 0,
        tempKeywordsTurn: [], tempKeywordsBattle: [], damageReductionNextTurn: 0, drawOnDestroyThisTurn: false,
      };
      s.players[0].units = [
        { ...base, uid: 'ba-aerial', cardId: 'ST13-006', owner: 0, slotIndex: 1, rested: true },
        { ...base, uid: 'ba-ally', cardId: 'GD02-079', owner: 0, slotIndex: 2, rested: false },
      ];
      s.players[1].units = [
        { ...base, uid: 'ba-foe', cardId: 'ST03-008', owner: 1, slotIndex: 2, rested: false },
      ];
      localStorage.setItem('gf-save', JSON.stringify(env));
      Storage.prototype.setItem = () => {};
    });

    await page.reload();
    await page.getByTestId('continue-match-btn').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible();

    // Human MUST see and be able to click ST13-006's 【Activate･Action】 button during COMBAT ACTION (with zero overlap!)
    const actBtn = page.locator('[data-board-slot="s0-1"] .gf-inline-act-btn');
    await expect(actBtn).toBeVisible({ timeout: 5_000 });
    await actBtn.click();

    // Confirm resting Rick Dias (s0-2) on board, then ping Zaku II (s1-2) on board
    await page.locator('[data-board-slot="s0-2"]').click();
    await page.getByTestId('board-target-confirm').click();
    await page.locator('[data-board-slot="s1-2"]').click();
    await page.getByTestId('board-target-confirm').click();

    // Verify Rick Dias is now rested and Zaku II took 1 effect damage
    await expect(page.locator('[data-board-slot="s0-2"] .gf-card.is-rested')).toBeVisible();
    await expect(page.locator('[data-board-slot="s1-2"]')).toContainText('-1');
    expect(errors).toEqual([]);
  });
});
