import { expect, test, type Page } from '@playwright/test';
import { HERO_HEADLINE } from '../../src/landing/copy';
import { APP_PATH } from './app-helpers';

// Spec 06 tasks 1.2 and 11.2 (and 11.3, the bundle check, as an e2e measurement): the landing
// page at the deployed base path. The app's own e2e specs stay as they are.

const LANDING = '/a11y-ghost-hunt/';

async function open(page: Page, width: number, height = 900): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(LANDING);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(HERO_HEADLINE, {
    ignoreCase: true,
  });
  await page.evaluate(() => document.fonts.ready);
}

test.describe('landing: entry points (06-R1)', () => {
  test('the landing page and the tool load directly and after a reload', async ({ page }) => {
    for (const path of [LANDING, APP_PATH]) {
      const first = await page.goto(path);
      expect(first?.status(), path).toBe(200);
      const again = await page.reload();
      expect(again?.status(), path).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('h1')).toHaveCount(1);
      expect(await page.title(), path).not.toBe('');
    }
  });

  test('"Try the demo in your browser" opens the tool from the hero', async ({ page }) => {
    await open(page, 1280);
    const demo = page.getByRole('link', { name: 'Try the demo in your browser' });
    await expect(demo).toHaveCount(1);
    for (const link of await demo.all()) await expect(link).toHaveAttribute('href', APP_PATH);
    await demo.first().click();
    await expect(page).toHaveURL(new RegExp(`${APP_PATH}$`));
    await expect(page.getByRole('button', { name: 'Haunt the Cursed Bakery' })).toBeVisible();
  });

  test('works without JavaScript: headline, demo link and footer are static', async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(LANDING);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Try the demo in your browser' })).toHaveAttribute(
      'href',
      APP_PATH,
    );
    await expect(page.getByRole('contentinfo')).toContainText('only in your browser');
    await context.close();
  });
});
