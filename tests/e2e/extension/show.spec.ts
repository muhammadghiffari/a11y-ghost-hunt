// Spec 07 task 3.5: "Show on page" from the real side panel's Ledger. The panel (opened as a
// page, design.md "Testing the click") posts `show` with the Reduce motion choice; the real
// content.js scrolls the tab and draws the chip; the panel selects the row and announces it.
// Focus stays where it was, in the tab and in the panel. The line "[show ...]" prints what was
// measured.
// Validates: Requirements 3.6, 4.5, 8.4 (spec 07)
import { expect, test } from '@playwright/test';
import { OVERLAY_CHIP_COLORS } from '../../../src/extension/constants';
import { ELEMENT_GONE_TEXT, markedText } from '../../../src/extension/panel/state/panelText';
import { MARKER_STYLE } from '../../../src/ui/state/markers';
import { HOST_A, near, readPixels, servePages } from './browser';
import {
  GRAY,
  centers,
  finished,
  ghostRows,
  html,
  launchE2E,
  markersAt,
  marksLine,
  openPanel,
  openTab,
  record,
  rowFor,
  statusLog,
  statusRegion,
  tabIdOf,
} from './panelSession';

const URL_SHOW = `${HOST_A}/show-on-page.html`;
// #c is far below the first screen. The page asks for smooth scrolling itself, so the jump under
// Reduce motion shows that the panel's choice reached the page.
const PAGE = html(
  'Show on page',
  `<p>Three images without a text alternative, and one button.</p>
   <button type="button">Page button</button>
   <img id="a" width="40" height="40">
   <img id="b" width="40" height="40">
   <img id="c" width="40" height="40">`,
  `<style>
    html { scroll-behavior: smooth; }
    body { margin: 0; background: ${GRAY}; height: 2600px; }
    h1, p { color: #000; margin: 16px; }
    img { position: absolute; display: block; }
    #a { left: 100px; top: 180px; }
    #b { left: 400px; top: 300px; }
    #c { left: 700px; top: 1800px; }
  </style>`,
);

/** A critical marker is 40 px plus 4 px of rings on each side. */
const HALF = (MARKER_STYLE.critical.size + 8) / 2;

test.describe('spec 07 task 3.5: Show on page from the Ledger', () => {
  test('scrolls the page without moving focus, the row gets aria-current, and a removed element is reported', async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [URL_SHOW]: { body: PAGE } });
      const tab = await openTab(ext.context, URL_SHOW);
      await tab.getByRole('button', { name: 'Page button' }).focus();
      const panel = await openPanel(ext, await tabIdOf(ext.worker, URL_SHOW));
      await finished(panel);
      await expect(marksLine(panel)).toHaveText(markedText(3));

      const show = rowFor(panel, '#c').getByRole('button', { name: 'Show on page' });
      const announced = await statusLog(panel);
      const shownLine = 'Shown on the page: Nameless: image-alt (Critical)';
      const shownCount = async (): Promise<number> =>
        (await announced()).filter((line) => line === shownLine).length;

      // Where block: 'center' puts #c: its center at the middle of the viewport.
      const target = await tab.evaluate(() => {
        const r = document.getElementById('c')?.getBoundingClientRect();
        if (r === undefined) throw new Error('no #c');
        return Math.round(r.top + scrollY + r.height / 2 - innerHeight / 2);
      });

      // Control, motion on: the page's own smooth scrolling has not arrived when the panel hears
      // the answer, so a jump below is the panel's Reduce motion and not this setup.
      await show.click();
      await expect.poll(shownCount).toBe(1);
      const smoothYAtAnswer = await tab.evaluate(() => scrollY);
      // A smooth scroll in a background tab can stall, so it ends in the foreground; then the page
      // goes back to the top at once.
      await tab.bringToFront();
      await expect.poll(() => tab.evaluate(() => scrollY)).toBe(target);
      await tab.evaluate(() => {
        scrollTo({ top: 0, behavior: 'instant' });
      });
      await expect.poll(() => tab.evaluate(() => scrollY)).toBe(0);
      // The panel in front again, so the second Show runs as the first did, with the tab behind.
      await panel.bringToFront();

      // Reduce motion in the panel: "Show on page" must jump, although the page asks for smooth.
      const motion = panel.getByRole('button', { name: 'Reduce motion' });
      await motion.click();
      await expect(motion).toHaveAttribute('aria-pressed', 'true');
      await show.click();
      await expect.poll(shownCount).toBe(2);
      await expect(statusRegion(panel)).toHaveText(shownLine);
      // Read at once: the answer came after the scroll call, so a jump has already happened.
      const scrollYAtAnswer = await tab.evaluate(() => scrollY);
      const [c] = await centers(tab, '#c');
      if (c === undefined) throw new Error('no #c');
      const pageFocus = await tab.evaluate(() => document.activeElement?.textContent ?? null);
      // Focus stays on the button in the panel; nothing moved it into the page.
      const panelFocusOnShow = await show.evaluate((el) => el === document.activeElement);
      const currentRows = await ghostRows(panel).evaluateAll((rows) =>
        rows.map((row) => row.getAttribute('aria-current')),
      );
      const [marker] = await markersAt(ext.context, tab, [{ center: c, impact: 'critical' }]);
      const [chip] = await readPixels(ext.context, await tab.screenshot(), [
        [c.x, c.y - HALF - 7], // the chip's bottom padding, above the marker
      ]);

      // The element of #b leaves the page; its row stays and the panel says why nothing moved.
      await tab.evaluate(() => {
        document.getElementById('b')?.remove();
      });
      const showB = rowFor(panel, '#b').getByRole('button', { name: 'Show on page' });
      await showB.click();
      const alert = panel.getByRole('alert');
      await expect(alert).toHaveText(ELEMENT_GONE_TEXT);
      const currentAfterGone = await ghostRows(panel).evaluateAll((rows) =>
        rows.map((row) => row.getAttribute('aria-current')),
      );
      record('show', {
        target,
        smoothYAtAnswer,
        scrollYAtAnswer,
        center: c,
        pageFocus,
        panelFocusOnShow,
        currentRows,
        marker,
        chip,
        alert: await alert.innerText(),
        currentAfterGone,
      });

      expect(smoothYAtAnswer).toBeLessThan(target / 2);
      expect(scrollYAtAnswer).toBe(target);
      expect(Math.abs(c.y - 360)).toBeLessThanOrEqual(1); // block: 'center' in a 720 px viewport
      expect(pageFocus).toBe('Page button');
      await expect(tab.getByRole('button', { name: 'Page button' })).toBeFocused();
      expect(panelFocusOnShow).toBe(true);
      // Rows are in ghost order: #a, #b, #c.
      expect(currentRows).toEqual([null, null, 'true']);
      expect(marker?.marked).toBe(true);
      expect(near(chip ?? [0, 0, 0, 0], OVERLAY_CHIP_COLORS.bg)).toBe(true);
      await expect(showB).toBeFocused();
      await expect(ghostRows(panel)).toHaveCount(3);
      expect(currentAfterGone).toEqual([null, null, 'true']);
    } finally {
      await ext.context.close();
    }
  });
});
