import { expect, test } from '@playwright/test';

const GD07_DECKS = [
  { id: 'gd07-08th-ms-team', name: '08th MS Team Midrange', opp: 'white-base-aerial' },
  { id: 'gd07-g-gundam-aggro', name: 'Red/White G Gundam Aggro', opp: 'zeon-crimson-rush' },
  { id: 'gd07-celestial-being', name: 'Red/Purple Celestial Being', opp: 'seed-strike-freedom' },
  { id: 'gd07-gundam-age', name: 'Green/Blue Gundam AGE', opp: 'tekkadan-iron-bloom' },
];

test.describe('GD07 Preview / Theorycraft decks UI & AI matches', () => {
  test('Deck Picker toggles GD07 Preview / Theorycraft category cleanly alongside Legal Sets', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByTestId('mode-duel').click();
    await expect(page.getByTestId('deck-picker')).toBeVisible();

    const filterBar = page.getByTestId('deck-category-filter');
    await expect(filterBar).toBeVisible();

    // Switch to Legal Sets (34 decks)
    await page.getByTestId('cat-tab-legal').click();
    await expect(page.getByTestId('player-hangar-bay')).toContainText('1 / 34');

    // Switch to GD07 Preview / Theorycraft (4 decks)
    await page.getByTestId('cat-tab-gd07').click();
    await expect(page.getByTestId('player-hangar-bay')).toContainText('1 / 4');
    await expect(page.getByTestId('player-hangar-bay')).toContainText('GD07 Preview / Theorycraft');
    await expect(page.getByTestId('player-hangar-bay')).toContainText('08th MS Team Midrange');

    await page.screenshot({ path: 'e2e-out/gd07-deck-picker.png' });

    // Open Peek 50 modal and confirm ExBurst attribution & 50-card visual grid render cleanly
    await page.getByTestId('peek-player-deck').click();
    const peekModal = page.getByTestId('deck-peek-modal');
    await expect(peekModal).toBeVisible();
    await expect(peekModal).toContainText('ExBurst community list');
    await page.getByRole('button', { name: 'CLOSE' }).click();

    // Launch a real match directly from the GD07 Deck Picker
    await page.getByTestId('start-duel-btn').click();
    await expect(page.getByTestId('battle-arena')).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  });

  test('All 4 GD07 community decks load cleanly into AI test matches in Chromium', async ({ page }) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    for (let i = 0; i < GD07_DECKS.length; i++) {
      const d = GD07_DECKS[i];
      await page.goto(`/?auto&fast&d0=${d.id}&d1=${d.opp}&seed=${700 + i}`);
      await expect(page.getByTestId('battle-arena')).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(1600);
      const bodyText = await page.evaluate(() => document.body.innerText);
      expect(bodyText).not.toContain('NaN');
      expect(bodyText).not.toContain('undefined');
      if (i === 0) {
        await page.screenshot({ path: 'e2e-out/gd07-match-arena.png' });
      }
    }
    expect(errors).toEqual([]);
  });
});
