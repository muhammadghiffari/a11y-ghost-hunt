// Spec 07 task 7.4: the side panel reflows at 320 CSS px without horizontal scrolling (07-R4.6),
// stays usable at 200% text (07-R4.6), and the release manifest declares the `_execute_action`
// command (07-R8.1). Text is enlarged the way the browser's font size setting does it: CDP
// `Page.setFontSizes` doubles the default font size (16 px to 32 px, monospace 13 px to 26 px),
// and the panel sizes its text from it (base.css: `html { font-size: 100% }`). Whether the
// shortcut acts like a click, Grant included, is not tested here (U38, manual check M1).
// Validates: Requirements 4.6, 8.1
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { HOST_A, RELEASE_BUILD_DIR, launchWithExtension, loaded, servePages } from './browser';
import {
  finished,
  hauntButton,
  launchE2e,
  openPanel,
  openTab,
  record,
  tabIdOf,
  type Extension,
} from './panelHelpers';

const BAKERY = readFileSync(resolve('src/demo/cursed-bakery.html'), 'utf8');
/** A long address with no break opportunity, for the "Page:" line. */
const LONG_PATH = `/${'haunted-'.repeat(12)}bakery-${'x'.repeat(80)}.html`;

interface Layout {
  width: number;
  rootFontSize: string;
  /** scrollWidth minus clientWidth of the root: more than 0 scrolls sideways. */
  sideways: number;
  /** Boxes that reach past the left or right edge of the viewport. */
  pastEdge: string[];
  /** Boxes that hide overflowing content sideways (overflow-x hidden or clip). */
  clipped: string[];
}

function layout(panel: Page): Promise<Layout> {
  return panel.evaluate(() => {
    const root = document.documentElement;
    const edge = root.clientWidth;
    const name = (el: Element): string => {
      const classes = typeof el.className === 'string' ? el.className.trim() : '';
      return `${el.localName}${el.id === '' ? '' : `#${el.id}`}${
        classes === '' ? '' : `.${classes.split(/\s+/).join('.')}`
      }`;
    };
    const pastEdge: string[] = [];
    const clipped: string[] = [];
    for (const el of document.body.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      // Visually hidden (1 px) and empty boxes have nothing to see.
      if (r.width <= 1 || r.height <= 1) continue;
      if (r.left < -0.5 || r.right > edge + 0.5) {
        pastEdge.push(`${name(el)} ${String(Math.round(r.left))}..${String(Math.round(r.right))}`);
      }
      const { overflowX } = getComputedStyle(el);
      if ((overflowX === 'hidden' || overflowX === 'clip') && el.scrollWidth > el.clientWidth + 1) {
        clipped.push(`${name(el)} ${String(el.scrollWidth)} > ${String(el.clientWidth)}`);
      }
    }
    return {
      width: edge,
      rootFontSize: getComputedStyle(root).fontSize,
      sideways: root.scrollWidth - root.clientWidth,
      pastEdge,
      clipped,
    };
  });
}

const fits = (l: Layout): { sideways: boolean; pastEdge: string[]; clipped: string[] } => ({
  sideways: l.sideways > 0,
  pastEdge: l.pastEdge,
  clipped: l.clipped,
});
const FITS = { sideways: false, pastEdge: [], clipped: [] };

async function bakeryPanel(
  ext: Extension,
  viewport: { width: number; height: number },
): Promise<{ panel: Page; tab: Page; url: string }> {
  const url = `${HOST_A}${LONG_PATH}`;
  await servePages(ext.context, { [url]: { body: BAKERY } });
  const tab = await openTab(ext.context, url);
  const panel = await openPanel(ext, await tabIdOf(ext.worker, url), { viewport });
  await finished(panel);
  return { panel, tab, url };
}

/** Doubles the panel's default font sizes, as the browser's font size setting does. */
async function doubleText(ext: Extension, panel: Page): Promise<void> {
  const cdp = await ext.context.newCDPSession(panel);
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
  await expect
    .poll(() => panel.evaluate(() => getComputedStyle(document.documentElement).fontSize))
    .toBe('32px');
}

test.describe('spec 07 task 7.4: reflow, text size and the shortcut', () => {
  test('at 320 CSS px nothing scrolls sideways or is cut off, in the results, idle and error states', async () => {
    const ext = await launchE2e();
    try {
      const { panel, tab, url } = await bakeryPanel(ext, { width: 320, height: 800 });
      const states: Record<string, Layout> = {};
      await expect(panel.getByText(`Page: ${url}`)).toBeVisible();
      states['results'] = await layout(panel);

      await tab.reload();
      await loaded(tab);
      await expect(panel.locator('#ledger')).toHaveCount(0);
      states['idle'] = await layout(panel);

      // The longest alert: the injection refusal with the browser's message (about:blank).
      const tabId = await tabIdOf(ext.worker, url);
      await tab.goto('about:blank');
      const refused = await openPanel(ext, tabId, { viewport: { width: 320, height: 800 } });
      await expect(refused.getByRole('button', { name: 'Try the audit again' })).toBeVisible({
        timeout: 20_000,
      });
      states['error'] = await layout(refused);

      // Positive control: a box wider than the panel and a box that cuts its text off, added to
      // the panel's DOM by the test, are both found.
      await refused.evaluate(() => {
        const wide = document.createElement('div');
        wide.className = 'control-wide';
        wide.style.setProperty('width', '600px');
        wide.style.setProperty('height', '10px');
        const cut = document.createElement('p');
        cut.className = 'control-cut';
        cut.style.setProperty('width', '100px');
        cut.style.setProperty('overflow', 'hidden');
        cut.style.setProperty('white-space', 'nowrap');
        cut.textContent = 'A sentence far too long for one hundred pixels.';
        document.getElementById('main')?.append(wide, cut);
      });
      const control = await layout(refused);

      record('reflow 320', { ...states, control });
      for (const [state, measured] of Object.entries(states)) {
        expect({ state, width: measured.width, ...fits(measured) }).toEqual({
          state,
          width: 320,
          ...FITS,
        });
      }
      expect(control.sideways).toBeGreaterThan(0);
      expect(control.pastEdge).toContainEqual(expect.stringMatching(/^div\.control-wide /));
      expect(control.clipped).toContainEqual(expect.stringMatching(/^p\.control-cut /));
    } finally {
      await ext.context.close();
    }
  });

  // 200% text at the narrowest width, the hardest case: if it fits here, it fits wider too.
  test('at 200% text and 320 CSS px the panel still reflows and its controls work', async () => {
    const ext = await launchE2e();
    try {
      const { panel } = await bakeryPanel(ext, { width: 320, height: 800 });
      await doubleText(ext, panel);
      const results = await layout(panel);

      // The controls still work: a filter, a download, and Haunt again.
      const ledger = panel.getByRole('region', { name: 'Ledger' });
      await ledger.getByRole('button', { name: /^Critical \d+$/ }).click();
      await expect(panel.locator('#status-region')).toContainText(/^Showing \d+ of \d+ ghosts/);
      const filtered = await layout(panel);
      const [download] = await Promise.all([
        panel.waitForEvent('download'),
        panel.getByRole('button', { name: 'Download JSON' }).click(),
      ]);
      const downloaded = download.suggestedFilename();
      await hauntButton(panel).click();
      await finished(panel);
      const status = (await panel.locator('#status-region').innerText()).trim();

      record('text 200% at 320', { results, filtered, downloaded, status });
      expect(results.rootFontSize).toBe('32px');
      expect(fits(results)).toEqual(FITS);
      expect(fits(filtered)).toEqual(FITS);
      expect(downloaded).toMatch(/\.json$/);
      expect(status).toMatch(/^Audit finished: \d+ ghosts?\./);
    } finally {
      await ext.context.close();
    }
  });

  test('the release manifest declares _execute_action, and Chromium registers the command', async () => {
    const manifest = JSON.parse(readFileSync(join(RELEASE_BUILD_DIR, 'manifest.json'), 'utf8')) as {
      commands?: Record<string, unknown>;
    };
    expect(manifest.commands?.['_execute_action']).toEqual({
      suggested_key: { default: 'Alt+Shift+G' },
      description: 'Haunt this page',
    });
    const { context, worker } = await launchWithExtension(RELEASE_BUILD_DIR, {
      channel: 'chromium',
    });
    try {
      if (worker === null) throw new Error('the release build did not load');
      const commands = await worker.evaluate(() => chrome.commands.getAll());
      record('commands', commands);
      expect(commands).toContainEqual(expect.objectContaining({ name: '_execute_action' }));
    } finally {
      await context.close();
    }
  });
});
