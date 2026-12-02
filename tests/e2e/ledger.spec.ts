// Spec 04 task 7: Ledger filters, two-way selection, keyboard-only use, the Haunting meter and
// the results reveal, in the production build.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { levelLabel } from '../../src/core/level';
import { appAxeViolations, downloadReport, hauntBakery } from './app-helpers';

const ledger = (page: Page) => page.getByRole('region', { name: 'Ledger' });
const rows = (page: Page) =>
  ledger(page).getByRole('list', { name: 'Ghosts' }).getByRole('listitem');
const markers = (page: Page) => page.locator('.ghost-overlay .ghost-marker');
const status = (page: Page) => page.locator('#status-region');
const impactButton = (page: Page, name: string) =>
  ledger(page)
    .getByRole('group', { name: 'Impact' })
    .getByRole('button', { name: new RegExp(`^${name} \\d+$`) });

/** Presses Tab until the locator has focus; fails after `max` presses (no keyboard trap). */
async function tabTo(page: Page, target: Locator, max = 120): Promise<void> {
  for (let i = 0; i < max; i += 1) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached ${target.toString()}`);
}

/** True when the marker's center is inside the part of the Stage that is scrolled into view. */
async function markerInView(page: Page, marker: Locator): Promise<boolean> {
  const stage = await page.getByRole('region', { name: 'Haunted Page, scrollable' }).boundingBox();
  const box = await marker.boundingBox();
  if (stage === null || box === null) return false;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  return x >= stage.x && x <= stage.x + stage.width && y >= stage.y && y <= stage.y + stage.height;
}

test.describe('filters (R3.2, R3.3)', () => {
  test('impact and species filter the Ledger and the markers together, announced in the status region', async ({
    page,
  }) => {
    await hauntBakery(page, 1280);
    const { report } = await downloadReport(page);
    const total = report.counts.total;
    await expect(rows(page)).toHaveCount(total);
    await expect(impactButton(page, 'All')).toHaveAttribute('aria-pressed', 'true');

    await impactButton(page, 'Critical').click();
    await expect(impactButton(page, 'Critical')).toHaveAttribute('aria-pressed', 'true');
    await expect(impactButton(page, 'All')).toHaveAttribute('aria-pressed', 'false');
    const critical = report.counts.byImpact.critical;
    await expect(rows(page)).toHaveCount(critical);
    await expect(markers(page)).toHaveCount(critical);
    await expect(page.locator('.ghost-marker--critical')).toHaveCount(critical);
    await expect(status(page)).toHaveText(`Showing ${String(critical)} of ${String(total)} ghosts`);
    await expect(ledger(page)).toContainText(
      `Showing ${String(critical)} of ${String(total)} ghosts`,
    );
    // Pressed is never color alone: a check icon and a 2 px edge.
    await expect(impactButton(page, 'Critical').locator('.filter-button__check')).toHaveCount(1);
    expect(
      await impactButton(page, 'Critical').evaluate((el) => getComputedStyle(el).borderTopWidth),
    ).toBe('2px');

    // AND: critical and Faded share no ghost in the Cursed Bakery.
    await page.getByLabel('Species').selectOption('Faded');
    await expect(rows(page)).toHaveCount(0);
    await expect(markers(page)).toHaveCount(0);
    await expect(ledger(page)).toContainText('No ghosts match these filters.');
    await expect(status(page)).toHaveText(`Showing 0 of ${String(total)} ghosts`);

    await page.getByRole('button', { name: 'Show all ghosts' }).click();
    await expect(rows(page)).toHaveCount(total);
    await expect(markers(page)).toHaveCount(total);
    await expect(impactButton(page, 'All')).toBeFocused();
    await expect(page.getByLabel('Species')).toHaveValue('all');
    await expect(status(page)).toHaveText(`Showing ${String(total)} of ${String(total)} ghosts`);
  });
});

test.describe('two-way selection (R2.3, R3.4)', () => {
  test('a marker click focuses its row heading; "Show on page" scrolls the Stage to the marker', async ({
    page,
  }) => {
    await hauntBakery(page, 1280);
    // Marker to row.
    const marker = markers(page).nth(4);
    const ghostId = await marker.getAttribute('data-ghost-id');
    await marker.locator('button').click();
    const current = ledger(page).locator('li[aria-current="true"]');
    await expect(current).toHaveCount(1);
    await expect(current.getByRole('heading', { level: 3 })).toBeFocused();
    await expect(current).toBeInViewport();
    await expect(marker).toHaveClass(/ghost-marker--selected/);

    // Row to marker: a row far down the list, whose marker starts outside the Stage view.
    const last = rows(page).last();
    const lastHeading = await last.getByRole('heading', { level: 3 }).textContent();
    const button = last.getByRole('button', { name: 'Show on page' });
    await button.click();
    await expect(button).toBeFocused();
    await expect(ledger(page).locator('li[aria-current="true"]')).toHaveCount(1);
    await expect(last).toHaveAttribute('aria-current', 'true');
    const selected = page.locator('.ghost-marker--selected');
    await expect(selected).toHaveCount(1);
    expect(await selected.getAttribute('data-ghost-id')).not.toBe(ghostId);
    await expect.poll(() => markerInView(page, selected)).toBe(true);
    await expect(selected.locator('.ghost-marker__label')).toBeVisible();
    await expect(status(page)).toHaveText(
      `Shown on the Haunted Page: ${(lastHeading ?? '').replace(/\s+/g, ' ')} (Serious).`,
    );
  });

  test('below 1024 px, "Show on page" brings the Haunted Page into view', async ({ page }) => {
    await hauntBakery(page, 375, 812);
    const button = rows(page).nth(6).getByRole('button', { name: 'Show on page' });
    await button.click();
    const selected = page.locator('.ghost-marker--selected');
    await expect(selected).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Haunted Page, scrollable' })).toBeInViewport();
    await expect.poll(() => markerInView(page, selected)).toBe(true);
    await expect(button).toBeFocused();
  });
});

test.describe('keyboard only (R7.4, for the Ledger)', () => {
  test('filters, the species select and "Show on page" work with Tab, Enter, Space and arrows', async ({
    page,
  }) => {
    await hauntBakery(page, 1280);
    const { report } = await downloadReport(page); // a mouse click, so it comes first
    // Start from the top of the document, as a keyboard user arriving on the page would.
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
      scrollTo(0, 0);
    });

    await tabTo(page, impactButton(page, 'Serious'));
    await page.keyboard.press('Enter');
    await expect(impactButton(page, 'Serious')).toHaveAttribute('aria-pressed', 'true');
    await expect(impactButton(page, 'Serious')).toBeFocused();
    const serious = report.ghosts.filter((g) => g.impact === 'serious');
    await expect(rows(page)).toHaveCount(serious.length);

    // Shift+Tab goes back through the buttons: Critical, then All.
    await page.keyboard.press('Shift+Tab');
    await expect(impactButton(page, 'Critical')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(impactButton(page, 'Critical')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Space'); // All
    await expect(impactButton(page, 'All')).toHaveAttribute('aria-pressed', 'true');

    const select = page.getByLabel('Species');
    await tabTo(page, select, 10);
    await page.keyboard.press('ArrowDown');
    const species = await select.inputValue();
    expect(species).not.toBe('all');
    const matching = report.ghosts.filter((g) => g.species === species).length;
    await expect(rows(page)).toHaveCount(matching);
    await expect(status(page)).toHaveText(
      `Showing ${String(matching)} of ${String(report.counts.total)} ghosts`,
    );

    // The next stop after the filters is the first row's "Show on page".
    await page.keyboard.press('Tab');
    const first = rows(page).first().getByRole('button', { name: 'Show on page' });
    await expect(first).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(rows(page).first()).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('.ghost-marker--selected')).toHaveCount(1);
    await expect(first).toBeFocused();
    // Escape closes the selected marker's label without moving focus.
    await expect(page.locator('.ghost-marker--selected .ghost-marker__label')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.ghost-marker__label')).toHaveCount(0);
    await expect(first).toBeFocused();
    // Markers are never Tab stops, and Tab moves on through the Ledger.
    await page.keyboard.press('Tab');
    const active = await page.evaluate(() => document.activeElement?.closest('.ghost-overlay'));
    expect(active).toBeNull();
  });
});

test.describe('Haunting meter (R4)', () => {
  test('a meter with name, range and value text; after "Exorcise all auto fixes" it shows the change', async ({
    page,
  }) => {
    await hauntBakery(page, 1280);
    const { report } = await downloadReport(page);
    const meter = page.getByRole('meter', { name: 'Haunting Level' });
    await expect(meter).toHaveAttribute('aria-valuemin', '0');
    await expect(meter).toHaveAttribute('aria-valuemax', '100');
    await expect(meter).toHaveAttribute('aria-valuenow', String(report.level));
    await expect(meter).toHaveAttribute(
      'aria-valuetext',
      `${String(report.level)} out of 100, ${levelLabel(report.level)}`,
    );
    await expect(ledger(page).locator('.haunt-meter__text')).toHaveText(
      `Haunting level ${String(report.level)} of 100: ${levelLabel(report.level)}`,
    );
    await expect(ledger(page).locator('.haunt-meter__change')).toHaveCount(0);
    // The fill is a transform, with --dur-meter.
    const fill = ledger(page).locator('.haunt-meter__fill');
    expect(await fill.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0.6s');

    await page.getByRole('button', { name: 'Exorcise all auto fixes' }).click();
    const change = ledger(page).locator('.haunt-meter__change');
    await expect(change).toBeVisible({ timeout: 15_000 });
    const after = Number(await meter.getAttribute('aria-valuenow'));
    expect(after).toBeLessThan(report.level);
    await expect(change).toHaveText(
      `After the last change: ${String(report.level)} to ${String(after)}`,
    );
    await expect(meter).toHaveAttribute(
      'aria-valuetext',
      `${String(after)} out of 100, ${levelLabel(after)}`,
    );
    expect(await appAxeViolations(page)).toEqual([]);
  });
});

test.describe('results reveal and reduced motion', () => {
  const animation = (locator: Locator) =>
    locator.evaluate((el) => getComputedStyle(el).animationName);

  test('the first 12 rows rise in once; a filter change does not replay it', async ({ page }) => {
    await hauntBakery(page, 1280);
    await expect(rows(page)).toHaveCount(13);
    expect(await animation(rows(page).first())).toBe('ledger-row-in');
    expect(await animation(rows(page).nth(11))).toBe('ledger-row-in');
    expect(await animation(rows(page).nth(12))).toBe('none');
    expect(
      await rows(page)
        .nth(11)
        .evaluate((el) => getComputedStyle(el).animationDelay),
    ).toBe('0.33s');
    expect(await animation(ledger(page).locator('.haunt-meter__fill'))).toBe('meter-fill');

    await impactButton(page, 'Critical').click();
    await impactButton(page, 'All').click();
    expect(await animation(rows(page).first())).toBe('none');
  });

  for (const via of ['toggle', 'system'] as const) {
    test(`under reduced motion (${via}) rows and the meter fill appear at once`, async ({
      page,
    }) => {
      if (via === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto('/a11y-ghost-hunt/app/');
      if (via === 'toggle') await page.getByRole('button', { name: 'Reduce motion' }).click();
      await page.getByRole('button', { name: 'Haunt the Cursed Bakery', exact: true }).click();
      await expect(rows(page)).toHaveCount(13);
      expect(await animation(rows(page).first())).toBe('none');
      expect(
        await rows(page)
          .first()
          .evaluate((el) => getComputedStyle(el).opacity),
      ).toBe('1');
      const fill = ledger(page).locator('.haunt-meter__fill');
      expect(await animation(fill)).toBe('none');
      expect(await fill.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
    });
  }
});

test.describe('the app stays clean with filters and a selection', () => {
  for (const width of [375, 768, 1280] as const) {
    test(`axe reports no violations at ${String(width)} px`, async ({ page }) => {
      await hauntBakery(page, width);
      await impactButton(page, 'Serious').click();
      await rows(page).first().getByRole('button', { name: 'Show on page' }).click();
      await expect(page.locator('.ghost-marker--selected')).toHaveCount(1);
      expect(await appAxeViolations(page)).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
