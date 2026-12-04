// Spec 07 task 3.5, the Overlay part: the real Overlay (src/extension/content/overlay.ts) in
// Chromium, on fixture pages served on 127.0.0.1. The test bundles overlayHarness.ts with esbuild,
// adds it to a copy of the e2e build and injects it with chrome.scripting.executeScript({ files }),
// so it runs in the extension's isolated world as content.js will; the panel is not involved (its
// tests come with the panel wiring). The shadow root is closed, so markers are checked in the
// screenshot's pixels, and the host's presence from the page itself (one element under <html>).
// Each test prints what it measured on a line that starts with "[overlay]".
import { cpSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { build } from 'esbuild';
import { MAX_MARKERS } from '../../../src/core/constants';
import {
  OVERLAY_CHIP_COLORS,
  OVERLAY_RING_COLORS,
  OVERLAY_TAG,
} from '../../../src/extension/constants';
import { OVERLAY_IMPACT_COLORS } from '../../../src/extension/content/overlayColors';
import { MARKER_STYLE, markerNoticeText } from '../../../src/ui/state/markers';
import {
  E2E_BUILD_DIR,
  HOST_A,
  launchWithExtension,
  loaded,
  near,
  openExtensionPage,
  readPixels,
  servePages,
  type FixturePage,
  type Rgba,
} from './browser';
import {
  HARNESS_FILE,
  HARNESS_GLOBAL,
  HARNESS_PORT,
  type HarnessApi,
  type HarnessHaunt,
  type HarnessShow,
} from './overlayHarnessApi';
import type { OverlayCounts } from '../../../src/extension/content/overlay';

const OUT = resolve('node_modules/.cache/ext-overlay');
const HARNESS_ENTRY = resolve('tests/e2e/extension/overlayHarness.ts');

/** The page behind the markers: a mid gray, so both rings differ from it. */
const GRAY = '#777777';
/** image-alt is critical: a 40 px marker, 48 px with its rings. */
const CRITICAL = MARKER_STYLE.critical;
const HALF = (CRITICAL.size + 8) / 2;

function record(what: string, data: unknown): void {
  console.log(`[overlay ${what}] ${JSON.stringify(data)}`);
}

function html(title: string, body: string, head = ''): string {
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>${title}</title>${head}</head>
  <body>${body}</body>
</html>`;
}

const BASIC_URL = `${HOST_A}/overlay-basic.html`;
const BASIC_PAGE = html(
  'Overlay basics',
  `<main>
    <h1>Overlay basics</h1>
    <p>Three images without a text alternative, and one button.</p>
    <button type="button">Page button</button>
    <img id="a" width="40" height="40">
    <img id="b" width="40" height="40">
    <img id="c" width="40" height="40">
  </main>`,
  // The page asks for smooth scrolling itself, so "Show on page" under reduced motion must
  // override it.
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

const GRID_URL = `${HOST_A}/overlay-cap.html`;
const GRID_COUNT = MAX_MARKERS + 10;
const GRID_PAGE = html(
  'More ghosts than markers',
  `<main>
    <h1>More ghosts than markers</h1>
    <div class="grid">${Array.from({ length: GRID_COUNT }, (_, i) => `<img id="g${String(i)}">`).join('')}</div>
  </main>`,
  `<style>
    body { margin: 0; background: ${GRAY}; }
    h1 { color: #000; margin: 0; padding: 8px 40px; font-size: 20px; }
    .grid { display: grid; grid-template-columns: repeat(10, 40px); gap: 20px; padding: 0 40px; }
    img { display: block; width: 40px; height: 40px; }
  </style>`,
);

const SCROLL_URL = `${HOST_A}/overlay-scroll.html`;
const SCROLL_PAGE = html(
  'Inner scroll container',
  `<main>
    <h1>Inner scroll container</h1>
    <div id="box" tabindex="0" aria-label="Scrolling box"><div class="spacer"></div><img id="inner" width="40" height="40"><div class="tall"></div></div>
  </main>`,
  `<style>
    body { margin: 0; background: ${GRAY}; }
    h1 { color: #000; margin: 16px; }
    #box { position: absolute; left: 100px; top: 100px; width: 300px; height: 300px; overflow: auto; }
    .spacer { height: 100px; }
    .tall { height: 800px; }
    #inner { display: block; margin-left: 50px; }
  </style>`,
);

const STRICT_POLICY =
  "default-src 'none'; script-src 'none'; style-src 'none'; img-src 'none'; require-trusted-types-for 'script'";

function strictPage(meta: boolean): string {
  const tag = meta ? `<meta http-equiv="Content-Security-Policy" content="${STRICT_POLICY}">` : '';
  return html(
    'Strict policy',
    `<main>
      <h1>Strict policy</h1>
      <p>Two images without a text alternative:</p>
      <img id="s1" width="120" height="80">
      <img id="s2" width="120" height="80">
    </main>`,
    tag,
  );
}

interface Session {
  context: BrowserContext;
  worker: Worker;
  extensionId: string;
  page: Page;
  tabId: number;
}

async function openSession(url: string, pages: Record<string, FixturePage>): Promise<Session> {
  const { context, worker, extensionId } = await launchWithExtension(OUT, { channel: 'chromium' });
  if (worker === null || extensionId === null) {
    await context.close();
    throw new Error('the extension did not load');
  }
  await servePages(context, pages);
  const page = context.pages()[0] ?? (await context.newPage());
  // In the page's own world, before any page script: every policy violation event.
  await page.addInitScript(() => {
    const list: string[] = [];
    Object.defineProperty(window, '__cspViolations', { value: list });
    document.addEventListener(
      'securitypolicyviolation',
      (e) => {
        list.push(`${e.violatedDirective} ${e.blockedURI}`);
      },
      true,
    );
  });
  await page.goto(url);
  await loaded(page);
  const tabs = await worker.evaluate(
    (pattern) => chrome.tabs.query({ url: pattern }),
    'http://127.0.0.1/*',
  );
  const tabId = tabs.find((t) => t.url === url)?.id;
  if (tabId === undefined) throw new Error(`no tab for ${url}`);
  // The harness goes in as a file, after axe-core, into the top frame (as the panel will inject).
  await worker.evaluate(
    async ({ id, file }) => {
      await chrome.scripting.executeScript({
        target: { tabId: id, frameIds: [0] },
        files: ['axe.min.js', file],
      });
    },
    { id: tabId, file: HARNESS_FILE },
  );
  return { context, worker, extensionId, page, tabId };
}

/** Calls one harness method in the page's isolated world and returns its (awaited) result. */
async function call<K extends keyof HarnessApi>(
  s: Session,
  method: K,
  ...args: Parameters<HarnessApi[K]>
): Promise<Awaited<ReturnType<HarnessApi[K]>>> {
  const result = await s.worker.evaluate(
    async ({ id, global, name, list }) => {
      const [first] = await chrome.scripting.executeScript({
        target: { tabId: id, frameIds: [0] },
        func: (g: string, m: string, a: unknown[]) => {
          const api = (globalThis as unknown as Record<string, Record<string, unknown>>)[g];
          const fn = api?.[m];
          if (typeof fn !== 'function') throw new Error(`no harness method ${m}`);
          return (fn as (...x: unknown[]) => unknown).apply(api, a);
        },
        args: [global, name, list],
      });
      return first?.result;
    },
    { id: s.tabId, global: HARNESS_GLOBAL, name: method, list: args as unknown[] },
  );
  return result as Awaited<ReturnType<HarnessApi[K]>>;
}

const haunt = (s: Session): Promise<HarnessHaunt> => call(s, 'haunt');
const show = (s: Session, id: string, reduced: boolean): Promise<HarnessShow> =>
  call(s, 'show', id, reduced);

/** Page-relative centers of the elements, as layoutMarkers rounds them, and the scroll. */
async function centers(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const list = [...document.querySelectorAll(sel)].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        x: Math.round(r.left + scrollX + r.width / 2),
        y: Math.round(r.top + scrollY + r.height / 2),
      };
    });
    return { list, scrollX, scrollY };
  }, selector);
}

type Point = readonly [number, number];

/**
 * Sample points across a critical marker's left side, on its center row, in viewport pixels:
 * the light ring, the dark ring, the impact border and the dark fill (overlay.ts, markerBox).
 */
function ringPoints(cx: number, cy: number): Point[] {
  const left = cx - HALF;
  return [
    [left + 1, cy],
    [left + 3, cy],
    [left + 5, cy],
    [left + 8, cy],
  ];
}

function isMarker(pixels: readonly Rgba[], lightRingVisible = true): boolean {
  const [light, dark, impact, fill] = pixels as [Rgba, Rgba, Rgba, Rgba];
  return (
    (!lightRingVisible || near(light, OVERLAY_RING_COLORS[0])) &&
    near(dark, OVERLAY_RING_COLORS[1]) &&
    near(impact, OVERLAY_IMPACT_COLORS.critical) &&
    near(fill, OVERLAY_RING_COLORS[1])
  );
}

async function hostCount(page: Page): Promise<number> {
  return page.evaluate((tag) => document.querySelectorAll(tag).length, OVERLAY_TAG);
}

async function cspViolationsInPage(page: Page): Promise<string[] | null> {
  return page.evaluate(
    () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? null,
  );
}

test.describe('spec 07 Overlay on live pages', () => {
  test.beforeAll(async () => {
    const bundled = await build({
      entryPoints: [HARNESS_ENTRY],
      bundle: true,
      format: 'iife',
      platform: 'browser',
      target: 'chrome116',
      charset: 'utf8',
      write: false,
      logLevel: 'warning',
    });
    const text = bundled.outputFiles[0]?.text;
    if (text === undefined) throw new Error('esbuild wrote no harness bundle');
    rmSync(OUT, { recursive: true, force: true });
    cpSync(E2E_BUILD_DIR, OUT, { recursive: true });
    writeFileSync(join(OUT, HARNESS_FILE), text);
  });

  test('draws a ringed marker on each element, at its center in the screenshot', async () => {
    const s = await openSession(BASIC_URL, { [BASIC_URL]: { body: BASIC_PAGE } });
    try {
      const where = await centers(s.page, '#a, #b');
      const points = where.list.flatMap((c) =>
        ringPoints(c.x - where.scrollX, c.y - where.scrollY),
      );
      const before = await readPixels(s.context, await s.page.screenshot(), points);
      expect(await hostCount(s.page)).toBe(0); // nothing on the page before the first haunt

      const result = await haunt(s);
      const after = await readPixels(s.context, await s.page.screenshot(), points);
      await call(s, 'clear');
      const cleared = await readPixels(s.context, await s.page.screenshot(), points);
      const hostsAfterClear = await hostCount(s.page);
      record('places', { centers: where.list, counts: result.counts, before, after, cleared });

      expect(result.ghosts.map((g) => [g.ruleId, g.target])).toEqual([
        ['image-alt', ['#a']],
        ['image-alt', ['#b']],
        ['image-alt', ['#c']],
      ]);
      expect(result.counts).toEqual({ drawn: 3, hiddenByCap: 0, unpositioned: 0 });
      for (let i = 0; i < 2; i += 1) {
        const at = (list: Rgba[]): Rgba[] => list.slice(4 * i, 4 * i + 4);
        expect(isMarker(at(before)), `no marker before, element ${String(i)}`).toBe(false);
        expect(at(before).every((p) => near(p, GRAY))).toBe(true);
        expect(isMarker(at(after)), `marker after, element ${String(i)}`).toBe(true);
        expect(
          at(cleared).every((p) => near(p, GRAY)),
          `cleared, element ${String(i)}`,
        ).toBe(true);
      }
      expect(hostsAfterClear).toBe(1); // Clear empties the host; the panel's close removes it
    } finally {
      await s.context.close();
    }
  });

  test('leaves the page’s aria snapshot, focus and ghost ids as they were', async () => {
    const s = await openSession(BASIC_URL, { [BASIC_URL]: { body: BASIC_PAGE } });
    try {
      const button = s.page.getByRole('button', { name: 'Page button' });
      await button.focus();
      const aria = () => s.page.locator('html').ariaSnapshot();
      const ariaBefore = await aria();
      const first = await haunt(s);
      const ariaWithMarkers = await aria();
      const shown = await show(s, first.ghosts[0]?.id ?? '', true);
      const ariaWithChip = await aria();
      const focusAfterShow = await s.page.evaluate(
        () => document.activeElement?.textContent ?? null,
      );
      // A second audit with the markers on the page (AXE_CONTEXT excludes the host).
      const second = await haunt(s);
      record('aria', {
        unchangedWithMarkers: ariaWithMarkers === ariaBefore,
        unchangedWithChip: ariaWithChip === ariaBefore,
        shown,
        focusAfterShow,
        firstIds: first.ghosts.map((g) => g.id),
        secondIds: second.ghosts.map((g) => g.id),
      });
      expect(ariaWithMarkers).toBe(ariaBefore);
      expect(shown.ok).toBe(true);
      expect(ariaWithChip).toBe(ariaBefore);
      expect(focusAfterShow).toBe('Page button');
      expect(second.ghosts.map((g) => g.id)).toEqual(first.ghosts.map((g) => g.id));
      await expect(button).toBeFocused();
    } finally {
      await s.context.close();
    }
  });

  test('Show on page jumps under reduced motion, keeps focus and draws the chip', async () => {
    const s = await openSession(BASIC_URL, { [BASIC_URL]: { body: BASIC_PAGE } });
    try {
      await s.page.getByRole('button', { name: 'Page button' }).focus();
      const result = await haunt(s);
      const far = result.ghosts.find((g) => g.target[0] === '#c');
      if (far === undefined) throw new Error('no ghost for #c');
      const top = (): Promise<void> =>
        s.page.evaluate(() => {
          scrollTo({ top: 0, behavior: 'instant' });
        });

      // Reduced motion from the panel: an instant jump, although the page asks for smooth.
      const reduced = await show(s, far.id, true);
      const where = await centers(s.page, '#c');
      const c = where.list[0] ?? { x: 0, y: 0 };
      const cy = c.y - where.scrollY;
      const chipPoints: Point[] = [
        [c.x, cy - HALF - 7], // the chip's bottom padding, above the marker
        [c.x, cy - HALF - 5], // its light border
      ];
      const shot = await readPixels(s.context, await s.page.screenshot(), [
        ...ringPoints(c.x, cy),
        ...chipPoints,
      ]);
      const focusAfter = await s.page.evaluate(() => document.activeElement?.textContent ?? null);

      // No reduced motion anywhere: the page scrolls smoothly, so it has not moved at once.
      await top();
      const smooth = await show(s, far.id, false);
      // It ends where the jump went; waiting for that also ends the animation before the next step.
      await expect.poll(() => s.page.evaluate(() => scrollY)).toBe(where.scrollY);

      // Reduced motion from the system, seen by the Content script's matchMedia (U33).
      await top();
      await s.page.emulateMedia({ reducedMotion: 'reduce' });
      const system = await show(s, far.id, false);
      const missing = await show(s, 'no-such-ghost', true);
      record('show', {
        reduced,
        smooth,
        system,
        missing,
        scrollY: where.scrollY,
        shot,
        focusAfter,
      });

      expect(reduced.ok).toBe(true);
      expect(reduced.scrollYAtOnce).toBeGreaterThan(0);
      expect(Math.abs(cy - 360)).toBeLessThanOrEqual(1); // block: 'center' in a 720 px viewport
      expect(isMarker(shot.slice(0, 4))).toBe(true);
      expect(near(shot[4] ?? [0, 0, 0, 0], OVERLAY_CHIP_COLORS.bg)).toBe(true);
      expect(near(shot[5] ?? [0, 0, 0, 0], OVERLAY_RING_COLORS[0])).toBe(true);
      expect(focusAfter).toBe('Page button');
      expect(smooth.ok).toBe(true);
      expect(smooth.scrollYAtOnce).toBe(0);
      expect(system.scrollYAtOnce).toBeGreaterThan(0);
      expect(missing.ok).toBe(false);
    } finally {
      await s.context.close();
    }
  });

  for (const where of ['header', 'meta'] as const) {
    test(`draws under a strict policy in a ${where}, with no policy violation`, async () => {
      const url = `${HOST_A}/overlay-strict-${where}.html`;
      const s = await openSession(url, {
        [url]: {
          body: strictPage(where === 'meta'),
          headers: where === 'header' ? { 'Content-Security-Policy': STRICT_POLICY } : {},
        },
      });
      try {
        const violationsBefore = await cspViolationsInPage(s.page);
        const result = await haunt(s);
        const first = result.ghosts[0];
        if (first === undefined) throw new Error('no ghost');
        await show(s, first.id, true);
        const at = await centers(s.page, '#s1, #s2');
        const ring = at.list.flatMap((c) => ringPoints(c.x - at.scrollX, c.y - at.scrollY));
        const c1 = at.list[0] ?? { x: 0, y: 0 };
        const cy1 = c1.y - at.scrollY;
        // The ghost's head, drawn with presentation attributes: a light stroke on the dark fill.
        const head: Point[] = Array.from({ length: 6 }, (_, k) => [c1.x, cy1 - 12 + k] as const);
        const png = await s.page.screenshot();
        const pixels = await readPixels(s.context, png, [...ring, ...head, [c1.x, cy1 - HALF - 7]]);
        const violationsAfter = await cspViolationsInPage(s.page);
        record(`strict ${where}`, {
          counts: result.counts,
          centers: at.list,
          pixels,
          violationsAfter,
        });

        expect(result.counts.drawn).toBe(2);
        // On the page's white the light ring cannot show; the dark ring and the rest must.
        expect(isMarker(pixels.slice(0, 4), false)).toBe(true);
        expect(isMarker(pixels.slice(4, 8), false)).toBe(true);
        const headPixels = pixels.slice(8, 14);
        expect(headPixels.some((p) => p[0] > 150 && p[1] > 150 && p[2] > 150)).toBe(true);
        expect(near(pixels[14] ?? [0, 0, 0, 0], OVERLAY_CHIP_COLORS.bg)).toBe(true);
        expect(violationsBefore).toEqual([]);
        expect(violationsAfter).toEqual([]);
      } finally {
        await s.context.close();
      }
    });
  }

  test('markers follow an element when its scroll container scrolls', async () => {
    const s = await openSession(SCROLL_URL, { [SCROLL_URL]: { body: SCROLL_PAGE } });
    try {
      await haunt(s);
      const start = await centers(s.page, '#inner');
      const c0 = start.list[0] ?? { x: 0, y: 0 };
      const at0 = ringPoints(c0.x, c0.y);
      const shot0 = await readPixels(s.context, await s.page.screenshot(), at0);
      await s.page.bringToFront();
      await s.page.evaluate(() => {
        const box = document.getElementById('box');
        if (box !== null) box.scrollTop = 60;
      });
      const moved = await centers(s.page, '#inner');
      const c1 = moved.list[0] ?? { x: 0, y: 0 };
      const at1 = ringPoints(c1.x, c1.y);
      await expect
        .poll(async () => isMarker(await readPixels(s.context, await s.page.screenshot(), at1)))
        .toBe(true);
      const oldSpot = await readPixels(s.context, await s.page.screenshot(), at0);
      record('scroll container', { before: c0, after: c1, shot0, oldSpot });

      expect(isMarker(shot0)).toBe(true);
      expect(c1).toEqual({ x: c0.x, y: c0.y - 60 });
      expect(isMarker(oldSpot)).toBe(false);
    } finally {
      await s.context.close();
    }
  });

  test(`draws ${String(MAX_MARKERS)} markers for ${String(GRID_COUNT)} ghosts and counts the rest`, async () => {
    const s = await openSession(GRID_URL, { [GRID_URL]: { body: GRID_PAGE } });
    try {
      const result = await haunt(s);
      const where = await centers(s.page, '.grid img');
      const points = where.list.flatMap((c) => ringPoints(c.x, c.y));
      const pixels = await readPixels(s.context, await s.page.screenshot(), points);
      const marked = where.list.map((_, i) => isMarker(pixels.slice(4 * i, 4 * i + 4)));
      const counts: OverlayCounts = result.counts;
      const notice = markerNoticeText(counts.drawn, counts.drawn + counts.hiddenByCap);
      record('cap', { counts, notice, markedCount: marked.filter(Boolean).length });

      expect(result.ghosts).toHaveLength(GRID_COUNT);
      expect(result.ghosts.every((g) => g.ruleId === 'image-alt')).toBe(true);
      expect(counts).toEqual({ drawn: MAX_MARKERS, hiddenByCap: 10, unpositioned: 0 });
      expect(notice).toBe('Showing 60 of 70 ghosts on the page. The Ledger lists all of them.');
      // Markers go to the first 60 ghosts in ghost order (layoutMarkers), which sorts by target
      // (#g0, #g1, #g10, ...), not by document order; the other 10 images have none.
      const first = new Set(result.ghosts.slice(0, MAX_MARKERS).map((g) => g.target[0]));
      expect(marked).toEqual(where.list.map((_, i) => first.has(`#g${String(i)}`)));
    } finally {
      await s.context.close();
    }
  });

  test('removes the host when the connection to the panel ends', async () => {
    const s = await openSession(BASIC_URL, { [BASIC_URL]: { body: BASIC_PAGE } });
    try {
      await haunt(s);
      expect(await hostCount(s.page)).toBe(1);
      // Any extension page can open the port; panel.html without ?tab= runs nothing of its own.
      const opener = await openExtensionPage(s.context, s.extensionId, 'panel.html');
      const ready = await opener.evaluate(
        ({ id, name }) =>
          new Promise<unknown>((done) => {
            const port = chrome.tabs.connect(id, { name, frameId: 0 });
            Object.defineProperty(window, '__harnessPort', { value: port });
            port.onMessage.addListener(done);
          }),
        { id: s.tabId, name: HARNESS_PORT },
      );
      expect(ready).toEqual({ ready: true });
      const closedAt = Date.now();
      await opener.close();
      await expect.poll(() => hostCount(s.page)).toBe(0);
      record('disconnect', { hostRemovedAfterMs: Date.now() - closedAt });
    } finally {
      await s.context.close();
    }
  });
});
