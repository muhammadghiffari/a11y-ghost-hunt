// Spec 07 task 2.9: the real side panel audits a real tab. Every test loads the e2e build (whose
// host permission for http://127.0.0.1/* stands in for the user's click, design.md "Testing the
// click"), opens the page in a tab, then opens panel.html?tab=<id> as a second page, which audits
// the tab as soon as it opens, as the side panel does after the click (07-R1.2). The panel injects
// axe.min.js and content.js itself and shows the Ledger. Measured values are printed with an
// "[audit ...]" prefix.
// Validates: Requirements 1.2, 1.4, 1.6, 2.1, 2.5, 2.7, 2.9, 4.1, 4.3, 4.4, 5.4, 7.4
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { parseReport } from '../../../src/core/report';
import type { Report } from '../../../src/core/types';
import { PANEL_PAGE, PANEL_TAB_PARAM } from '../../../src/extension/constants';
import {
  FRAMES_NOTICE,
  REPORT_NOTE,
  finishedText,
} from '../../../src/extension/panel/state/panelText';
import {
  CROSS,
  E2E_BUILD_DIR,
  HOST_A,
  cspViolations,
  launchWithExtension,
  loaded,
  openExtensionPage,
  servePages,
} from './browser';

const BAKERY = readFileSync(resolve('src/demo/cursed-bakery.html'), 'utf8');
const IMAGE = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj
trailer<</Root 1 0 R>>
%%EOF
`;
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><title>Drawing</title><rect width="120" height="80" fill="#333"/></svg>`;

function page(title: string, main: string): string {
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>${title}</title></head>
  <body><main><h1>${title}</h1>${main}</main></body>
</html>`;
}

function record(label: string, data: unknown): void {
  console.log(`[audit ${label}] ${JSON.stringify(data)}`);
}

async function launch(): Promise<{ context: BrowserContext; worker: Worker; extensionId: string }> {
  const { context, worker, extensionId } = await launchWithExtension(E2E_BUILD_DIR, {
    channel: 'chromium',
  });
  if (worker === null || extensionId === null) {
    await context.close();
    throw new Error('the e2e build did not load');
  }
  return { context, worker, extensionId };
}

async function openTab(context: BrowserContext, url: string): Promise<Page> {
  const tab = context.pages()[0] ?? (await context.newPage());
  await tab.goto(url);
  await loaded(tab);
  return tab;
}

async function tabIdOf(worker: Worker, url: string): Promise<number> {
  const tabs = await worker.evaluate(
    (pattern) => chrome.tabs.query({ url: pattern }),
    'http://127.0.0.1/*',
  );
  const tab = tabs.find((t) => t.url === url);
  if (tab?.id === undefined) throw new Error(`no tab for ${url} in ${JSON.stringify(tabs)}`);
  return tab.id;
}

/** The side panel for the tab showing `url`, opened as a page; it starts its audit at once. */
async function openPanel(
  context: BrowserContext,
  worker: Worker,
  extensionId: string,
  url: string,
): Promise<Page> {
  const tabId = await tabIdOf(worker, url);
  return openExtensionPage(
    context,
    extensionId,
    `${PANEL_PAGE}?${PANEL_TAB_PARAM}=${String(tabId)}`,
  );
}

const statusText = (panel: Page): Promise<string> =>
  panel
    .locator('#status-region')
    .innerText()
    .then((t) => t.trim());

/** Waits for the Ledger of a finished audit and the status region's "Audit finished" line. */
async function finished(panel: Page): Promise<void> {
  await expect(panel.getByRole('heading', { level: 2, name: 'Ledger' })).toBeVisible({
    timeout: 20_000,
  });
  await expect(panel.locator('#status-region')).toContainText('Audit finished:');
}

const ghostRows = (panel: Page) =>
  panel.getByRole('list', { name: 'Ghosts' }).getByRole('listitem');

/** The rule id of each ghost row (not the Shadows, which are listed apart). */
const ruleIds = (panel: Page): Promise<string[]> =>
  ghostRows(panel).locator('.ghost-row__rule').allInnerTexts();

/** The browser may ask for a favicon at any time; that request is the browser's, not ours. */
const isFavicon = (url: string): boolean => new URL(url).pathname === '/favicon.ico';

/** Records every text the panel's status region shows from now on. */
async function recordStatus(panel: Page): Promise<() => Promise<string[]>> {
  await panel.evaluate(() => {
    const log: string[] = [];
    Object.defineProperty(window, '__statusLog', { value: log, configurable: true });
    const region = document.getElementById('status-region');
    if (region === null) throw new Error('no status region');
    new MutationObserver(() => {
      const text = region.textContent?.trim() ?? '';
      if (text !== '') log.push(text);
    }).observe(region, { childList: true, subtree: true, characterData: true });
  });
  return () =>
    panel.evaluate(() => [
      ...((window as unknown as { __statusLog?: string[] }).__statusLog ?? []),
    ]);
}

/** Downloads the JSON report from the Ledger and reads it back with spec 01's parseReport. */
async function downloadReport(panel: Page): Promise<{ text: string; report: Report }> {
  const [download] = await Promise.all([
    panel.waitForEvent('download'),
    panel.getByRole('button', { name: 'Download JSON' }).click(),
  ]);
  const text = readFileSync(await download.path(), 'utf8');
  const parsed = parseReport(text);
  if (!parsed.ok) throw new Error(`the report does not parse: ${parsed.error}`);
  return { text, report: parsed.value };
}

test.describe('spec 07 task 2.9: the side panel audits the tab', () => {
  test('haunting the Cursed Bakery lists image-alt and color-contrast ghosts, as many as the report counts', async () => {
    const { context, worker, extensionId } = await launch();
    try {
      const url = `${HOST_A}/cursed-bakery.html`;
      await servePages(context, { [url]: { body: BAKERY } });
      const tab = await openTab(context, url);
      const panel = await openPanel(context, worker, extensionId, url);
      await finished(panel);

      const rows = await ghostRows(panel).count();
      const rules = await ruleIds(panel);
      const { report } = await downloadReport(panel);
      const status = await statusText(panel);
      const viewportWidth = await tab.evaluate(() => window.innerWidth);
      record('bakery', {
        rows,
        rules: [...new Set(rules)].sort(),
        counts: report.counts,
        level: report.level,
        label: report.label,
        target: report.target,
        viewportWidth,
        status,
        shadows: report.shadows.map((s) => s.ruleId),
      });

      expect(rules).toEqual(expect.arrayContaining(['image-alt', 'color-contrast']));
      expect(rows).toBe(report.counts.total);
      expect(rows).toBeGreaterThan(0);
      await expect(panel.locator('.ledger__summary > p').first()).toHaveText(
        new RegExp(`^${String(report.counts.total)} ghosts`),
      );
      expect(status).toBe(finishedText(report.counts.total, report.level));
      expect(report.target).toEqual({ name: url, width: viewportWidth });
      await expect(panel.getByText(`Page: ${url}`)).toBeVisible();
      // The owner's line next to the downloads (privacy decision).
      await expect(panel.locator('.ledger__summary')).toContainText(REPORT_NOTE);
      await expect(panel.getByRole('alert')).toHaveText('');
      expect(await cspViolations(panel)).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('a page that serves its content only with a session cookie set by the test is audited, with no request from the extension', async () => {
    const { context, worker, extensionId } = await launch();
    try {
      const url = `${HOST_A}/account.html`;
      const secret = 'ghost-session-7f3a91';
      await context.addCookies([{ name: 'session', value: secret, url: HOST_A }]);
      const requests: Array<{ url: string; cookie: boolean }> = [];
      await context.route(/^http:\/\/127\.0\.0\.1:41731\//, async (route) => {
        const request = route.request();
        const cookie = (await request.headerValue('cookie')) ?? '';
        const signedIn = cookie.includes(`session=${secret}`);
        if (!isFavicon(request.url())) requests.push({ url: request.url(), cookie: signedIn });
        if (request.url() !== url) {
          await route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'text/html; charset=utf-8',
          body: signedIn
            ? page(
                'Your account',
                `<img id="avatar" src="${IMAGE}" width="48" height="48"><p>Signed in.</p>`,
              )
            : page('Sign in', '<p>Please sign in.</p>'),
        });
      });
      await openTab(context, url);
      const beforeAudit = requests.length;
      const panel = await openPanel(context, worker, extensionId, url);
      await finished(panel);
      const rules = await ruleIds(panel);
      const { text, report } = await downloadReport(panel);
      record('cookie page', {
        requestsBeforeAudit: requests.slice(0, beforeAudit),
        requestsDuringAudit: requests.slice(beforeAudit),
        rules,
        targets: report.ghosts.map((g) => g.target),
        reportHasCookieValue: text.includes(secret),
      });

      expect(requests.slice(0, beforeAudit)).toEqual([{ url, cookie: true }]);
      expect(report.ghosts.map((g) => [g.ruleId, g.target])).toContainEqual([
        'image-alt',
        ['#avatar'],
      ]);
      // The test host saw no request after the tab loaded: the page was audited as the tab shows
      // it, never requested again (07-R1.6).
      expect(requests.slice(beforeAudit)).toEqual([]);
      expect(text).not.toContain(secret);
    } finally {
      await context.close();
    }
  });

  test('the Haunt button audits the same page again', async () => {
    const { context, worker, extensionId } = await launch();
    try {
      const url = `${HOST_A}/again.html`;
      let served = 0;
      await context.route(/^http:\/\/127\.0\.0\.1:41731\//, async (route) => {
        if (!isFavicon(route.request().url())) served += 1;
        await route.fulfill({
          status: 200,
          contentType: 'text/html; charset=utf-8',
          body: page('Haunt again', `<img id="first" src="${IMAGE}" width="40" height="40">`),
        });
      });
      const tab = await openTab(context, url);
      await tab.evaluate(() => {
        (window as unknown as { __sameDocument: boolean }).__sameDocument = true;
      });
      const panel = await openPanel(context, worker, extensionId, url);
      await finished(panel);
      const firstAlt = (await ruleIds(panel)).filter((id) => id === 'image-alt').length;
      const firstStatus = await statusText(panel);

      // The page changes without a reload; only a second audit can see the new image.
      await tab.evaluate((src) => {
        const img = document.createElement('img');
        img.id = 'second';
        img.src = src;
        img.width = 40;
        img.height = 40;
        document.querySelector('main')?.append(img);
      }, IMAGE);
      const statusLog = await recordStatus(panel);
      const haunt = panel.getByRole('button', { name: 'Haunt' });
      await haunt.click();
      await expect
        .poll(statusLog, { timeout: 20_000 })
        .toContainEqual(expect.stringMatching(/^Audit finished:/));
      await finished(panel);
      const announcements = await statusLog();
      const secondAlt = (await ruleIds(panel)).filter((id) => id === 'image-alt').length;
      const { report } = await downloadReport(panel);
      const sameDocument = await tab.evaluate(
        () => (window as unknown as { __sameDocument?: boolean }).__sameDocument === true,
      );
      record('haunt again', {
        firstAlt,
        firstStatus,
        secondAlt,
        announcements,
        targets: report.ghosts.filter((g) => g.ruleId === 'image-alt').map((g) => g.target),
        served,
        sameDocument,
        hauntDisabledAfter: await haunt.getAttribute('aria-disabled'),
      });

      expect(firstAlt).toBe(1);
      expect(secondAlt).toBe(2);
      // 07-R2.7: "Auditing..." once, then the result.
      expect(announcements).toEqual([
        'Auditing...',
        finishedText(report.counts.total, report.level),
      ]);
      expect(report.ghosts.filter((g) => g.ruleId === 'image-alt').map((g) => g.target)).toEqual(
        expect.arrayContaining([['#first'], ['#second']]),
      );
      expect(sameDocument).toBe(true);
      expect(served).toBe(1);
      expect(await haunt.getAttribute('aria-disabled')).toBeNull();
    } finally {
      await context.close();
    }
  });

  for (const kind of ['PDF', 'SVG'] as const) {
    test(`a ${kind} document gets "Ghost Hunt audits HTML pages only."`, async () => {
      const { context, worker, extensionId } = await launch();
      try {
        const url = kind === 'PDF' ? `${HOST_A}/file.pdf` : `${HOST_A}/drawing.svg`;
        await servePages(context, {
          [url]:
            kind === 'PDF'
              ? { body: PDF, contentType: 'application/pdf' }
              : { body: SVG, contentType: 'image/svg+xml' },
        });
        const tab = await openTab(context, url);
        const contentType = await tab.evaluate(() => document.contentType);
        const panel = await openPanel(context, worker, extensionId, url);
        const alert = panel.getByRole('alert');
        await expect(alert).toContainText('Ghost Hunt audits HTML pages only.', {
          timeout: 20_000,
        });
        record(kind, {
          contentType,
          alert: await alert.innerText(),
          ledger: await panel.locator('#ledger').count(),
        });
        await expect(panel.locator('#ledger')).toHaveCount(0);
        await expect(panel.getByRole('button', { name: 'Try the audit again' })).toHaveCount(0);
      } finally {
        await context.close();
      }
    });
  }

  test('a frame axe-core could not test gives the frames notice, from the frame-tested Shadow', async () => {
    const { context, worker, extensionId } = await launch();
    try {
      const url = `${HOST_A}/frames.html`;
      const frameDoc = page('Frame', `<img id="in-frame" src="${IMAGE}" width="20" height="20">`);
      await servePages(context, {
        [url]: {
          body: page(
            'Frames',
            `<iframe id="same" title="Same-origin frame" src="${HOST_A}/frame.html" width="200" height="120"></iframe>
             <iframe id="cross" title="Cross-origin frame" src="${CROSS}/frame.html" width="200" height="120"></iframe>`,
          ),
        },
        [`${HOST_A}/frame.html`]: { body: frameDoc },
        [`${CROSS}/frame.html`]: { body: frameDoc },
      });
      const tab = await openTab(context, url);
      await expect.poll(() => tab.frames().length).toBe(3);
      const panel = await openPanel(context, worker, extensionId, url);
      await finished(panel);
      const { report } = await downloadReport(panel);
      record('frames', {
        ghosts: report.ghosts.map((g) => [g.ruleId, g.target]),
        shadows: report.shadows.map((s) => [s.ruleId, s.target]),
        notices: await panel.locator('.notices__item').allInnerTexts(),
      });

      expect(report.ghosts.map((g) => [g.ruleId, g.target])).toContainEqual([
        'image-alt',
        ['#same', '#in-frame'],
      ]);
      expect(report.shadows.map((s) => [s.ruleId, s.target])).toContainEqual([
        'frame-tested',
        ['#cross'],
      ]);
      await expect(panel.locator('.notices__item')).toHaveText([FRAMES_NOTICE]);
    } finally {
      await context.close();
    }
  });
});
