// The full flow with the keyboard only (spec 04 R7.4): load a demo and Haunt it, move through the
// Ledger, select a ghost, apply an Exorcism fix, undo it, redo it, download the fixed HTML. Every
// stop on the way shows the 3 px focus ring (R5.2), and Tab always moves on (no keyboard trap).
import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { APP_PATH, waitForLedger } from './app-helpers';

/**
 * Presses Tab until the target has focus. Every element focused on the way must show the ring
 * (the audited frame draws its own page's focus, so a stop inside it is skipped), and the target
 * must be reached within `max` presses.
 */
async function tabTo(page: Page, target: Locator, max = 250): Promise<void> {
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (el === null || el === document.body) return { tag: 'BODY', ring: '' };
      const s = getComputedStyle(el);
      return {
        tag: el.tagName,
        ring: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineOffset}`,
        name: el.textContent?.trim().slice(0, 40) ?? '',
      };
    });
    if (stop.tag !== 'IFRAME' && stop.tag !== 'BODY') {
      expect(stop.ring, `focus ring on ${JSON.stringify(stop)}`).toBe('solid 3px 3px');
    }
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error(`Tab never reached ${target.toString()}`);
}

test('keyboard only: Haunt, read, select, exorcise, undo, redo, download', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(APP_PATH);
  await page.evaluate(() => document.fonts.ready);

  // The skip link comes first and lands on main.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);

  const bakery = page.getByRole('button', { name: 'Haunt the Cursed Bakery', exact: true });
  await tabTo(page, bakery);
  await page.keyboard.press('Enter');
  await waitForLedger(page);

  // The Ledger: the first ghost's "Show on page" selects it and keeps focus.
  const ledger = page.getByRole('region', { name: 'Ledger' });
  const firstRow = ledger.getByRole('list', { name: 'Ghosts' }).getByRole('listitem').first();
  const show = firstRow.getByRole('button', { name: 'Show on page' });
  await tabTo(page, show);
  await page.keyboard.press('Enter');
  await expect(firstRow).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('.ghost-marker--selected')).toHaveCount(1);
  await expect(show).toBeFocused();
  await page.keyboard.press('Escape'); // closes the marker's label, focus stays
  await expect(show).toBeFocused();

  // Exorcism: all auto fixes, then undo and redo.
  const level = page.getByRole('meter', { name: 'Haunting Level' });
  const before = Number(await level.getAttribute('aria-valuenow'));
  await tabTo(page, page.getByRole('button', { name: 'Exorcise all auto fixes' }));
  await page.keyboard.press('Enter');
  await expect(page.locator('.haunt-meter__change')).toBeVisible({ timeout: 15_000 });
  const after = Number(await level.getAttribute('aria-valuenow'));
  expect(after).toBeLessThan(before);

  await tabTo(page, page.getByRole('button', { name: 'Undo last' }));
  await page.keyboard.press('Enter');
  await expect(level).toHaveAttribute('aria-valuenow', String(before), { timeout: 15_000 });

  await tabTo(page, page.getByRole('button', { name: 'Redo' }));
  await page.keyboard.press('Enter');
  await expect(level).toHaveAttribute('aria-valuenow', String(after), { timeout: 15_000 });

  // The fixed HTML downloads from the keyboard.
  const download = page.getByRole('button', { name: 'Download fixed HTML' });
  await tabTo(page, download);
  const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
  expect(file.suggestedFilename()).toBe('cursed-bakery-exorcised.html');
  expect(readFileSync(await file.path(), 'utf8')).toContain('<');

  // No trap: Tab keeps moving through the rest of the page to the footer links.
  await tabTo(page, page.getByRole('link', { name: 'Credits and licenses' }));
});
