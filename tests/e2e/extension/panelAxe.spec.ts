// Spec 07 task 7.1: axe-core with AXE_TAGS finds no violation of impact serious or critical in
// the side panel in its idle, auditing, results and error states (07-R8.3), and with the
// feedback of "Copy fix prompt" (07-R16.3) and "Since the last Haunt" (07-R17). The panel is 320 CSS px wide, the width it is built
// for (design.md, "Side panel"). Every finding, of any impact, is printed on a "[panel axe ...]"
// line.
// Validates: Requirements 8.3, 16.3, 17.2
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { NO_GRANT_TEXT } from '../../../src/extension/injectionErrors';
import { SINCE_HEADING } from '../../../src/extension/panel/components/SinceLastHauntSection';
import {
  AUDITING_TEXT,
  COPY_FAILED_TEXT,
  COPY_ROW_LABEL,
  COPY_SEVERE_LABEL,
  INVALID_TAB_TEXT,
  PAGE_CHANGED_TEXT,
  RETRY_LABEL,
} from '../../../src/extension/panel/state/panelText';
import { HOST_A, cspViolations, loaded, servePages } from './browser';
import {
  blockTab,
  finished,
  hauntButton,
  launchE2e,
  openPanel,
  openTab,
  panelAxe,
  record,
  seriousOrCritical,
  tabIdOf,
  type AxeFinding,
} from './panelHelpers';

const BAKERY = readFileSync(resolve('src/demo/cursed-bakery.html'), 'utf8');
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><title>Drawing</title><rect width="120" height="80" fill="#333"/></svg>`;
const PANEL_SIZE = { width: 320, height: 800 };
/** Long enough for axe-core to finish in the panel while the tab cannot answer. */
const BLOCK_MS = 8_000;

const verdict = (states: Record<string, AxeFinding[]>): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(states).map(([state, found]) => [state, seriousOrCritical(found)]),
  );

test.describe('spec 07 task 7.1: axe-core in the side panel', () => {
  test('results, auditing and idle: nothing serious or critical', async () => {
    const ext = await launchE2e();
    try {
      const url = `${HOST_A}/cursed-bakery.html`;
      await servePages(ext.context, { [url]: { body: BAKERY } });
      const tab = await openTab(ext.context, url);
      const panel = await openPanel(ext, await tabIdOf(ext.worker, url), { viewport: PANEL_SIZE });
      const states: Record<string, AxeFinding[]> = {};

      // Results: the Ledger of the Cursed Bakery, after its reveal.
      await finished(panel);
      states['results'] = await panelAxe(panel);

      // Copied, then refused (07-R16.3): a row's "Copy fix prompt", once as the browser does it,
      // once with writeText made to refuse, which shows the alert and the prompt in a text box.
      const copyButtons = panel.getByRole('button', { name: COPY_ROW_LABEL });
      await copyButtons.first().click();
      await expect(panel.locator('.panel-copy__done')).toBeVisible();
      states['copied'] = await panelAxe(panel);
      await panel.evaluate(() => {
        Object.defineProperty(navigator.clipboard, 'writeText', {
          configurable: true,
          value: () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
        });
      });
      await panel.getByRole('button', { name: COPY_SEVERE_LABEL }).click();
      await expect(panel.getByRole('alert').filter({ hasText: COPY_FAILED_TEXT })).toBeVisible();
      states['copyRefused'] = await panelAxe(panel);

      // Auditing: Haunt posts on the open port, and the tab is too busy to answer, so the panel
      // stays in its auditing state (busy Haunt button, "Auditing...") while axe-core runs.
      await blockTab(tab, BLOCK_MS);
      await hauntButton(panel).click();
      await expect(hauntButton(panel)).toHaveAttribute('aria-disabled', 'true');
      await expect(panel.locator('.panel-seance__form .caption')).toHaveText(AUDITING_TEXT);
      states['auditing'] = await panelAxe(panel);
      const stillAuditing = await hauntButton(panel).getAttribute('aria-disabled');
      await finished(panel);

      // That second Haunt of the same page shows "Since the last Haunt" above the Ledger (07-R17).
      await expect(panel.getByRole('region', { name: SINCE_HEADING })).toBeVisible();
      states['sinceLastHaunt'] = await panelAxe(panel);

      // Idle: the tab reloads, the port closes, the results go, and the panel waits for a Haunt.
      await tab.reload();
      await loaded(tab);
      await expect(
        panel.locator('.panel-seance > p', { hasText: PAGE_CHANGED_TEXT }),
      ).toBeVisible();
      await expect(panel.locator('#ledger')).toHaveCount(0);
      await expect(hauntButton(panel)).not.toHaveAttribute('aria-disabled', 'true');
      states['idle'] = await panelAxe(panel);

      record('axe states', { states, stillAuditing, csp: await cspViolations(panel) });
      expect(stillAuditing).toBe('true');
      expect(verdict(states)).toEqual({
        results: [],
        copied: [],
        copyRefused: [],
        auditing: [],
        sinceLastHaunt: [],
        idle: [],
      });
    } finally {
      await ext.context.close();
    }
  });

  test('error states (not HTML, injection refused, no tab): nothing serious or critical', async () => {
    const ext = await launchE2e();
    try {
      const states: Record<string, AxeFinding[]> = {};
      const alerts: Record<string, string> = {};

      // Not HTML: an SVG document, for which content.js answers NOT_HTML (07-R7.4).
      const url = `${HOST_A}/drawing.svg`;
      await servePages(ext.context, { [url]: { body: SVG, contentType: 'image/svg+xml' } });
      const tab = await openTab(ext.context, url);
      const tabId = await tabIdOf(ext.worker, url);
      const notHtml = await openPanel(ext, tabId, { viewport: PANEL_SIZE });
      await expect(notHtml.getByRole('alert')).toContainText('Ghost Hunt audits HTML pages only.', {
        timeout: 20_000,
      });
      alerts['notHtml'] = await notHtml.getByRole('alert').innerText();
      states['notHtml'] = await panelAxe(notHtml);
      await notHtml.close();

      // Injection refused, with "Try the audit again": the same tab on about:blank, which the e2e
      // build may not script (spike S5). The tab keeps its id across the navigation. Since task
      // 5.3 the browser's words are classified: no access, with the reason and the toolbar step.
      await tab.goto('about:blank');
      const refused = await openPanel(ext, tabId, { viewport: PANEL_SIZE });
      await expect(refused.getByRole('button', { name: RETRY_LABEL })).toBeVisible({
        timeout: 20_000,
      });
      await expect(refused.getByRole('alert')).toHaveText(NO_GRANT_TEXT);
      alerts['refused'] = await refused.getByRole('alert').innerText();
      states['refused'] = await panelAxe(refused);
      await refused.close();

      // Opened without ?tab=: nothing runs (design.md, "Error Handling").
      const noTab = await openPanel(ext, null, { viewport: PANEL_SIZE });
      await expect(noTab.getByRole('alert')).toHaveText(INVALID_TAB_TEXT);
      alerts['noTab'] = await noTab.getByRole('alert').innerText();
      states['noTab'] = await panelAxe(noTab);

      // Positive control: the same run finds an image without alt text added to the panel's DOM
      // by the test, so a clean result above is axe-core's answer, not a check that cannot fail.
      await noTab.evaluate(() => {
        const img = document.createElement('img');
        img.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
        img.width = 20;
        img.height = 20;
        document.getElementById('main')?.append(img);
      });
      const control = seriousOrCritical(await panelAxe(noTab));

      record('axe errors', { states, alerts, control });
      expect(verdict(states)).toEqual({ notHtml: [], refused: [], noTab: [] });
      expect(control).toEqual([expect.stringMatching(/^image-alt \(critical\)/)]);
    } finally {
      await ext.context.close();
    }
  });
});
