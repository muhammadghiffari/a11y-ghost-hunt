// Spec 07 task 0: the extension spike. It measures, in this browser, the four risky parts of
// design.md before anything is built on them: S1 Playwright and the side panel, S2 a strict
// Content-Security-Policy, S3 a stand-in for the activeTab click, S4 frames and shadow roots,
// and the extras S5 to S7. Every measured value is printed with a "[spike Sn]" prefix;
// docs/EXTENSION_LOG.md records them.
//
// Task 1 replaced the throwaway extension with the real builds (scripts/build-ext.mjs, run by
// build.setup.ts): the real manifest, service worker, panel page and axe-core copy. The panel
// page is the real one; the test drives the pipeline from it with a small driver (installDriver)
// that makes the chrome.* calls the panel will make in task 2.9. The probe content script
// (spikeProbe.ts) stands in for content.js until task 2.6.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { PANEL_PORT_NAME } from '../../../src/extension/constants';
import { checkReleaseBundle, type BundleFile } from '../../../src/extension/release';
import {
  CROSS,
  E2E_BUILD_DIR,
  HOST_A,
  HOST_B,
  RELEASE_BUILD_DIR,
  cspViolations,
  launchWithExtension,
  loaded,
  near,
  openExtensionPage,
  readPixels,
  servePages,
} from './browser';
import { probeCopy } from './spikeProbe';

interface RuleSummary {
  id: string;
  impact: string | null;
  nodes: Array<{ target: unknown[]; hasElement: boolean }>;
}
interface HauntResult {
  type: 'result' | 'error' | 'timeout';
  href?: string;
  axeVersion?: string;
  ms?: number;
  violations: RuleSummary[];
  incomplete: RuleSummary[];
  marker: { left: number; top: number; size: number } | null;
  code?: string;
  message?: string;
}
type InjectResult = { ok: true; frameIds: number[] } | { ok: false; message: string };
interface SpikeDriver {
  inject(allFrames: boolean): Promise<InjectResult>;
  haunt(): Promise<HauntResult>;
  tabUrl(): Promise<{ ok: boolean; url: string | null; message?: string }>;
  disconnects(): number;
}

// Copies of the real builds with the probe added (spikeProbe.ts); the builds stay as they are.
const OUT = resolve('node_modules/.cache/ext-spike');
const RELEASE_DIR = join(OUT, 'release');
const E2E_DIR = join(OUT, 'e2e');
const ALL_URLS_DIR = join(OUT, 'all-urls');
// The smallest PDF a viewer opens (no xref table; viewers rebuild it).
const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj
trailer<</Root 1 0 R>>
%%EOF
`;
const IMAGE = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

const SIMPLE_PAGE = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Spike page</title></head>
  <body>
    <main>
      <h1>Spike page</h1>
      <img src="${IMAGE}" width="40" height="40">
      <p style="color: #aaaaaa; background: #ffffff">Faint text</p>
    </main>
  </body>
</html>`;

const STRICT_POLICY =
  "default-src 'none'; script-src 'none'; style-src 'none'; img-src 'none'; require-trusted-types-for 'script'";

function strictPage(meta: boolean): string {
  const tag = meta ? `<meta http-equiv="Content-Security-Policy" content="${STRICT_POLICY}">` : '';
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8">${tag}<title>Strict policy</title></head>
  <body>
    <main>
      <h1>Strict policy</h1>
      <p>One image without a text alternative:</p>
      <img width="120" height="80">
    </main>
  </body>
</html>`;
}

const FRAMES_PAGE = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Frames and shadow roots</title></head>
  <body>
    <main>
      <h1>Frames and shadow roots</h1>
      <iframe id="same" title="Same-origin frame" src="${HOST_A}/frame.html" width="200" height="120"></iframe>
      <iframe id="cross" title="Cross-origin frame" src="${CROSS}/frame.html" width="200" height="120"></iframe>
      <div id="open-host"><template shadowrootmode="open"><img id="in-open" src="${IMAGE}" width="20" height="20"></template></div>
      <div id="closed-host"><template shadowrootmode="closed"><img id="in-closed" src="${IMAGE}" width="20" height="20"></template></div>
    </main>
  </body>
</html>`;

const FRAME_DOC = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Frame</title></head>
  <body><main><img id="in-frame" src="${IMAGE}" width="20" height="20"></main></body>
</html>`;

function record(question: string, data: unknown): void {
  console.log(`[spike ${question}] ${JSON.stringify(data)}`);
}

/**
 * Gives the real panel page (opened as a tab) the calls the panel makes in task 2.9: inject
 * axe-core and the probe with executeScript({ files }), connect a port to frame 0, post haunt
 * with a run id and wait for the answer with that run id.
 */
async function installDriver(panel: Page): Promise<void> {
  await panel.waitForSelector('h1');
  await panel.evaluate((portName) => {
    const tabId = Number(new URLSearchParams(location.search).get('tab'));
    const text = (e: unknown): string => (e instanceof Error ? e.message : String(e));
    let port: chrome.runtime.Port | null = null;
    let disconnects = 0;
    const driver = {
      async inject(allFrames: boolean) {
        const target: chrome.scripting.InjectionTarget = allFrames
          ? { tabId, allFrames: true }
          : { tabId, frameIds: [0] };
        try {
          const results = await chrome.scripting.executeScript({
            target,
            files: ['axe.min.js', 'probe.js'],
          });
          return { ok: true, frameIds: results.map((r) => r.frameId).sort((a, b) => a - b) };
        } catch (e) {
          return { ok: false, message: text(e) };
        }
      },
      haunt() {
        return new Promise((resolve) => {
          if (port === null) {
            port = chrome.tabs.connect(tabId, { name: portName, frameId: 0 });
            port.onDisconnect.addListener(() => {
              disconnects += 1;
              port = null;
            });
          }
          const current = port;
          const runId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
            b.toString(16).padStart(2, '0'),
          ).join('');
          const timer = setTimeout(() => {
            resolve({ type: 'timeout', violations: [], incomplete: [], marker: null });
          }, 30_000);
          const onMessage = (message: { runId?: unknown }): void => {
            if (message.runId !== runId) return;
            clearTimeout(timer);
            current.onMessage.removeListener(onMessage);
            resolve(message);
          };
          current.onMessage.addListener(onMessage);
          current.postMessage({ type: 'haunt', runId });
        });
      },
      async tabUrl() {
        try {
          const tab = await chrome.tabs.get(tabId);
          return { ok: true, url: tab.url ?? null };
        } catch (e) {
          return { ok: false, url: null, message: text(e) };
        }
      },
      disconnects: () => disconnects,
    };
    Object.defineProperty(window, '__spike', { value: driver, configurable: true });
  }, PANEL_PORT_NAME);
}

function inject(panel: Page, allFrames: boolean): Promise<InjectResult> {
  return panel.evaluate(
    (all) => (window as unknown as { __spike: SpikeDriver }).__spike.inject(all),
    allFrames,
  );
}

function haunt(panel: Page): Promise<HauntResult> {
  return panel.evaluate(() => (window as unknown as { __spike: SpikeDriver }).__spike.haunt());
}

function disconnects(panel: Page): Promise<number> {
  return panel.evaluate(() =>
    (window as unknown as { __spike: SpikeDriver }).__spike.disconnects(),
  );
}

function tabUrl(panel: Page): Promise<{ ok: boolean; url: string | null; message?: string }> {
  return panel.evaluate(() => (window as unknown as { __spike: SpikeDriver }).__spike.tabUrl());
}

async function openPanel(context: BrowserContext, extensionId: string, tabId: number) {
  const panel = await openExtensionPage(context, extensionId, `panel.html?tab=${String(tabId)}`);
  await installDriver(panel);
  return panel;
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

function targetsOf(rules: RuleSummary[], id: string): unknown[][] {
  return rules.filter((r) => r.id === id).flatMap((r) => r.nodes.map((n) => n.target));
}

function bundle(dir: string): { manifest: unknown; files: BundleFile[] } {
  const files: BundleFile[] = [];
  const walk = (d: string): void => {
    for (const name of readdirSync(d).sort()) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else files.push({ path: relative(dir, full), text: readFileSync(full, 'latin1') });
    }
  };
  walk(dir);
  return {
    manifest: JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as unknown,
    files,
  };
}

async function openTestPage(
  context: BrowserContext,
  url: string,
): Promise<{ page: Page; userAgent: string }> {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(url);
  await loaded(page);
  return { page, userAgent: await page.evaluate(() => navigator.userAgent) };
}

test.describe('spec 07 spike', () => {
  test.beforeAll(() => {
    probeCopy(RELEASE_BUILD_DIR, RELEASE_DIR);
    probeCopy(E2E_BUILD_DIR, E2E_DIR);
    probeCopy(E2E_BUILD_DIR, ALL_URLS_DIR, (manifest) => ({
      ...manifest,
      name: 'A11y Ghost Hunt (spike, all URLs)',
      host_permissions: ['<all_urls>'],
    }));
  });

  test('S1: the unpacked extension loads in a persistent context, headless', async () => {
    const shell = await launchWithExtension(E2E_DIR, { workerTimeoutMs: 5_000 });
    const shellResult = { serviceWorker: shell.worker !== null, waitedMs: shell.waitedMs };
    await shell.context.close();

    const full = await launchWithExtension(E2E_DIR, { channel: 'chromium' });
    try {
      const { userAgent } = await openTestPage(full.context, 'about:blank');
      record('S1 launch', {
        headlessShell: shellResult,
        channelChromium: {
          serviceWorker: full.worker?.url() ?? null,
          extensionId: full.extensionId,
          userAgent,
        },
      });
      expect(full.worker).not.toBeNull();
      expect(full.extensionId).toMatch(/^[a-p]{32}$/);
    } finally {
      await full.context.close();
    }
  });

  test('S1: setOptions takes a path with a query; sidePanel.open needs a user gesture', async () => {
    const { context, worker } = await launchWithExtension(E2E_DIR, { channel: 'chromium' });
    try {
      if (worker === null) throw new Error('the extension did not load');
      await servePages(context, { [`${HOST_A}/spike.html`]: { body: SIMPLE_PAGE } });
      await openTestPage(context, `${HOST_A}/spike.html`);
      const tabId = await tabIdOf(worker, `${HOST_A}/spike.html`);
      const outcome = await worker.evaluate(async (id) => {
        const text = (e: unknown): string =>
          `rejected: ${e instanceof Error ? e.message : String(e)}`;
        const set = await chrome.sidePanel
          .setOptions({ tabId: id, path: `panel.html?tab=${String(id)}`, enabled: true })
          .then(() => 'resolved', text);
        const options = await chrome.sidePanel.getOptions({ tabId: id });
        const open = await chrome.sidePanel.open({ tabId: id }).then(() => 'resolved', text);
        return { set, options, open };
      }, tabId);
      record('S1 sidePanel', { tabId, ...outcome });
      expect(outcome.set).toBe('resolved');
      expect(outcome.options.path).toBe(`panel.html?tab=${String(tabId)}`);
      expect(outcome.open).toMatch(/^rejected: /);
    } finally {
      await context.close();
    }
  });

  test('S1: the panel page opened as a tab injects, connects a port and audits the tab', async () => {
    const { context, worker, extensionId } = await launchWithExtension(E2E_DIR, {
      channel: 'chromium',
    });
    try {
      if (worker === null || extensionId === null) throw new Error('the extension did not load');
      const url = `${HOST_A}/spike.html`;
      await servePages(context, { [url]: { body: SIMPLE_PAGE } });
      const { page } = await openTestPage(context, url);
      const tabId = await tabIdOf(worker, url);
      const panel = await openPanel(context, extensionId, tabId);

      // The real panel shell (task 1.5) for this tab: its heading and the page's address.
      await expect(panel.getByRole('heading', { level: 1 })).toHaveText('A11y Ghost Hunt');
      await expect(panel.getByText(`Page: ${url}`)).toBeVisible();

      const injected = await inject(panel, true);
      const result = await haunt(panel);
      const ghosts = result.violations.reduce((n, r) => n + r.nodes.length, 0);

      // U16: the page's own scripts have no way to reach the extension's messaging.
      const pageSide = await page.evaluate(() => {
        const g = globalThis as { chrome?: { runtime?: { connect?: unknown } } };
        return typeof g.chrome?.runtime?.connect;
      });
      // U30: the default extension-page policy runs the panel's bundle, loads its self-hosted
      // fonts and keeps an inline style attribute. U31: the Reduce motion choice is kept in the
      // panel's localStorage (useMotionPreference).
      await panel.getByRole('button', { name: 'Reduce motion' }).click();
      const panelSide = await panel.evaluate(async () => {
        await document.fonts.ready;
        const probe = document.createElement('p');
        probe.setAttribute('style', 'color: rgb(1, 2, 3)');
        document.body.append(probe);
        const inlineStyleColor = getComputedStyle(probe).color;
        probe.remove();
        const firstFamily = (el: Element | null): string =>
          el === null
            ? ''
            : (getComputedStyle(el).fontFamily.split(',')[0] ?? '').replace(/"/g, '');
        return {
          inlineStyleColor,
          fontFaces: [...document.fonts].map((f) => `${f.family}: ${f.status}`),
          // The display face (the h1) and the interface face (the body) the panel asks for.
          displayFace: firstFamily(document.querySelector('h1')),
          interfaceFace: firstFamily(document.body),
          motionChoice: localStorage.getItem('ghost-hunt-motion'),
          dataMotion: document.documentElement.dataset['motion'] ?? null,
        };
      });
      const violationsInPanel = await cspViolations(panel);
      const url0 = await tabUrl(panel);

      // U29 (partly): try to stop the extension's service worker, then audit again.
      const cdp = await context.newCDPSession(panel);
      const stopped = new Promise<boolean>((done) => {
        worker.once('close', () => {
          done(true);
        });
        setTimeout(() => {
          done(false);
        }, 3_000);
      });
      const stopCall = await cdp
        .send('ServiceWorker.enable')
        .then(() => cdp.send('ServiceWorker.stopAllWorkers'))
        .then(
          () => 'sent',
          (e: unknown) => `failed: ${e instanceof Error ? e.message : String(e)}`,
        );
      const workerClosed = await stopped;
      const again = await haunt(panel);

      // A panel opened without ?tab= runs nothing and says how to open it.
      const lost = await openExtensionPage(context, extensionId, 'panel.html');
      await expect(lost.getByRole('alert')).toHaveText('Open Ghost Hunt from its toolbar button.');

      record('S1 panel as a tab', {
        tabId,
        injected,
        resultType: result.type,
        respondingFrame: result.href,
        axeVersion: result.axeVersion,
        ghosts,
        ruleIds: result.violations.map((r) => r.id),
        pageSideChromeRuntimeConnect: pageSide,
        ...panelSide,
        cspViolations: violationsInPanel,
        tabUrl: url0,
        serviceWorkerStop: { stopCall, workerClosed, auditAfterStop: again.type },
      });

      expect(injected.ok).toBe(true);
      expect(result.type).toBe('result');
      expect(result.href).toBe(url);
      expect(result.violations.map((r) => r.id)).toEqual(
        expect.arrayContaining(['image-alt', 'color-contrast']),
      );
      expect(pageSide).toBe('undefined');
      expect(panelSide.inlineStyleColor).toBe('rgb(1, 2, 3)');
      expect(panelSide.fontFaces).toEqual(
        expect.arrayContaining([
          `${panelSide.displayFace}: loaded`,
          `${panelSide.interfaceFace}: loaded`,
        ]),
      );
      expect(panelSide.fontFaces.filter((f) => f.endsWith(': error'))).toEqual([]);
      expect(panelSide.motionChoice).toBe('reduced');
      expect(panelSide.dataMotion).toBe('reduced');
      expect(violationsInPanel).toEqual([]);
      expect(url0).toEqual({ ok: true, url });
      expect(again.type).toBe('result');
    } finally {
      await context.close();
    }
  });

  for (const where of ['header', 'meta'] as const) {
    test(`S2: injection, audit and a CSSOM-only marker under a strict policy in a ${where}`, async () => {
      const { context, worker, extensionId } = await launchWithExtension(E2E_DIR, {
        channel: 'chromium',
      });
      try {
        if (worker === null || extensionId === null) throw new Error('the extension did not load');
        const url = `${HOST_A}/strict-${where}.html`;
        await servePages(context, {
          [url]: {
            body: strictPage(where === 'meta'),
            headers: where === 'header' ? { 'Content-Security-Policy': STRICT_POLICY } : {},
          },
        });
        const page = context.pages()[0] ?? (await context.newPage());
        // In the page's own world, before any page script: every policy violation event.
        await page.addInitScript(() => {
          const list: Array<Record<string, string>> = [];
          Object.defineProperty(window, '__cspViolations', { value: list });
          document.addEventListener(
            'securitypolicyviolation',
            (e) => {
              list.push({
                directive: e.violatedDirective,
                blocked: e.blockedURI,
                sample: e.sample,
              });
            },
            true,
          );
        });
        await page.goto(url);
        await loaded(page);
        const violations = (): Promise<Array<Record<string, string>> | null> =>
          page.evaluate(
            () =>
              (window as unknown as { __cspViolations?: Array<Record<string, string>> })
                .__cspViolations ?? null,
          );
        const tabId = await tabIdOf(worker, url);
        const ariaBefore = await page.locator('html').ariaSnapshot();
        const violationsBefore = await violations();
        const shotBefore = await page.screenshot();

        const panel = await openPanel(context, extensionId, tabId);
        const injected = await inject(panel, true);
        const first = await haunt(panel);
        const shotAfter = await page.screenshot();
        const ariaAfter = await page.locator('html').ariaSnapshot();
        const violationsAfter = await violations();
        const second = await haunt(panel);

        const marker = first.marker;
        const at = (m: { left: number; top: number }): Array<[number, number]> => [
          [m.left + 3, m.top + 24],
          [m.left + 5, m.top + 24],
        ];
        const pixels =
          marker === null
            ? null
            : {
                before: await readPixels(context, shotBefore, at(marker)),
                after: await readPixels(context, shotAfter, at(marker)),
              };
        const imgRect = await page.evaluate(() => {
          const r = document.querySelector('img')?.getBoundingClientRect();
          return r === undefined ? null : { x: r.x, y: r.y, width: r.width, height: r.height };
        });
        record(`S2 ${where}`, {
          injected,
          resultType: first.type,
          error: first.message ?? null,
          ruleIds: first.violations.map((r) => r.id),
          imageAltTargets: targetsOf(first.violations, 'image-alt'),
          imgRect,
          marker,
          pixels,
          initScriptRan: violationsBefore !== null,
          violationsBefore,
          violationsAfter,
          ariaUnchanged: ariaBefore === ariaAfter,
          secondAuditSameTargets:
            JSON.stringify(second.violations.map((r) => [r.id, r.nodes.map((n) => n.target)])) ===
            JSON.stringify(first.violations.map((r) => [r.id, r.nodes.map((n) => n.target)])),
        });

        expect(injected.ok).toBe(true);
        expect(first.type).toBe('result');
        expect(targetsOf(first.violations, 'image-alt')).toEqual([['img']]);
        expect(violationsBefore).not.toBeNull();
        expect(violationsAfter).toEqual(violationsBefore);
        expect(ariaAfter).toBe(ariaBefore);
        expect(marker).not.toBeNull();
        if (pixels === null || imgRect === null || marker === null) return;
        // The marker sits on the image's center, and its dark ring and impact ring are drawn.
        expect(marker.left + 24).toBe(Math.round(imgRect.x + imgRect.width / 2));
        expect(near(pixels.after[0] ?? [0, 0, 0, 0], '#0B0A12')).toBe(true);
        expect(near(pixels.after[1] ?? [0, 0, 0, 0], '#FF6B81')).toBe(true);
        expect(near(pixels.before[0] ?? [0, 0, 0, 0], '#0B0A12')).toBe(false);
        expect(second.violations).toEqual(first.violations);
      } finally {
        await context.close();
      }
    });
  }

  test('S3: the e2e host permission stands in for the click; the release build has none', async () => {
    // (a) and (d) with the e2e build.
    const e2e = await launchWithExtension(E2E_DIR, { channel: 'chromium' });
    let e2eResult: Record<string, unknown>;
    try {
      if (e2e.worker === null || e2e.extensionId === null) throw new Error('e2e build not loaded');
      const urlA = `${HOST_A}/spike.html`;
      const urlB = `${HOST_B}/spike.html`;
      await servePages(e2e.context, {
        [urlA]: { body: SIMPLE_PAGE },
        [urlB]: { body: SIMPLE_PAGE },
      });
      await openTestPage(e2e.context, urlA);
      const pageB = await e2e.context.newPage();
      await pageB.goto(urlB);
      await loaded(pageB);
      const tabs = await e2e.worker.evaluate(
        (pattern) => chrome.tabs.query({ url: pattern }),
        'http://127.0.0.1/*',
      );
      const panelA = await openPanel(e2e.context, e2e.extensionId, await tabIdOf(e2e.worker, urlA));
      const panelB = await openPanel(e2e.context, e2e.extensionId, await tabIdOf(e2e.worker, urlB));
      e2eResult = {
        tabsQuery: tabs.map((t) => t.url),
        injectPortA: await inject(panelA, false),
        injectPortB: await inject(panelB, false),
      };
    } finally {
      await e2e.context.close();
    }

    // (b) with the release build: no Grant, no host permission.
    const release = await launchWithExtension(RELEASE_DIR, { channel: 'chromium' });
    let releaseResult: Record<string, unknown>;
    try {
      if (release.worker === null || release.extensionId === null) {
        throw new Error('release build not loaded');
      }
      const url = `${HOST_A}/spike.html`;
      await servePages(release.context, { [url]: { body: SIMPLE_PAGE } });
      await openTestPage(release.context, url);
      const filtered = await release.worker.evaluate(
        (pattern) => chrome.tabs.query({ url: pattern }),
        'http://127.0.0.1/*',
      );
      const all = await release.worker.evaluate(() => chrome.tabs.query({}));
      const tabId = all[0]?.id;
      if (tabId === undefined) throw new Error('no tab');
      const panel = await openPanel(release.context, release.extensionId, tabId);
      releaseResult = {
        tabsQueryWithUrl: filtered.map((t) => t.url ?? null),
        tabsQueryAll: all.map((t) => ({ id: t.id, url: t.url ?? null })),
        inject: await inject(panel, false),
        tabUrl: await tabUrl(panel),
        // Without the URL, the panel shows no "Page:" line.
        pageLine: await panel.getByText(/^Page: /).count(),
      };
    } finally {
      await release.context.close();
    }

    // (c) the release check of the build (src/extension/release.ts) over both real builds.
    const releaseBuild = bundle(RELEASE_BUILD_DIR);
    const e2eBuild = bundle(E2E_BUILD_DIR);
    const check = {
      release: checkReleaseBundle(releaseBuild.manifest, releaseBuild.files),
      e2e: checkReleaseBundle(e2eBuild.manifest, e2eBuild.files),
    };
    record('S3', { e2e: e2eResult, release: releaseResult, check });

    expect(e2eResult['tabsQuery']).toEqual(
      expect.arrayContaining([`${HOST_A}/spike.html`, `${HOST_B}/spike.html`]),
    );
    expect(e2eResult['injectPortA']).toMatchObject({ ok: true });
    expect(e2eResult['injectPortB']).toMatchObject({ ok: true });
    expect(releaseResult['inject']).toMatchObject({ ok: false });
    expect(releaseResult['pageLine']).toBe(0);
    expect(check.release).toEqual([]);
    expect(check.e2e).toEqual(
      expect.arrayContaining([
        'the manifest has host_permissions: ["http://127.0.0.1/*"]',
        'the name is "A11y Ghost Hunt (e2e)"',
      ]),
    );
  });

  test('S4: same-origin and cross-origin frames, open and closed shadow roots', async () => {
    const { context, worker, extensionId } = await launchWithExtension(E2E_DIR, {
      channel: 'chromium',
    });
    try {
      if (worker === null || extensionId === null) throw new Error('the extension did not load');
      const url = `${HOST_A}/frames.html`;
      await servePages(context, {
        [url]: { body: FRAMES_PAGE },
        [`${HOST_A}/frame.html`]: { body: FRAME_DOC },
        [`${CROSS}/frame.html`]: { body: FRAME_DOC },
      });
      const { page } = await openTestPage(context, url);
      await expect.poll(() => page.frames().length).toBe(3);
      const panel = await openPanel(context, extensionId, await tabIdOf(worker, url));

      const allFrames = await inject(panel, true);
      const topOnly = allFrames.ok ? null : await inject(panel, false);
      const started = Date.now();
      const result = await haunt(panel);
      const wallMs = Date.now() - started;
      const imageAlt = targetsOf(result.violations, 'image-alt');
      const frameTested = targetsOf(result.incomplete, 'frame-tested');
      record('S4', {
        allFrames,
        topOnly,
        resultType: result.type,
        error: result.message ?? null,
        imageAltTargets: imageAlt,
        frameTestedTargets: frameTested,
        incompleteRuleIds: result.incomplete.map((r) => r.id),
        axeMs: result.ms,
        wallMs,
      });

      expect(result.type).toBe('result');
      expect(imageAlt).toEqual(
        expect.arrayContaining([['#same', '#in-frame'], [['#open-host', '#in-open']]]),
      );
      expect(JSON.stringify(imageAlt)).not.toContain('in-closed');
      expect(frameTested).toEqual([['#cross']]);
      expect(wallMs).toBeLessThan(30_000);
    } finally {
      await context.close();
    }
  });

  // The Chrome Web Store is not in this list: in the cloud sandbox, navigating a tab to a local
  // stand-in for chromewebstore.google.com closed the whole browser (docs/EXTENSION_LOG.md, S5).
  test('S5 (extra): what the browser says for its own pages, about:blank and a PDF', async () => {
    const results: Record<string, Record<string, unknown>> = {};
    // The e2e build, and a spike-only copy with <all_urls>, which tells a page the browser keeps
    // extensions off from a page the build has no permission for.
    for (const [label, dir] of [
      ['e2e', E2E_DIR],
      ['allUrls', ALL_URLS_DIR],
    ] as const) {
      const { context, worker, extensionId } = await launchWithExtension(dir, {
        channel: 'chromium',
      });
      try {
        if (worker === null || extensionId === null) throw new Error('the extension did not load');
        await servePages(context, {
          [`${HOST_A}/spike.html`]: { body: SIMPLE_PAGE },
          [`${HOST_A}/file.pdf`]: { body: PDF, contentType: 'application/pdf' },
        });
        // A tab keeps its id when it navigates, so the id is read on the test host first.
        const { page } = await openTestPage(context, `${HOST_A}/spike.html`);
        const panel = await openPanel(
          context,
          extensionId,
          await tabIdOf(worker, `${HOST_A}/spike.html`),
        );
        const cases: Record<string, unknown> = {};
        for (const target of ['chrome://version/', 'about:blank', `${HOST_A}/file.pdf`]) {
          const navigation = await page.goto(target).then(
            () => 'loaded',
            (e: unknown) =>
              `failed: ${(e instanceof Error ? e.message : String(e)).split('\n')[0]}`,
          );
          const contentType = await page.evaluate(() => document.contentType).catch(() => null);
          cases[target] = { navigation, contentType, inject: await inject(panel, false) };
        }
        results[label] = cases;
      } finally {
        await context.close();
      }
    }
    record('S5', results);

    for (const label of ['e2e', 'allUrls']) {
      expect(results[label]?.['chrome://version/']).toMatchObject({
        inject: { ok: false, message: 'Cannot access a chrome:// URL' },
      });
    }
  });

  test('S6 (extra): a Blob download from the panel page opened as a tab', async () => {
    const { context, extensionId } = await launchWithExtension(E2E_DIR, { channel: 'chromium' });
    try {
      if (extensionId === null) throw new Error('the extension did not load');
      const panel = await openExtensionPage(context, extensionId, 'panel.html?tab=1');
      const [download] = await Promise.all([
        panel.waitForEvent('download'),
        panel.evaluate(() => {
          const link = document.createElement('a');
          link.href = URL.createObjectURL(
            new Blob(['{"spike":true}\n'], { type: 'application/json' }),
          );
          link.download = 'ghost-hunt-spike.json';
          document.body.append(link);
          link.click();
          link.remove();
        }),
      ]);
      const file = await download.path();
      const content = readFileSync(file, 'utf8');
      record('S6', {
        suggestedFilename: download.suggestedFilename(),
        url: download.url().replace(/[0-9a-f-]{36}$/, '<uuid>'),
        content,
      });
      expect(download.suggestedFilename()).toBe('ghost-hunt-spike.json');
      expect(content).toBe('{"spike":true}\n');
    } finally {
      await context.close();
    }
  });

  test('S7 (extra): the content script sees the port close when the panel page closes', async () => {
    const { context, worker, extensionId } = await launchWithExtension(E2E_DIR, {
      channel: 'chromium',
    });
    try {
      if (worker === null || extensionId === null) throw new Error('the extension did not load');
      const url = `${HOST_A}/spike.html`;
      await servePages(context, { [url]: { body: SIMPLE_PAGE } });
      const { page } = await openTestPage(context, url);
      const tabId = await tabIdOf(worker, url);
      const hasOverlay = (): Promise<boolean> =>
        page.evaluate(() => document.querySelector('ghost-hunt-overlay') !== null);

      // The probe removes its Overlay host in port.onDisconnect.
      const panel = await openPanel(context, extensionId, tabId);
      await inject(panel, true);
      await haunt(panel);
      const overlayWhileOpen = await hasOverlay();
      const closedAt = Date.now();
      await panel.close();
      await expect.poll(hasOverlay, { timeout: 5_000 }).toBe(false);
      const removedAfterMs = Date.now() - closedAt;

      // The other way round: the page is replaced, and the panel's port disconnects.
      const second = await openPanel(context, extensionId, tabId);
      await inject(second, true);
      await haunt(second);
      const beforeReload = await disconnects(second);
      await page.reload();
      await loaded(page);
      await expect.poll(() => disconnects(second), { timeout: 5_000 }).toBe(beforeReload + 1);

      record('S7', {
        overlayWhileOpen,
        overlayRemovedAfterPanelClosedMs: removedAfterMs,
        panelDisconnectsAfterReload: await disconnects(second),
      });
      expect(overlayWhileOpen).toBe(true);
    } finally {
      await context.close();
    }
  });
});
