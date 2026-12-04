// Spec 07 task 5.3: the side panel's failure states, with the real panel (panel.html?tab=<id>
// opened as a page, design.md "Testing the click"), the real content.js and the browser's own
// refusals. Every failure is in the panel's one role="alert" region with its reason and a next
// step, and "Try the audit again" only where a retry can change the answer (07-R7.1 to R7.6).
// Each test prints what it measured on a line that starts with "[failures ...]".
//
// Not here: a PDF and an SVG (content.js answers NOT_HTML; audit.spec.ts), a file: page (the e2e
// build cannot see a file tab's address, which the panel's FILE_ACCESS text depends on), and
// AXE_FAILED (no page can make axe-core fail from outside the isolated world). Unit tests cover
// those three with a fake browser and a fake port (usePanelAudit.test.tsx).
// Validates: Requirements 2.8, 7.1, 7.3, 7.6 (spec 07)
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  NO_GRANT_TEXT,
  RESTRICTED_TEXT,
  TAB_GONE_TEXT,
  UNKNOWN_LEAD,
  UNKNOWN_NEXT_STEP,
  classifyInjectionError,
} from '../../../src/extension/injectionErrors';
import {
  BUSY_FAILURE,
  PAGE_CHANGED_TEXT,
  RETRY_LABEL,
  TIMEOUT_FAILURE,
} from '../../../src/extension/panel/state/panelText';
import { CROSS, HOST_A, servePages } from './browser';
import { blockTab } from './panelHelpers';
import {
  finished,
  ghostRows,
  html,
  launchE2E,
  openPanel,
  openTab,
  record,
  statusLog,
  tabIdOf,
  type Extension,
} from './panelSession';

const BAKERY = readFileSync(resolve('src/demo/cursed-bakery.html'), 'utf8');
const URL_START = `${HOST_A}/start.html`;
const START = html(
  'Start',
  '<p>One image without a text alternative.</p><img id="a" width="40" height="40">',
);

const alertOf = (panel: Page) => panel.getByRole('alert');
const retryOf = (panel: Page) => panel.getByRole('button', { name: RETRY_LABEL });
const hauntOf = (panel: Page) => panel.getByRole('button', { name: 'Haunt', exact: true });

/** The test tab on the start page, and its id, read while the e2e build can still see it. */
async function startTab(ext: Extension): Promise<{ tab: Page; tabId: number }> {
  const tab = await openTab(ext.context, URL_START);
  return { tab, tabId: await tabIdOf(ext.worker, URL_START) };
}

/** What chrome.* rejects with, called from the panel page; null when the call worked. */
function rejection(
  panel: Page,
  call: 'get' | 'all' | 'top',
  tabId: number,
): Promise<string | null> {
  return panel.evaluate(
    async ({ kind, id }) => {
      const run =
        kind === 'get'
          ? chrome.tabs.get(id)
          : chrome.scripting.executeScript({
              target:
                kind === 'all' ? { tabId: id, allFrames: true } : { tabId: id, frameIds: [0] },
              files: ['axe.min.js'],
            });
      return run.then(
        () => null,
        (e: unknown) => (e instanceof Error ? e.message : String(e)),
      );
    },
    { kind: call, id: tabId },
  );
}

test.describe('spec 07 task 5.3: failure states in the side panel', () => {
  test('no access to the tab: the reason and the toolbar step, and a retry that works once access is there', async () => {
    const ext = await launchE2E();
    try {
      const url = `${CROSS}/no-access.html`;
      await servePages(ext.context, {
        [URL_START]: { body: START },
        [url]: { body: html('No access', '<p>A page on another host.</p>') },
      });
      const { tab, tabId } = await startTab(ext);
      // localhost is not 127.0.0.1, so the e2e build has no permission here: as without the Grant.
      await tab.goto(url);
      const panel = await openPanel(ext, tabId);
      await expect(alertOf(panel)).toHaveText(NO_GRANT_TEXT, { timeout: 20_000 });
      await expect(retryOf(panel)).toBeFocused();
      const pageLines = await panel.locator('.seance__page').count();
      const ledgers = await panel.locator('#ledger').count();
      const said = await rejection(panel, 'all', tabId);

      // Retry while there is still no access: the same answer again.
      const announced = await statusLog(panel);
      await retryOf(panel).click();
      await expect.poll(announced).toEqual(['Auditing...']);
      await expect(alertOf(panel)).toHaveText(NO_GRANT_TEXT);

      // The tab shows a page the build may script (as after a click on the toolbar button).
      await tab.goto(URL_START);
      await retryOf(panel).click();
      await finished(panel);
      const rows = await ghostRows(panel).count();
      record('failures no access', {
        said,
        pageLines,
        ledgers,
        rows,
        announced: await announced(),
      });

      expect(said).not.toBeNull();
      expect(classifyInjectionError(said ?? '', 'unknown').code).toBe('NO_GRANT');
      expect(pageLines).toBe(0);
      expect(ledgers).toBe(0);
      expect(rows).toBe(1);
      await expect(alertOf(panel)).toHaveText('');
    } finally {
      await ext.context.close();
    }
  });

  test('unsupported pages: chrome:// gets the restricted text with no retry; about:blank in the e2e build', async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [URL_START]: { body: START } });
      const { tab, tabId } = await startTab(ext);

      await tab.goto('chrome://version/');
      const chromePanel = await openPanel(ext, tabId);
      await expect(alertOf(chromePanel)).toHaveText(RESTRICTED_TEXT, { timeout: 20_000 });
      const chromeSaid = await rejection(chromePanel, 'all', tabId);
      const chromeRetry = await retryOf(chromePanel).count();
      const chromeHaunt = await hauntOf(chromePanel).getAttribute('aria-disabled');
      await chromePanel.close();

      // The e2e build cannot see about:blank's address, and the browser refuses it with the same
      // words as a page it has no access to (spike S5), so the panel says what it says there.
      await tab.goto('about:blank');
      const blankPanel = await openPanel(ext, tabId);
      await expect(alertOf(blankPanel)).toHaveText(NO_GRANT_TEXT, { timeout: 20_000 });
      const blankSaid = await rejection(blankPanel, 'all', tabId);
      const blankRetry = await retryOf(blankPanel).count();
      record('failures unsupported', {
        chromeSaid,
        chromeRetry,
        chromeHaunt,
        blankSaid,
        blankRetry,
      });

      expect(classifyInjectionError(chromeSaid ?? '', 'unknown').code).toBe('RESTRICTED');
      expect(chromeRetry).toBe(0);
      // Haunt stays ready: nothing is running.
      expect(chromeHaunt).not.toBe('true');
      expect(classifyInjectionError(blankSaid ?? '', 'unknown').code).toBe('NO_GRANT');
      expect(blankRetry).toBe(1);
    } finally {
      await ext.context.close();
    }
  });

  test('the tab closed: the page-changed text, then on Haunt the closed-tab text with no retry', async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [URL_START]: { body: START } });
      const { tab, tabId } = await startTab(ext);
      const panel = await openPanel(ext, tabId);
      await finished(panel);

      await tab.close();
      // The port closed, as on a reload (07-R1.5).
      await expect(
        panel.locator('.panel-seance > p', { hasText: PAGE_CHANGED_TEXT }),
      ).toBeVisible();
      await hauntOf(panel).click();
      await expect(alertOf(panel)).toHaveText(TAB_GONE_TEXT, { timeout: 20_000 });
      const retry = await retryOf(panel).count();
      // The browser's words for a closed tab, which the pattern table maps to TAB_GONE too (a tab
      // that closes between the panel's read and its injection).
      const said = {
        get: await rejection(panel, 'get', tabId),
        all: await rejection(panel, 'all', tabId),
        top: await rejection(panel, 'top', tabId),
      };
      record('failures tab closed', { said, retry });

      expect(retry).toBe(0);
      await expect(panel.locator('#ledger')).toHaveCount(0);
      for (const message of Object.values(said)) {
        expect(classifyInjectionError(message ?? '', 'auditable').code).toBe('TAB_GONE');
      }
    } finally {
      await ext.context.close();
    }
  });

  test('an error page: the fallback shows the browser’s words between the lead and the next step, with a retry', async () => {
    const ext = await launchE2E();
    try {
      const url = `${HOST_A}/down.html`;
      await servePages(ext.context, { [URL_START]: { body: START } });
      // Registered last, so it runs first: the tab shows the browser's own error page.
      await ext.context.route(url, (route) => route.abort('connectionrefused'));
      const { tab, tabId } = await startTab(ext);
      const navigation = await tab.goto(url).then(
        () => 'loaded',
        (e: unknown) => (e instanceof Error ? e.message.split('\n')[0] : String(e)),
      );
      const panel = await openPanel(ext, tabId);
      await expect(alertOf(panel)).toContainText(UNKNOWN_LEAD, { timeout: 20_000 });
      const text = await alertOf(panel).innerText();
      const said = await rejection(panel, 'all', tabId);
      record('failures error page', { navigation, said, text });

      expect(said).not.toBeNull();
      expect(classifyInjectionError(said ?? '', 'auditable').code).toBe('UNKNOWN');
      expect(text).toBe(classifyInjectionError(said ?? '', 'auditable').text);
      expect(text.startsWith(`${UNKNOWN_LEAD} `)).toBe(true);
      expect(text.endsWith(` ${UNKNOWN_NEXT_STEP}`)).toBe(true);
      await expect(retryOf(panel)).toBeFocused();
    } finally {
      await ext.context.close();
    }
  });

  test('the timeout, a late result ignored, and BUSY after "Try the audit again"', async () => {
    // EXT_AUDIT_TIMEOUT_MS is 30 s in every build, so this test waits for it and a bit more.
    test.setTimeout(150_000);
    const ext = await launchE2E();
    try {
      const url = `${HOST_A}/cursed-bakery.html`;
      await servePages(ext.context, { [url]: { body: BAKERY } });
      const tab = await openTab(ext.context, url);
      const panel = await openPanel(ext, await tabIdOf(ext.worker, url));
      await finished(panel);

      // The tab's main thread is busy for 45 s, so content.js (on that thread, U37) cannot take
      // the panel's `haunt` before the panel's 30 s timer ends. Nothing touches the tab meanwhile.
      // (In the sandbox, `evaluate` returned about 3 s after the loop had started, by the page's
      // own clock, so the loop ended about 42 s after the click: margin for the retry below.)
      const blockMs = 45_000;
      await blockTab(tab, blockMs);
      const started = Date.now();
      await hauntOf(panel).click();
      await expect(alertOf(panel)).toHaveText(TIMEOUT_FAILURE.text, { timeout: blockMs });
      const timedOutAfterMs = Date.now() - started;
      await expect(retryOf(panel)).toBeFocused();
      await expect(panel.locator('#ledger')).toHaveCount(0);

      // "Try the audit again" while the tab is still blocked: once free, the page takes the first
      // `haunt` (its axe-core starts) and answers the second one BUSY.
      await retryOf(panel).click();
      const retriedAfterMs = Date.now() - started;
      await expect(alertOf(panel)).toHaveText(BUSY_FAILURE.text, { timeout: blockMs });
      const busyAfterMs = Date.now() - started;
      await expect(retryOf(panel)).toBeVisible();

      // The first audit ends in the page and sends its result, which the panel ignores (07-R2.8).
      await panel.waitForTimeout(5_000);
      const ledgersAfterLateResult = await panel.locator('#ledger').count();
      const alertAfterLateResult = await alertOf(panel).innerText();

      // The page is free now: the retry audits.
      await retryOf(panel).click();
      await finished(panel);
      const rows = await ghostRows(panel).count();
      record('failures timeout busy', {
        blockMs,
        timedOutAfterMs,
        retriedAfterMs,
        busyAfterMs,
        ledgersAfterLateResult,
        alertAfterLateResult,
        rows,
      });

      expect(timedOutAfterMs).toBeGreaterThanOrEqual(30_000);
      expect(ledgersAfterLateResult).toBe(0);
      expect(alertAfterLateResult).toBe(BUSY_FAILURE.text);
      expect(rows).toBeGreaterThan(0);
    } finally {
      await ext.context.close();
    }
  });
});
