// The app's own accessibility in the five states the design pass changed (spec 04 R7.1, R7.2,
// R5.3), at 375, 768 and 1280 px: first run, input error, after a Haunt, a filter active, after
// "Exorcise all auto fixes". axe runs with the product's own tags once every finite animation has
// finished (app-helpers), and the audited frame's content is left out (R7.1).
import { expect, test, type Page } from '@playwright/test';
import { APP_PATH, appAxeViolations, waitForLedger } from './app-helpers';

const noSidewaysScroll = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const width of [375, 768, 1280] as const) {
  test(`axe finds nothing in five states at ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(APP_PATH);
    await page.evaluate(() => document.fonts.ready);
    const states: Record<string, string[]> = {};

    states['first run'] = await appAxeViolations(page);

    await page.getByRole('button', { name: 'Haunt', exact: true }).click();
    await expect(page.locator('#paste-input')).toHaveAttribute('aria-invalid', 'true');
    states['input error'] = await appAxeViolations(page);

    await page.getByRole('button', { name: 'Haunt the Cursed Bakery', exact: true }).click();
    await waitForLedger(page);
    states['after a Haunt'] = await appAxeViolations(page);

    await page
      .getByRole('region', { name: 'Ledger' })
      .getByRole('button', { name: /^Critical \d+$/ })
      .click();
    await expect(page.locator('#status-region')).toContainText('Showing 3 of 13 ghosts');
    states['filter active'] = await appAxeViolations(page);

    await page.getByRole('button', { name: 'Exorcise all auto fixes' }).click();
    await expect(page.locator('.haunt-meter__change')).toBeVisible({ timeout: 15_000 });
    states['after Exorcism'] = await appAxeViolations(page);

    expect(states).toEqual({
      'first run': [],
      'input error': [],
      'after a Haunt': [],
      'filter active': [],
      'after Exorcism': [],
    });
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0);
  });
}

test('200% zoom at 1280 px and 200% text after a Haunt: nothing scrolls sideways', async ({
  browser,
}) => {
  // 200% browser zoom of a 1280 px window: 640 CSS px at device scale 2.
  const context = await browser.newContext({
    viewport: { width: 640, height: 450 },
    deviceScaleFactor: 2,
  });
  const zoomed = await context.newPage();
  await zoomed.goto(APP_PATH);
  await zoomed.getByRole('button', { name: 'Haunt the Cursed Bakery', exact: true }).click();
  await waitForLedger(zoomed);
  expect(await noSidewaysScroll(zoomed)).toBeLessThanOrEqual(0);
  const stage = zoomed.getByRole('region', { name: 'Haunted Page, scrollable' });
  expect(await stage.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(await appAxeViolations(zoomed)).toEqual([]);
  await context.close();

  // Text resized to 200% at 1280 px wide (WCAG 1.4.4).
  const text = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await text.goto(APP_PATH);
  await text.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await text.getByRole('button', { name: 'Haunt the Cursed Bakery', exact: true }).click();
  await waitForLedger(text);
  expect(await noSidewaysScroll(text)).toBeLessThanOrEqual(0);
  await text.close();
});
