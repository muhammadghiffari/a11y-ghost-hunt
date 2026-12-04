// Spec 07 task 6.5: the request recorder (07-R2.2, R6.2, U25). Haunting, "Show on page", a
// filter change, "Clear ghosts from the page" and both downloads, through the real side panel and
// content.js, make no request from the extension. Two recorders run side by side: the context's
// request events (pages and, in Playwright 1.65.1, service workers) and a route on every http(s)
// and ws(s) URL. The fixture links a cross-origin stylesheet, which axe-core 4.14.1 would fetch
// again with XMLHttpRequest if preload were on. Positive controls at the end make one request
// from each extension context, and from axe-core with preload on, so a blind recorder fails the
// test instead of passing it. The line "[requests]" prints everything that was observed.
// Not observable here: the real side panel container (the panel runs as a tab, design.md
// "Testing the click"), requests the browser makes for itself outside any page or worker, and
// DNS prefetch or preconnect, which give no request event.
// Validates: Requirements 2.2, 6.2 (spec 07)
import { expect, test, type Page, type Request } from '@playwright/test';
import { AXE_CONTEXT, AXE_RUN_OPTIONS } from '../../../src/extension/content/audit';
import { CLEARED_TEXT, markedText } from '../../../src/extension/panel/state/panelText';
import { CROSS, HOST_A } from './browser';
import {
  download,
  finished,
  html,
  launchE2E,
  marksLine,
  openPanel,
  openTab,
  record,
  rowFor,
  statusRegion,
  tabIdOf,
} from './panelSession';

const PAGE_URL = `${HOST_A}/requests.html`;
const STYLE_URL = `${CROSS}/requests.css`;
const PROBE = `${HOST_A}/probe`;
const PAGE = html(
  'Request recorder',
  `<p>An image without a text alternative and a list with a stray child.</p>
   <img id="crit" width="40" height="40">
   <ul id="list"><div>Not a list item</div></ul>`,
  // Cross-origin, so its rules are out of the CSSOM's reach and axe-core's preload would fetch it.
  `<link rel="stylesheet" href="${STYLE_URL}">`,
);
const STYLE = `body { margin: 0; background: #777; }
h1, p { color: #000; margin: 16px; }
#crit { position: absolute; left: 100px; top: 180px; display: block; }
#list { position: absolute; left: 400px; top: 300px; width: 120px; height: 40px; margin: 0; padding: 0; list-style: none; }`;

type Phase = 'load' | 'haunt' | 'show' | 'filter' | 'clear' | 'download' | 'controls';
const MEASURED: readonly Phase[] = ['haunt', 'show', 'filter', 'clear', 'download'];

interface Seen {
  phase: Phase;
  url: string;
  from: string;
  type: string;
}

/** The browser may ask for a favicon at any time; that request is the browser's, not ours. */
const isFavicon = (url: string): boolean => {
  try {
    return new URL(url).pathname === '/favicon.ico';
  } catch {
    return false;
  }
};
const isNetwork = (url: string): boolean => /^(https?|wss?):/i.test(url);

test.describe('spec 07 task 6.5: the request recorder', () => {
  test('haunting, Show on page, a filter change, Clear and both downloads make no request from the extension', async () => {
    const ext = await launchE2E();
    try {
      let phase: Phase = 'load';
      const pages = new Map<Page, string>();
      const fromOf = (request: Request): string => {
        if (request.serviceWorker() !== null) return 'service worker';
        try {
          return pages.get(request.frame().page()) ?? 'another page';
        } catch {
          return 'no frame';
        }
      };
      const events: Seen[] = [];
      ext.context.on('request', (request) => {
        events.push({
          phase,
          url: request.url(),
          from: fromOf(request),
          type: request.resourceType(),
        });
      });
      const routed: Seen[] = [];
      await ext.context.route(/^(https?|wss?):\/\//i, async (route) => {
        const request = route.request();
        routed.push({
          phase,
          url: request.url(),
          from: fromOf(request),
          type: request.resourceType(),
        });
        const url = request.url();
        if (url === PAGE_URL) {
          await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE });
        } else if (url === STYLE_URL) {
          // Not cached, so a second fetch of it would reach the network and this route.
          await route.fulfill({
            status: 200,
            contentType: 'text/css',
            headers: { 'Cache-Control': 'no-store' },
            body: STYLE,
          });
        } else if (url.startsWith(PROBE)) {
          await route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
        } else {
          await route.abort();
        }
      });
      const sockets: Seen[] = [];

      // The first page is the tab; the one page opened after it is the panel.
      const first = ext.context.pages()[0] ?? (await ext.context.newPage());
      pages.set(first, 'tab');
      ext.context.on('page', (opened) => {
        if (!pages.has(opened)) pages.set(opened, 'panel');
      });
      const tab = await openTab(ext.context, PAGE_URL);
      tab.on('websocket', (ws) =>
        sockets.push({ phase, url: ws.url(), from: 'tab', type: 'websocket' }),
      );
      const tabId = await tabIdOf(ext.worker, PAGE_URL);

      phase = 'haunt';
      const panel = await openPanel(ext, tabId);
      panel.on('websocket', (ws) =>
        sockets.push({ phase, url: ws.url(), from: 'panel', type: 'websocket' }),
      );
      await finished(panel);
      await expect(marksLine(panel)).toHaveText(markedText(2));

      phase = 'show';
      await rowFor(panel, '#crit').getByRole('button', { name: 'Show on page' }).click();
      await expect(statusRegion(panel)).toHaveText(/^Shown on the page: /);

      phase = 'filter';
      await panel
        .getByRole('group', { name: 'Impact' })
        .getByRole('button', { name: /^Critical/ })
        .click();
      await expect(marksLine(panel)).toHaveText(markedText(1));

      phase = 'clear';
      await panel.getByRole('button', { name: 'Clear ghosts from the page' }).click();
      await expect(statusRegion(panel)).toHaveText(CLEARED_TEXT);
      await expect(marksLine(panel)).toHaveText(markedText(0));

      phase = 'download';
      const files = [
        (await download(panel, 'JSON')).name,
        (await download(panel, 'Markdown')).name,
      ];

      // Positive controls: one request from each extension context, and axe-core with preload.
      phase = 'controls';
      const fromWorker = await ext.worker.evaluate(
        (url) =>
          fetch(url).then(
            (r) => r.status,
            (e: unknown) => String(e),
          ),
        `${PROBE}?from=worker`,
      );
      const fromPanel = await panel.evaluate(
        (url) =>
          fetch(url).then(
            (r) => r.status,
            (e: unknown) => String(e),
          ),
        `${PROBE}?from=panel`,
      );
      const fromContent = await ext.worker.evaluate(
        async ({ id, url }) => {
          const [first] = await chrome.scripting.executeScript({
            target: { tabId: id, frameIds: [0] },
            func: (u: string) =>
              fetch(u).then(
                (r) => r.status,
                (e: unknown) => String(e),
              ),
            args: [url],
          });
          return first?.result;
        },
        { id: tabId, url: `${PROBE}?from=content` },
      );
      const withPreload = await ext.worker.evaluate(
        async ({ id, context, options }) => {
          const [first] = await chrome.scripting.executeScript({
            target: { tabId: id, frameIds: [0] },
            func: async (c: unknown, o: unknown) => {
              const axe = (
                globalThis as unknown as {
                  axe: { run(c: unknown, o: unknown): Promise<{ violations: unknown[] }> };
                }
              ).axe;
              const results = await axe.run(c, o);
              return results.violations.length;
            },
            args: [context, options],
          });
          return first?.result;
        },
        { id: tabId, context: AXE_CONTEXT, options: { ...AXE_RUN_OPTIONS, preload: true } },
      );

      const network = (list: readonly Seen[]) =>
        list.filter((s) => isNetwork(s.url) && !isFavicon(s.url));
      const during = (list: readonly Seen[]) => list.filter((s) => MEASURED.includes(s.phase));
      const local = during(events).filter((s) => !isNetwork(s.url));
      const controlsSeen = (needle: string) => ({
        events: events
          .filter((s) => s.phase === 'controls' && s.url.includes(needle))
          .map((s) => s.from),
        routed: routed
          .filter((s) => s.phase === 'controls' && s.url.includes(needle))
          .map((s) => s.from),
      });
      const observed = {
        load: network(events.filter((s) => s.phase === 'load')),
        measuredNetworkEvents: network(during(events)),
        measuredRouted: network(during(routed)),
        measuredSockets: during(sockets),
        faviconRequests: events.filter((s) => isFavicon(s.url)).map((s) => s.phase),
        localDuringMeasured: {
          count: local.length,
          schemes: [...new Set(local.map((s) => new URL(s.url).protocol))].sort(),
          from: [...new Set(local.map((s) => s.from))].sort(),
        },
        files,
        controls: {
          worker: { result: fromWorker, ...controlsSeen('from=worker') },
          panel: { result: fromPanel, ...controlsSeen('from=panel') },
          content: { result: fromContent, ...controlsSeen('from=content') },
          axePreload: { violations: withPreload, ...controlsSeen(STYLE_URL) },
        },
      };
      record('requests', observed);

      // The page loaded its own stylesheet once, before the panel opened.
      expect(observed.load.map((s) => s.url)).toEqual([PAGE_URL, STYLE_URL]);
      // Nothing over the network while the extension haunted, showed, filtered, cleared and
      // downloaded: no request event, no routed request, no WebSocket.
      expect(observed.measuredNetworkEvents).toEqual([]);
      expect(observed.measuredRouted).toEqual([]);
      expect(observed.measuredSockets).toEqual([]);
      // The recorders see each context when it does make a request.
      expect(observed.controls.worker.events).toEqual(['service worker']);
      expect(observed.controls.worker.routed).toEqual(['service worker']);
      expect(observed.controls.panel.events).toEqual(['panel']);
      expect(observed.controls.panel.routed).toEqual(['panel']);
      expect(observed.controls.content.events).toEqual(['tab']);
      expect(observed.controls.content.routed).toEqual(['tab']);
      // axe-core with preload on fetches the cross-origin stylesheet again; with the extension's
      // preload: false it did not (the measured phases above).
      expect(observed.controls.axePreload.routed.length).toBeGreaterThan(0);
    } finally {
      await ext.context.close();
    }
  });
});
