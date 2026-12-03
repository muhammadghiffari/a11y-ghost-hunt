// Helpers for the extension e2e tests (spec 07): a persistent Chromium context with an unpacked
// extension, fixture pages served with context.route (no server), and pixel reads from a
// screenshot (the Overlay's shadow root is closed, so tests look at pixels, not nodes).
import { resolve } from 'node:path';
import { chromium, expect, type BrowserContext, type Page, type Worker } from '@playwright/test';

/** The e2e build (`npm run build:ext:e2e`), which every extension test loads. */
export const E2E_BUILD_DIR = resolve('node_modules/.cache/ext-e2e');
/** A release build for comparisons; the real release goes to dist-ext/ (`npm run build:ext`). */
export const RELEASE_BUILD_DIR = resolve('node_modules/.cache/ext-release');

/** Two ports of the test host, which the e2e build has a host permission for. */
export const HOST_A = 'http://127.0.0.1:41731';
export const HOST_B = 'http://127.0.0.1:41732';
/** Another origin (localhost is not 127.0.0.1) that no build has a permission for. */
export const CROSS = 'http://localhost:41733';

/**
 * Measured in the spike (docs/EXTENSION_LOG.md, S1). In the cloud sandbox the full Chromium
 * build dies at start (SIGTRAP) when its crash reporter cannot start, and its network service
 * process crashes ("FD ownership violation"), so no page ever loads. The first flag turns the
 * crash reporter off; the second runs the network service inside the browser process. They are
 * used everywhere, so CI and the sandbox measure the same setup. The feature list repeats
 * Playwright 1.65.1's own `--enable-features` value, so its features stay on whichever of the
 * two switches Chromium keeps.
 */
const SANDBOX_WORKAROUNDS = [
  '--disable-crashpad-for-testing',
  '--enable-features=CDPScreenshotNewSurface,SkipListAccountsWithoutGaiaCookies,NetworkServiceInProcess2',
];

export interface LaunchOptions {
  /** 'chromium' runs the full Chromium build (new headless); unset runs the headless shell. */
  channel?: 'chromium';
  headless?: boolean;
  /** How long to wait for the extension's service worker. */
  workerTimeoutMs?: number;
}

export interface Launched {
  context: BrowserContext;
  worker: Worker | null;
  extensionId: string | null;
  waitedMs: number;
}

export async function launchWithExtension(
  dir: string,
  options: LaunchOptions = {},
): Promise<Launched> {
  const context = await chromium.launchPersistentContext('', {
    ...(options.channel === undefined ? {} : { channel: options.channel }),
    headless: options.headless ?? true,
    args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`, ...SANDBOX_WORKAROUNDS],
  });
  const started = Date.now();
  let worker: Worker | null = context.serviceWorkers()[0] ?? null;
  if (worker === null) {
    worker = await context
      .waitForEvent('serviceworker', { timeout: options.workerTimeoutMs ?? 10_000 })
      .catch(() => null);
  }
  const extensionId = worker === null ? null : new URL(worker.url()).host;
  return { context, worker, extensionId, waitedMs: Date.now() - started };
}

export interface FixturePage {
  body: string;
  headers?: Record<string, string>;
  contentType?: string;
}

/** Serves `pages` (keyed by full URL) on the test hosts; anything else on them is a 404. */
export async function servePages(
  context: BrowserContext,
  pages: Record<string, FixturePage>,
): Promise<void> {
  await context.route(/^http:\/\/(127\.0\.0\.1|localhost):4173[1-3]\//, async (route) => {
    const page = pages[route.request().url()];
    if (page === undefined) {
      await route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: page.contentType ?? 'text/html; charset=utf-8',
      headers: page.headers ?? {},
      body: page.body,
    });
  });
}

/**
 * Opens `chrome-extension://<id>/<path>` as a page of the context, the way tests open the side
 * panel (spike S1: the real side panel cannot be opened without a click). The page records
 * every `securitypolicyviolation` event from its first script on (`cspViolations`).
 */
export async function openExtensionPage(
  context: BrowserContext,
  extensionId: string,
  path: string,
): Promise<Page> {
  const page = await context.newPage();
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
  await page.goto(`chrome-extension://${extensionId}/${path}`);
  return page;
}

/** The policy violations an extension page opened with openExtensionPage has seen. */
export function cspViolations(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? ['no record'],
  );
}

export type Rgba = [number, number, number, number];

/** Reads pixels of a PNG screenshot in a blank page of the same browser. */
export async function readPixels(
  context: BrowserContext,
  png: Buffer,
  points: ReadonlyArray<readonly [number, number]>,
): Promise<Rgba[]> {
  const scratch = await context.newPage();
  try {
    return await scratch.evaluate(
      async ({ base64, at }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height);
        const g = canvas.getContext('2d');
        if (g === null) throw new Error('no 2d context');
        g.drawImage(image, 0, 0);
        return at.map(([x, y]) => {
          const d = g.getImageData(x, y, 1, 1).data;
          return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0, d[3] ?? 0] as Rgba;
        });
      },
      { base64: png.toString('base64'), at: points.map((p) => [p[0], p[1]] as [number, number]) },
    );
  } finally {
    await scratch.close();
  }
}

/** True when two colors differ by at most `tolerance` in each channel. */
export function near(actual: Rgba, hex: string, tolerance = 8): boolean {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const want = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return want.every((v, i) => Math.abs((actual[i] ?? 0) - v) <= tolerance);
}

/** Waits until a page's document has finished loading, frames included. */
export async function loaded(page: Page): Promise<void> {
  await page.waitForLoadState('load');
  await expect.poll(() => page.evaluate(() => document.readyState)).toBe('complete');
}
