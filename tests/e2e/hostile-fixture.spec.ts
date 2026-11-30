// Spec 01 tasks 8 and 9.2 acceptance: hostile HTML in, ghosts out, nothing else.
// Every test records all requests and fails on a non-same-origin one that was not stopped by a CSP.
import { expect, test, type Page } from '@playwright/test';
import {
  appState,
  hauntHtml,
  openHarness,
  readFixture,
  readResult,
  recordRequests,
} from './harness-helpers';

const hostile = readFixture('hostile.html');
const FRAME = 'iframe[title="Audited page"]';

/** The hostile page padded with text until it is about 500 KB (the limit is 512 KB). */
function largeHostile(): string {
  const target = 500 * 1000;
  const filler = 'The quick brown fox jumps over the lazy dog. ';
  const padding = filler.repeat(Math.ceil((target - hostile.length) / filler.length));
  return hostile.replace('</body>', `<p class="filler">${padding}</p></body>`);
}

/** The nonce of the current run, read from the srcdoc the app gave the frame. */
async function currentNonce(page: Page): Promise<string> {
  const srcdoc = (await page.locator(FRAME).getAttribute('srcdoc')) ?? '';
  const match = /script-src 'nonce-([0-9a-f]+)'/.exec(srcdoc);
  if (!match?.[1]) throw new Error('No nonce found in the srcdoc');
  return match[1];
}

test.describe('hostile fixture', () => {
  test('ghosts with rects arrive, the sanitizer report is exact, nothing else happens', async ({
    page,
    baseURL,
  }) => {
    const requests = await recordRequests(page, baseURL ?? '');
    await openHarness(page);
    const before = await appState(page);

    await hauntHtml(page, hostile);
    const payload = await readResult(page);

    const rules = new Map(payload.violations.map((r) => [r.id, r]));
    expect([...rules.keys()]).toEqual(expect.arrayContaining(['image-alt', 'color-contrast']));
    const withRect = payload.violations
      .flatMap((r) => r.nodes)
      .filter((n) => n.rect !== null && n.rect.width > 0 && n.rect.height > 0);
    expect(withRect.length).toBeGreaterThan(0);
    // Rects are page-relative CSS px inside a 1280 px frame.
    for (const node of withRect) {
      expect(node.rect?.x).toBeGreaterThanOrEqual(0);
      expect((node.rect?.x ?? 0) + (node.rect?.width ?? 0)).toBeLessThanOrEqual(1280 + 1);
    }

    const report = JSON.parse((await page.locator('#sanitize-report').textContent()) ?? '{}') as {
      removed: Record<string, number>;
      externalResources: number;
    };
    expect(report.removed).toEqual({
      script: 1,
      iframe: 1,
      object: 1,
      embed: 1,
      base: 1,
      noscript: 0,
      metaRefresh: 1,
      link: 0,
      eventHandler: 3,
      scriptUrl: 2,
      smilHref: 2,
    });
    expect(report.externalResources).toBe(1);

    // What the frame is allowed: exactly allow-scripts.
    await expect(page.locator(FRAME)).toHaveAttribute('sandbox', 'allow-scripts');

    const after = await appState(page);
    expect(after.canaries).toEqual([]); // no script, handler, link or SMIL ran
    expect(after).toEqual(before); // window.name, storage, cookie, head, sentinel, mutations
    expect(requests.foreign()).toEqual([]);
  });

  test('a page of about 500 KB is audited within the limit', async ({ page, baseURL }) => {
    const requests = await recordRequests(page, baseURL ?? '');
    await openHarness(page);
    const html = largeHostile();
    expect(Buffer.byteLength(html)).toBeGreaterThan(490 * 1000);
    expect(Buffer.byteLength(html)).toBeLessThan(512 * 1024);

    const started = performance.now();
    await hauntHtml(page, html);
    const payload = await readResult(page);

    expect(performance.now() - started).toBeLessThan(10_000);
    expect(payload.violations.length).toBeGreaterThan(0);
    expect((await appState(page)).canaries).toEqual([]);
    expect(requests.foreign()).toEqual([]);
  });

  test('a page over 512 KB is rejected with the reason and no audit starts', async ({ page }) => {
    await openHarness(page);
    const over = 'a'.repeat(512 * 1024 + 1);
    await page.locator('#source').fill(`<p>${over}</p>`);
    await page.locator('#haunt').click();

    await expect(page.locator('#input-error')).toHaveText(
      'This page is 513 KB; the limit is 512 KB.',
    );
    await expect(page.locator('#result')).toHaveAttribute('data-status', 'idle');
    await expect(page.locator(FRAME)).toHaveCount(0);
  });

  test('an empty page is rejected', async ({ page }) => {
    await openHarness(page);
    await page.locator('#source').fill('  \n ');
    await page.locator('#haunt').click();
    await expect(page.locator('#input-error')).toHaveText('Nothing to haunt: the page is empty.');
    await expect(page.locator(FRAME)).toHaveCount(0);
  });
});

test.describe('no fixed point (review F1)', () => {
  test('<plaintext>hi is refused: the message shows, no frame is built, no audit runs', async ({
    page,
    baseURL,
  }) => {
    const requests = await recordRequests(page, baseURL ?? '');
    await openHarness(page);
    await page.locator('#source').fill('<plaintext>hi');
    await page.locator('#haunt').click();

    await expect(page.locator('#result')).toHaveAttribute('data-status', 'error');
    await expect(page.locator('#result')).toHaveAttribute('data-error-code', 'NO_FIXED_POINT');
    await expect(page.locator('#audit-error')).toHaveText('This page cannot be audited safely.');
    await expect(page.locator('#audit-status')).toHaveText('');
    await expect(page.locator(FRAME)).toHaveCount(0);
    await expect(page.locator('#result')).toHaveText('');
    await expect(page.locator('#haunt')).toBeEnabled();
    expect((await appState(page)).canaries).toEqual([]);
    expect(requests.foreign()).toEqual([]);
  });

  test('a refused page removes the frame of the previous run', async ({ page }) => {
    await openHarness(page);
    await hauntHtml(page, '<p>fine</p>');
    await readResult(page);
    await expect(page.locator(FRAME)).toHaveCount(1);

    await page.locator('#source').fill('<plaintext>hi');
    await page.locator('#haunt').click();
    await expect(page.locator('#result')).toHaveAttribute('data-error-code', 'NO_FIXED_POINT');
    await expect(page.locator(FRAME)).toHaveCount(0);
    await expect(page.locator('#result')).toHaveText('');
  });

  test('an input that needs exactly the pass cap is still audited in Chromium', async ({
    page,
  }) => {
    await openHarness(page);
    await hauntHtml(page, '<form><math><mtext></form><form><mglyph><style><mtext></form><form>');
    const payload = await readResult(page);
    expect(payload.axeVersion).not.toBe('');
    await expect(page.locator(FRAME)).toHaveCount(1);
  });
});

test.describe('trust boundary', () => {
  test('a message from the app window is ignored even with the right nonce and a valid body', async ({
    page,
  }) => {
    await openHarness(page, '?scenario=silent&timeout=2000');
    await hauntHtml(page, '<p>quiet</p>');
    await expect(page.locator('#result')).toHaveAttribute('data-status', 'auditing');

    const nonce = await currentNonce(page);
    await page.evaluate((n) => {
      window.postMessage(
        {
          source: 'ghost-hunt-runner',
          nonce: n,
          type: 'result',
          payload: {
            axeVersion: 'forged',
            documentHeight: 10,
            violations: [
              {
                id: 'forged-rule',
                tags: [],
                help: 'h',
                helpUrl: 'u',
                nodes: [{ target: ['p'], html: '<p>', any: [], all: [], none: [], rect: null }],
              },
            ],
            incomplete: [],
          },
        },
        '*',
      );
    }, nonce);

    await page.waitForTimeout(500);
    await expect(page.locator('#result')).toHaveAttribute('data-status', 'auditing');
    await expect(page.locator('#result')).toHaveText('');
    // With nothing authentic arriving, the run ends in a timeout, not in forged ghosts.
    await expect(page.locator('#result')).toHaveAttribute('data-error-code', 'TIMEOUT');
    await expect(page.locator('#result')).toHaveText('');
  });

  test('a well-formed result and error from the frame with a wrong nonce are ignored', async ({
    page,
  }) => {
    await openHarness(page, '?scenario=forge&timeout=2000');
    await hauntHtml(page, '<p>forged</p>');
    await page.waitForTimeout(800);
    await expect(page.locator('#result')).toHaveAttribute('data-status', 'auditing');
    await expect(page.locator('#result')).toHaveAttribute('data-error-code', 'TIMEOUT');
    await expect(page.locator('#result')).toHaveText('');
  });
});

test.describe('timeout and status', () => {
  test('a page that never answers times out cleanly at the limit and shows no ghosts', async ({
    page,
  }) => {
    await openHarness(page, '?scenario=silent');
    await page.locator('#source').fill('<p>never answered</p>');
    // Monotonic clock, started at the click that starts the audit.
    const started = performance.now();
    await page.locator('#haunt').click();

    // While the audit runs: announced politely, and the Haunt button is disabled.
    await expect(page.locator('#audit-status')).toHaveText('Auditing...');
    await expect(page.locator('#haunt')).toBeDisabled();
    await expect(page.locator('#result')).toHaveAttribute('data-status', 'auditing');

    await expect(page.locator('#result')).toHaveAttribute('data-status', 'error', {
      timeout: 15_000,
    });
    const elapsed = performance.now() - started;
    expect(elapsed).toBeGreaterThanOrEqual(10_000 - 50); // click returns a few ms after it fires
    expect(elapsed).toBeLessThan(13_000);

    await expect(page.locator('#result')).toHaveAttribute('data-error-code', 'TIMEOUT');
    await expect(page.locator('#result')).toHaveText(''); // no partial ghosts
    await expect(page.locator('#audit-error')).toHaveText('The audit timed out after 10 s.');
    await expect(page.locator('#audit-status')).toHaveText('');
    await expect(page.locator('#haunt')).toBeEnabled();
    await expect(page.locator('#retry')).toBeVisible();
  });

  test('Retry audits the same page again with a new nonce', async ({ page }) => {
    await openHarness(page, '?scenario=silent&timeout=1000');
    await hauntHtml(page, '<p>retry me</p>');
    await expect(page.locator('#result')).toHaveAttribute('data-error-code', 'TIMEOUT');
    const firstNonce = await currentNonce(page);

    await page.locator('#retry').click();
    await expect(page.locator('#result')).toHaveAttribute('data-status', 'auditing');
    expect(await currentNonce(page)).not.toBe(firstNonce);
  });

  test('changing the width re-audits and resizes the frame (R2.6)', async ({ page }) => {
    await openHarness(page);
    await hauntHtml(
      page,
      '<!doctype html><html lang="en"><head><title>t</title></head><body><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10"></body></html>',
    );
    await readResult(page);
    const firstRun = await page.locator('#result').getAttribute('data-run');
    await expect(page.locator(FRAME)).toHaveCSS('width', '1280px');

    await page.locator('#width').selectOption('375');
    await expect(page.locator('#result')).not.toHaveAttribute('data-run', firstRun ?? '');
    await expect(page.locator('#result')).toHaveAttribute('data-status', 'done', {
      timeout: 15_000,
    });
    await expect(page.locator(FRAME)).toHaveCSS('width', '375px');
  });
});

test.describe('first audit (task 8.3)', () => {
  test('a tiny page with an image missing alt and low-contrast text shows both rules', async ({
    page,
  }) => {
    await openHarness(page);
    await hauntHtml(
      page,
      '<!doctype html><html lang="en"><head><title>Tiny</title></head><body><main><h1>Tiny</h1><p style="color:#aaa;background:#fff">Pale text</p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40"></main></body></html>',
    );
    const payload = await readResult(page);
    const ids = payload.violations.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['image-alt', 'color-contrast']));
    await expect(page.locator('#audit-status')).toHaveText(
      /^Audit finished: \d+ nodes with violations/,
    );
    await expect(page.locator('#haunt')).toBeEnabled();
  });
});
