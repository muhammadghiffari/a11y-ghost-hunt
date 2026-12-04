// Helpers for the e2e specs that drive the real side panel (spec 07 tasks 3.5, 6.1 and 6.5): the
// e2e build, a test tab on 127.0.0.1, the panel opened as a page for that tab (design.md, "Testing
// the click"), the panel's Ledger and downloads, and the markers read from the tab's pixels,
// because the Overlay's shadow root is closed. Not a spec file: Playwright runs only *.spec.ts.
import { readFileSync } from 'node:fs';
import { expect, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { parseReport } from '../../../src/core/report';
import type { Impact, Report } from '../../../src/core/types';
import {
  OVERLAY_RING_COLORS,
  OVERLAY_TAG,
  PANEL_PAGE,
  PANEL_TAB_PARAM,
} from '../../../src/extension/constants';
import { OVERLAY_IMPACT_COLORS } from '../../../src/extension/content/overlayColors';
import { MARKER_STYLE } from '../../../src/ui/state/markers';
import {
  E2E_BUILD_DIR,
  launchWithExtension,
  loaded,
  near,
  openExtensionPage,
  readPixels,
  type Rgba,
} from './browser';

/** The page behind the markers in the fixtures: a mid gray, so both rings differ from it. */
export const GRAY = '#777777';

export interface Extension {
  context: BrowserContext;
  worker: Worker;
  extensionId: string;
}

/** Launches the e2e build in a persistent context, as every extension test does (spike S1). */
export async function launchE2E(): Promise<Extension> {
  const { context, worker, extensionId } = await launchWithExtension(E2E_BUILD_DIR, {
    channel: 'chromium',
  });
  if (worker === null || extensionId === null) {
    await context.close();
    throw new Error('the e2e build did not load');
  }
  return { context, worker, extensionId };
}

/** Opens `url` in the context's first tab and waits for it to load. */
export async function openTab(context: BrowserContext, url: string): Promise<Page> {
  const tab = context.pages()[0] ?? (await context.newPage());
  await tab.goto(url);
  await loaded(tab);
  return tab;
}

/** The id of the tab that shows `url` (a fragment included), from the service worker (U39). */
export async function tabIdOf(worker: Worker, url: string): Promise<number> {
  const tabs = await worker.evaluate(
    (pattern) => chrome.tabs.query({ url: pattern }),
    'http://127.0.0.1/*',
  );
  const tab = tabs.find((t) => t.url === url);
  if (tab?.id === undefined) throw new Error(`no tab for ${url} in ${JSON.stringify(tabs)}`);
  return tab.id;
}

/** The side panel for tab `tabId`, opened as a page; it starts its audit at once (07-R1.2). */
export function openPanel(ext: Extension, tabId: number): Promise<Page> {
  return openExtensionPage(
    ext.context,
    ext.extensionId,
    `${PANEL_PAGE}?${PANEL_TAB_PARAM}=${String(tabId)}`,
  );
}

/** Waits for the Ledger of a finished audit and the status region's "Audit finished" line. */
export async function finished(panel: Page): Promise<void> {
  await expect(panel.getByRole('heading', { level: 2, name: 'Ledger' })).toBeVisible({
    timeout: 20_000,
  });
  await expect(panel.locator('#status-region')).toContainText('Audit finished:');
}

/** The panel's line that says how many markers the page drew (07-R3.11). */
export const marksLine = (panel: Page) =>
  panel.getByRole('region', { name: 'Séance Table' }).getByText(/marked on the page\.$/);

export const statusRegion = (panel: Page) => panel.locator('#status-region');

/** Records every text the panel's status region shows from now on; returns a reader. */
export async function statusLog(panel: Page): Promise<() => Promise<string[]>> {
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

/** Presses Haunt in the panel and waits until that audit has finished. */
export async function hauntAgain(panel: Page): Promise<string[]> {
  const read = await statusLog(panel);
  await panel.getByRole('button', { name: 'Haunt' }).click();
  await expect
    .poll(read, { timeout: 20_000 })
    .toContainEqual(expect.stringMatching(/^Audit finished:/));
  await finished(panel);
  return read();
}

export const ghostRows = (panel: Page) =>
  panel.getByRole('list', { name: 'Ghosts' }).getByRole('listitem');

/** The Ledger row of the ghost on `target` (its Element line reads exactly that selector). */
export const rowFor = (panel: Page, target: string) =>
  ghostRows(panel).filter({
    has: panel.locator('code', { hasText: new RegExp(`^${target.replace(/[#.]/g, '\\$&')}$`) }),
  });

export interface Downloaded {
  name: string;
  text: string;
}

/** Downloads a report from the Ledger's buttons and reads the file. */
export async function download(panel: Page, kind: 'JSON' | 'Markdown'): Promise<Downloaded> {
  const [file] = await Promise.all([
    panel.waitForEvent('download'),
    panel.getByRole('button', { name: `Download ${kind}` }).click(),
  ]);
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') };
}

/** The JSON report read back with spec 01's parseReport; it throws when it does not parse. */
export function parsed(text: string): Report {
  const result = parseReport(text);
  if (!result.ok) throw new Error(`the report does not parse: ${JSON.stringify(result.error)}`);
  return result.value;
}

/** Downloads the JSON report and parses it. */
export async function reportOf(panel: Page): Promise<Report> {
  return parsed((await download(panel, 'JSON')).text);
}

export interface Center {
  x: number;
  y: number;
}

/** Viewport centers of the elements, rounded as layoutMarkers rounds page coordinates. */
export async function centers(tab: Page, selector: string): Promise<Center[]> {
  return tab.evaluate((sel) => {
    return [...document.querySelectorAll(sel)].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        x: Math.round(r.left + scrollX + r.width / 2) - scrollX,
        y: Math.round(r.top + scrollY + r.height / 2) - scrollY,
      };
    });
  }, selector);
}

type Point = readonly [number, number];

/**
 * Sample points across a marker's left side on its center row, in viewport pixels: the light
 * ring, the dark ring, the impact border and the dark fill (overlay.ts, markerBox), as
 * overlay.spec.ts samples them. They hold for the solid borders (critical 3 px, serious 2 px)
 * the fixtures here use; a dashed or dotted border can have a gap on that row.
 */
function markerPoints(c: Center, impact: Impact): Point[] {
  const left = c.x - (MARKER_STYLE[impact].size + 8) / 2;
  return [
    [left + 1, c.y],
    [left + 3, c.y],
    [left + 5, c.y],
    [left + 8, c.y],
  ];
}

function looksLikeMarker(pixels: readonly Rgba[], impact: Impact): boolean {
  const [light, dark, border, fill] = pixels as [Rgba, Rgba, Rgba, Rgba];
  return (
    near(light, OVERLAY_RING_COLORS[0]) &&
    near(dark, OVERLAY_RING_COLORS[1]) &&
    near(border, OVERLAY_IMPACT_COLORS[impact]) &&
    near(fill, OVERLAY_RING_COLORS[1])
  );
}

export interface MarkerCheck {
  marked: boolean;
  /** True when every sampled pixel is the fixture's gray: nothing is drawn there. */
  bare: boolean;
  pixels: Rgba[];
}

/** Brings the tab to the front, screenshots it and checks one marker spot per element. */
export async function markersAt(
  context: BrowserContext,
  tab: Page,
  spots: ReadonlyArray<{ center: Center; impact: Impact }>,
): Promise<MarkerCheck[]> {
  await tab.bringToFront();
  const points = spots.flatMap((s) => markerPoints(s.center, s.impact));
  const pixels = await readPixels(context, await tab.screenshot(), points);
  return spots.map((s, i) => {
    const at = pixels.slice(4 * i, 4 * i + 4);
    return {
      marked: looksLikeMarker(at, s.impact),
      bare: at.every((p) => near(p, GRAY)),
      pixels: at,
    };
  });
}

/** How many Overlay hosts the page has, and how many of them a test planted. */
export function hosts(tab: Page): Promise<{ total: number; planted: number }> {
  return tab.evaluate((tag) => {
    const all = [...document.querySelectorAll(tag)];
    return {
      total: all.length,
      planted: all.filter((el) => el.hasAttribute('data-planted')).length,
    };
  }, OVERLAY_TAG);
}

/** A test page: an `<h1>` in `<main>`, and `head` for its styles. */
export function html(title: string, body: string, head = ''): string {
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>${title}</title>${head}</head>
  <body><main><h1>${title}</h1>${body}</main></body>
</html>`;
}

/** Prints what a test measured, on one line that starts with the label. */
export function record(label: string, data: unknown): void {
  console.log(`[${label}] ${JSON.stringify(data)}`);
}
