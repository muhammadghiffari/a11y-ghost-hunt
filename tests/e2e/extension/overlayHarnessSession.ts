// Shared by the specs that drive the real Overlay through overlayHarness.ts: the harness bundle
// in a copy of the e2e build, a session with the harness injected into a fixture tab, and a call
// into the harness in the page's isolated world. Each spec passes its own folder, so specs that
// run in parallel never share one.
import { cpSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { BrowserContext, Page, Worker } from '@playwright/test';
import { build } from 'esbuild';
import {
  E2E_BUILD_DIR,
  launchWithExtension,
  loaded,
  servePages,
  type FixturePage,
} from './browser';
import { HARNESS_FILE, HARNESS_GLOBAL, type HarnessApi } from './overlayHarnessApi';

const HARNESS_ENTRY = resolve('tests/e2e/extension/overlayHarness.ts');

/** Bundles overlayHarness.ts and writes it into a fresh copy of the e2e build in `out`. */
export async function buildHarness(out: string): Promise<void> {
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
  rmSync(out, { recursive: true, force: true });
  cpSync(E2E_BUILD_DIR, out, { recursive: true });
  writeFileSync(join(out, HARNESS_FILE), text);
}

export interface Session {
  context: BrowserContext;
  worker: Worker;
  extensionId: string;
  page: Page;
  tabId: number;
}

/**
 * Launches the copy of the e2e build in `out` (made by buildHarness), opens `url` in a tab and
 * injects axe-core and the harness into its top frame.
 */
export async function openHarnessSession(
  out: string,
  url: string,
  pages: Record<string, FixturePage>,
): Promise<Session> {
  const { context, worker, extensionId } = await launchWithExtension(out, { channel: 'chromium' });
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
export async function call<K extends keyof HarnessApi>(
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
    { id: s.tabId, global: HARNESS_GLOBAL, name: method, list: args },
  );
  return result as Awaited<ReturnType<HarnessApi[K]>>;
}
