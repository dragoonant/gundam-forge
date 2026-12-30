import { expect, type Page } from '@playwright/test';

/**
 * Resolves the official Bandai GCG Q9 pre-mulligan coin flip modal:
 * - If the player won the flip, chooses Go First (or Go Second when requested).
 * - If the CPU won the flip, clicks Proceed to Mulligan.
 */
export async function resolveCoinFlip(
  page: Page,
  opts?: { prefer?: 'first' | 'second'; useTap?: boolean; screenshotPath?: string }
): Promise<'player-won' | 'cpu-won'> {
  const modal = page.getByTestId('coin-flip-modal');
  await expect(modal).toBeVisible();
  // Click/tap modal once to finish the spin cleanly if still spinning
  if (opts?.useTap) {
    await modal.tap({ position: { x: 20, y: 20 } });
  } else {
    await modal.click({ position: { x: 20, y: 20 } });
  }
  await page.waitForTimeout(120);
  if (opts?.screenshotPath) {
    await page.screenshot({ path: opts.screenshotPath });
  }

  const chooseFirst = page.getByTestId('coin-choose-first');
  const chooseSecond = page.getByTestId('coin-choose-second');
  const cont = page.getByTestId('coin-flip-continue');

  if ((await chooseFirst.count()) > 0 && (await chooseFirst.isVisible())) {
    const btn = opts?.prefer === 'second' ? chooseSecond : chooseFirst;
    if (opts?.useTap) await btn.tap();
    else await btn.click();
    return 'player-won';
  }
  if ((await cont.count()) > 0 && (await cont.isVisible())) {
    if (opts?.useTap) await cont.tap();
    else await cont.click();
  }
  return 'cpu-won';
}
