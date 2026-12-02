// Screenshots of the result view for docs/media (spec 04 task 11). Run with SAVE_SCREENSHOTS=1;
// skipped otherwise, so CI never writes files.
import { mkdirSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { APP_PATH, animationsSettled, waitForLedger } from './app-helpers';

const DIR = new URL('../../docs/media/', import.meta.url).pathname;
const SIZES = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1280, height: 900 },
] as const;

/** Scrolls so the element's top sits 16 px below the viewport top. */
async function scrollToTop(locator: Locator): Promise<void> {
  await locator.evaluate((el) => {
    scrollTo(0, el.getBoundingClientRect().top + scrollY - 16);
  });
}

async function shoot(page: Page, name: string): Promise<void> {
  await page.mouse.move(0, 0);
  await animationsSettled(page);
  await page.screenshot({ path: `${DIR}${name}.png`, animations: 'disabled' });
}

async function haunt(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Haunt the Cursed Bakery', exact: true }).click();
  await waitForLedger(page);
}

test.describe('result view screenshots', () => {
  test.skip(process.env['SAVE_SCREENSHOTS'] !== '1', 'set SAVE_SCREENSHOTS=1 to write docs/media');

  test.beforeAll(() => {
    mkdirSync(DIR, { recursive: true });
  });

  for (const size of SIZES) {
    test(`idle, audited, filtered, meter before and after at ${String(size.width)} px`, async ({
      page,
    }) => {
      const w = String(size.width);
      await page.setViewportSize(size);
      await page.goto(APP_PATH);
      await page.evaluate(() => document.fonts.ready);
      const haunted = page.locator('#haunted-page');
      const ledger = page.locator('#ledger');

      await scrollToTop(haunted);
      await shoot(page, `results-idle-${w}`);

      await haunt(page);
      await scrollToTop(haunted);
      await shoot(page, `results-bakery-${w}`);

      await scrollToTop(ledger);
      await shoot(page, `results-meter-before-${w}`);

      await page.getByRole('button', { name: /^Critical \d+$/ }).click();
      await scrollToTop(page.locator('.ledger-filters'));
      await shoot(page, `results-filter-${w}`);
      await page.getByRole('button', { name: /^All \d+$/ }).click();

      await page.getByRole('button', { name: 'Exorcise all auto fixes' }).click();
      await expect(page.locator('.haunt-meter__change')).toBeVisible({ timeout: 15_000 });
      await scrollToTop(ledger);
      await shoot(page, `results-meter-after-${w}`);
    });
  }

  test('reduced motion on, a marker selected, at 1280 px', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_PATH);
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole('button', { name: 'Reduce motion' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
    await haunt(page);
    await page.locator('.ghost-marker button').nth(1).click();
    await scrollToTop(page.locator('#haunted-page'));
    await page.mouse.move(0, 0);
    // No waiting for animations: under reduced motion the rows and the meter are final at once.
    await page.screenshot({ path: `${DIR}results-reduced-motion-1280.png` });
  });
});
