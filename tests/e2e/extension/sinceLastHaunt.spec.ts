// Spec 07 task 15: "Since the last Haunt" in the real panel (panel.html?tab=<id> opened as a page,
// the e2e build). The fixture's DOM is changed from the page's own world between two Haunts, then
// the tab is reloaded (the same page) and then sent to another page. The line
// "[since last haunt]" prints what was measured.
// Validates: Requirements 17.1, 17.2, 17.3 (spec 07)
import { expect, test, type Page } from '@playwright/test';
import {
  EXORCISED_LIST_LABEL,
  SINCE_HEADING,
} from '../../../src/extension/panel/components/SinceLastHauntSection';
import { HOST_A, loaded, servePages } from './browser';
import {
  finished,
  hauntAgain,
  html,
  launchE2E,
  openPanel,
  openTab,
  record,
  tabIdOf,
} from './panelSession';

const URL_A = `${HOST_A}/before-after.html`;
const URL_B = `${HOST_A}/another-page.html`;
const PAGE_A = html(
  'Before and after',
  `<p>Two images without a text alternative.</p>
   <img id="a" width="40" height="40"><img id="b" width="40" height="40">`,
);
const PAGE_B = html('Another page', `<p>One image.</p><img id="z" width="40" height="40">`);

const since = (panel: Page) => panel.getByRole('region', { name: SINCE_HEADING });
const exorcisedList = (panel: Page) =>
  since(panel).getByRole('list', { name: EXORCISED_LIST_LABEL }).getByRole('listitem');

/** Waits for the page-changed state after a navigation or reload of the tab. */
async function pageChanged(panel: Page): Promise<void> {
  await expect(panel.locator('#ledger')).toHaveCount(0);
}

test.describe('spec 07 task 15: since the last Haunt', () => {
  test('a changed DOM, a reload of the same page and another page', async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [URL_A]: { body: PAGE_A }, [URL_B]: { body: PAGE_B } });
      const tab = await openTab(ext.context, URL_A);
      const panel = await openPanel(ext, await tabIdOf(ext.worker, URL_A));
      await finished(panel);
      const first = await since(panel).count();

      // The page's own script removes #a and adds #c; the same document, so Haunt uses the port.
      await tab.evaluate(() => {
        document.getElementById('a')?.remove();
        const img = document.createElement('img');
        img.id = 'c';
        img.width = 40;
        img.height = 40;
        document.querySelector('main')?.append(img);
      });
      await hauntAgain(panel);
      const changed = {
        summary: await since(panel).locator('p').innerText(),
        exorcised: await exorcisedList(panel).allInnerTexts(),
      };

      // A reload: a new document of the same page, so the comparison is with [b, c].
      await tab.reload();
      await loaded(tab);
      await pageChanged(panel);
      await hauntAgain(panel);
      const reloaded = {
        summary: await since(panel).locator('p').innerText(),
        exorcised: await exorcisedList(panel).allInnerTexts(),
      };

      // Another page: nothing to compare with.
      await tab.goto(URL_B);
      await loaded(tab);
      await pageChanged(panel);
      await hauntAgain(panel);
      const other = await since(panel).count();
      const otherRows = await panel
        .getByRole('list', { name: 'Ghosts' })
        .getByRole('listitem')
        .count();

      record('since last haunt', { first, changed, reloaded, other, otherRows });
      expect(first).toBe(0);
      expect(changed).toEqual({
        summary: 'Since the last Haunt: 1 exorcised, 1 new, 1 still here.',
        exorcised: ['image-alt on #a'],
      });
      expect(reloaded).toEqual({
        summary: 'Since the last Haunt: 1 exorcised, 1 new, 1 still here.',
        exorcised: ['image-alt on #c'],
      });
      expect(other).toBe(0);
      expect(otherRows).toBe(1);
      // Above the Ledger, in reading order.
      await tab.goto(URL_A);
      await loaded(tab);
      await pageChanged(panel);
      await hauntAgain(panel);
      await hauntAgain(panel);
      const order = await panel.evaluate(() =>
        [...document.querySelectorAll('#main > section')].map(
          (s) => s.getAttribute('aria-label') ?? s.getAttribute('aria-labelledby'),
        ),
      );
      expect(order).toEqual(['seance-heading', 'Since the last Haunt', 'ledger-heading']);
      const storage = await panel.evaluate(() => ({
        local: Object.keys(localStorage),
        session: Object.keys(sessionStorage),
      }));
      record('since storage', storage);
      // Only the Reduce motion choice may be in the panel's storage (07-R6.3); nothing of the audit.
      expect(storage.session).toEqual([]);
      expect(storage.local.every((k) => k === 'ghost-hunt-motion')).toBe(true);
    } finally {
      await ext.context.close();
    }
  });
});
