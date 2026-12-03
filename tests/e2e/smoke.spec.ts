import { expect, test } from '@playwright/test';

// Must match BASE in playwright.config.ts (the production base path).
const BASE = '/a11y-ghost-hunt/';

for (const [name, path] of [
  ['landing', BASE],
  ['tool', `${BASE}app/`],
] as const) {
  test(`${name} page loads under the production base path with one h1`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    // The React entry module loaded (its asset URL carries the base path). The landing page's
    // static markup has no motion toggle; only its React entry renders one (spec 06).
    if (name === 'tool') await expect(page.locator('#root main#main')).toBeVisible();
    else
      await expect(
        page.locator('#root').getByRole('button', { name: 'Reduce motion' }),
      ).toBeVisible();
  });
}
