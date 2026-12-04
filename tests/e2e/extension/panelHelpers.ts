// Helpers for the side panel's own accessibility tests (spec 07 tasks 7.1, 7.3, 7.4). As in
// audit.spec.ts, each test loads the e2e build (its host permission for http://127.0.0.1/*
// stands in for the click, design.md "Testing the click"), serves a page on the test host and
// opens panel.html?tab=<id> as a page of the context, which audits the tab as soon as it opens.
// axe-core runs inside the panel from the build's own axe.min.js, loaded as a script file, so the
// panel's policy (script-src 'self') applies to it as to the panel's own code.
import { expect, type BrowserContext, type Page, type Worker } from '@playwright/test';
import type axe from 'axe-core';
import { AXE_TAGS } from '../../../src/core/constants';
import { PANEL_PAGE, PANEL_TAB_PARAM } from '../../../src/extension/constants';
import { animationsSettled } from '../app-helpers';
import { E2E_BUILD_DIR, launchWithExtension, loaded } from './browser';

export interface Extension {
  context: BrowserContext;
  worker: Worker;
  extensionId: string;
}

/** The e2e build in a persistent context, with the full Chromium build (spike S1). */
export async function launchE2e(): Promise<Extension> {
  const { context, worker, extensionId } = await launchWithExtension(E2E_BUILD_DIR, {
    channel: 'chromium',
  });
  if (worker === null || extensionId === null) {
    await context.close();
    throw new Error('the e2e build did not load');
  }
  return { context, worker, extensionId };
}

/** The context's first tab, showing `url` once it has loaded. */
export async function openTab(context: BrowserContext, url: string): Promise<Page> {
  const tab = context.pages()[0] ?? (await context.newPage());
  await tab.goto(url);
  await loaded(tab);
  return tab;
}

/** The id of the tab showing `url` on the test host, from the service worker (spike S3 (d)). */
export async function tabIdOf(worker: Worker, url: string): Promise<number> {
  const tabs = await worker.evaluate(
    (pattern) => chrome.tabs.query({ url: pattern }),
    'http://127.0.0.1/*',
  );
  const tab = tabs.find((t) => t.url === url);
  if (tab?.id === undefined) throw new Error(`no tab for ${url} in ${JSON.stringify(tabs)}`);
  return tab.id;
}

export interface PanelOptions {
  viewport?: { width: number; height: number };
  reducedMotion?: 'reduce' | 'no-preference';
  /** Run in the panel before its own scripts, on every load. */
  initScripts?: ReadonlyArray<() => void>;
}

/** Records `securitypolicyviolation` events as browser.ts's openExtensionPage does. */
function recordViolations(): void {
  const list: string[] = [];
  Object.defineProperty(window, '__cspViolations', { value: list });
  document.addEventListener(
    'securitypolicyviolation',
    (e) => {
      list.push(`${e.violatedDirective} ${e.blockedURI}`);
    },
    true,
  );
}

/**
 * The side panel for tab `tabId` (or with no `?tab=` when null), opened as a page with its size
 * and motion emulation set before its first script runs. `cspViolations` of browser.ts reads its
 * policy violations.
 */
export async function openPanel(
  ext: Extension,
  tabId: number | null,
  options: PanelOptions = {},
): Promise<Page> {
  const panel = await ext.context.newPage();
  if (options.viewport !== undefined) await panel.setViewportSize(options.viewport);
  if (options.reducedMotion !== undefined) {
    await panel.emulateMedia({ reducedMotion: options.reducedMotion });
  }
  await panel.addInitScript(recordViolations);
  for (const script of options.initScripts ?? []) await panel.addInitScript(script);
  const query = tabId === null ? '' : `?${PANEL_TAB_PARAM}=${String(tabId)}`;
  await panel.goto(`chrome-extension://${ext.extensionId}/${PANEL_PAGE}${query}`);
  return panel;
}

/** Waits for the Ledger of a finished audit and the status region's "Audit finished" line. */
export async function finished(panel: Page): Promise<void> {
  await expect(panel.getByRole('heading', { level: 2, name: 'Ledger' })).toBeVisible({
    timeout: 20_000,
  });
  await expect(panel.locator('#status-region')).toContainText('Audit finished:', {
    timeout: 20_000,
  });
}

/** The panel's Haunt button (spec 04's HauntButton). */
export const hauntButton = (panel: Page) =>
  panel.getByRole('button', { name: 'Haunt', exact: true });

/**
 * Keeps the tab's main thread busy for `ms` from the next task on. The content script runs on
 * that thread (U37), so it cannot answer the panel meanwhile and the panel stays in its auditing
 * state. Returns once the busy loop is scheduled.
 */
export async function blockTab(tab: Page, ms: number): Promise<void> {
  await tab.evaluate((duration) => {
    setTimeout(() => {
      const end = performance.now() + duration;
      while (performance.now() < end) {
        // Busy on purpose: nothing else runs on this thread until the loop ends.
      }
    }, 0);
  }, ms);
}

export interface AxeFinding {
  id: string;
  impact: string;
  targets: string[];
}

/**
 * axe-core with the product's tags (spec 04's AXE_TAGS) on the whole panel document, once every
 * finite animation has finished (app-helpers). Loads the build's axe.min.js once.
 */
export async function panelAxe(panel: Page): Promise<AxeFinding[]> {
  await animationsSettled(panel);
  const loadedAxe = await panel.evaluate(() => 'axe' in window);
  if (!loadedAxe) await panel.addScriptTag({ url: 'axe.min.js' });
  return panel.evaluate(
    async (tags) => {
      const { run } = (window as unknown as { axe: typeof axe }).axe;
      const result = await run(document, {
        runOnly: { type: 'tag', values: tags },
        resultTypes: ['violations'],
      });
      return result.violations.map((v) => ({
        id: v.id,
        impact: String(v.impact),
        targets: v.nodes.map((n) => JSON.stringify(n.target)),
      }));
    },
    [...AXE_TAGS],
  );
}

/** The findings of impact serious or critical, one line each (07-R8.3). */
export function seriousOrCritical(findings: readonly AxeFinding[]): string[] {
  return findings
    .filter((f) => f.impact === 'serious' || f.impact === 'critical')
    .map((f) => `${f.id} (${f.impact}): ${f.targets.join(', ')}`);
}

/** How far the document scrolls sideways: scrollWidth minus clientWidth of the root. */
export function sidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

export function record(label: string, data: unknown): void {
  console.log(`[panel ${label}] ${JSON.stringify(data)}`);
}
