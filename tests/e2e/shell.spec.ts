import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';
import { AXE_TAGS } from '../../src/core/constants';
import { animationsSettled } from './app-helpers';
import { recordRequests } from './harness-helpers';

// Must match BASE in playwright.config.ts (the production base path).
const APP = '/a11y-ghost-hunt/app/';
const WIDTHS = [375, 768, 1280] as const;
const SCREENSHOT_DIR = new URL('../../docs/media/', import.meta.url).pathname;

async function open(page: Page, width: number, height = 900): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(APP);
  await expect(page.locator('main#main')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function axeViolations(page: Page): Promise<string[]> {
  // The steady state: a Ledger row that is still fading in has a lower contrast for a moment.
  await animationsSettled(page);
  await page.addScriptTag({ content: axe.source });
  const results = await page.evaluate(
    async (tags) => {
      const run = (
        window as unknown as {
          axe: {
            run: (
              context: Document,
              options: unknown,
            ) => Promise<{
              violations: { id: string; impact: string | null; nodes: { target: unknown }[] }[];
            }>;
          };
        }
      ).axe.run;
      // The audited frame holds the user's page, not the app, so its content is left out
      // (spec 04 R7.1); the frame element itself is still checked.
      return run(document, { runOnly: { type: 'tag', values: tags }, iframes: false });
    },
    [...AXE_TAGS],
  );
  return results.violations.map(
    (v) => `${v.id} (${String(v.impact)}): ${JSON.stringify(v.nodes.map((n) => n.target))}`,
  );
}

for (const width of WIDTHS) {
  test.describe(`shell at ${String(width)} px`, () => {
    test('axe reports no violations: first run, after an input error, after a Haunt', async ({
      page,
    }) => {
      await open(page, width);
      expect(await axeViolations(page)).toEqual([]);

      await page.getByRole('button', { name: 'Haunt', exact: true }).click();
      await expect(page.locator('#paste-input')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator('#paste-error')).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);

      await page
        .locator('#paste-input')
        .fill('<p onclick="x()">hi</p><img src="https://a.test/x.png">');
      await page.getByRole('button', { name: 'Haunt', exact: true }).click();
      await expect(page.getByRole('complementary', { name: 'Notices' })).toBeVisible();
      // A Haunt now audits the page: scan once the Haunted Page and the Ledger list ghosts.
      await expect(page.locator('#audit-status')).toContainText('Audit finished');
      await expect(
        page.getByRole('list', { name: 'Ghosts' }).getByRole('listitem'),
      ).not.toHaveCount(0);
      await expect(page.locator('iframe[title="Audited page"]')).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });

    test('has no horizontal scroll and every interactive element is large enough', async ({
      page,
    }) => {
      await open(page, width);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);

      const sizes = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>('a, button, select, textarea, input, summary'),
        ].map((el) => {
          const isRadio = el instanceof HTMLInputElement && el.type === 'radio';
          // A visually hidden input (the file input) is operated through its label, so the
          // label is both its box and its target.
          const hiddenInput =
            el instanceof HTMLInputElement && el.classList.contains('visually-hidden');
          const label = hiddenInput ? (el.labels?.[0] ?? null) : null;
          const box = (label ?? el).getBoundingClientRect();
          const target = isRadio ? (el.closest('label') ?? el) : (label ?? el);
          const t = target.getBoundingClientRect();
          return {
            name: `${el.tagName.toLowerCase()}#${el.id || el.textContent?.trim().slice(0, 20) || ''}`,
            w: Math.round(box.width),
            h: Math.round(box.height),
            tw: Math.round(t.width),
            th: Math.round(t.height),
            primary: el.classList.contains('button') || isRadio || hiddenInput,
          };
        }),
      );
      expect(sizes.length).toBeGreaterThan(8);
      for (const s of sizes) {
        expect(s.w, s.name).toBeGreaterThanOrEqual(24);
        expect(s.h, s.name).toBeGreaterThanOrEqual(24);
        if (s.primary) {
          expect(s.th, `${s.name} target height`).toBeGreaterThanOrEqual(44);
          expect(s.tw, `${s.name} target width`).toBeGreaterThanOrEqual(44);
        }
      }
    });

    test('saves a screenshot when SAVE_SCREENSHOTS=1', async ({ page }) => {
      test.skip(
        process.env['SAVE_SCREENSHOTS'] !== '1',
        'set SAVE_SCREENSHOTS=1 to write docs/media',
      );
      await open(page, width);
      mkdirSync(SCREENSHOT_DIR, { recursive: true });
      await page.screenshot({
        path: `${SCREENSHOT_DIR}shell-${String(width)}.png`,
        fullPage: true,
        // The first screen has a one-time intro; capture its final state, not a frame of it.
        animations: 'disabled',
      });
    });
  });
}

test.describe('shell structure and focus', () => {
  test('landmarks, one h1, skip link first and visible on focus, 3px ring with 3px offset', async ({
    page,
  }) => {
    await open(page, 1280);
    await expect(page).toHaveTitle(/A11y Ghost Hunt/);
    expect(await page.locator('html').getAttribute('lang')).toBe('en');
    await expect(page.locator('h1')).toHaveCount(1);
    for (const role of ['banner', 'navigation', 'main', 'contentinfo'] as const) {
      await expect(page.getByRole(role)).toHaveCount(1);
    }
    await expect(page.getByRole('navigation', { name: 'On this page' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Séance Table' })).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText('processed only in your browser');

    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).toBeFocused();
    const skipBox = await skip.boundingBox();
    expect(skipBox?.y ?? -1).toBeGreaterThanOrEqual(0); // on screen once focused
    const ring = await skip.evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.outlineStyle, s.outlineWidth, s.outlineOffset];
    });
    expect(ring).toEqual(['solid', '3px', '3px']);

    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);

    // Every control gets the ring from the keyboard.
    await page.keyboard.press('Tab');
    for (let i = 0; i < 6; i += 1) {
      const outline = await page.evaluate(() => {
        const s = getComputedStyle(document.activeElement as Element);
        return [s.outlineStyle, s.outlineWidth, s.outlineOffset];
      });
      expect(outline).toEqual(['solid', '3px', '3px']);
      await page.keyboard.press('Tab');
    }
  });

  test('the nav links to every section that exists, in two header rows at most at 375 px (R1.2)', async ({
    page,
  }) => {
    const nav = page.getByRole('navigation', { name: 'On this page' });
    /** The header's visible items grouped into rows by their vertical center. */
    const headerRows = (): Promise<number> =>
      page.evaluate(() => {
        const items = document.querySelectorAll('.page-nav__link, .wordmark, .motion-toggle');
        const centers = [...items].map((el) => {
          const r = el.getBoundingClientRect();
          return r.top + r.height / 2;
        });
        const rows: number[] = [];
        for (const c of centers) if (!rows.some((row) => Math.abs(row - c) < 12)) rows.push(c);
        return rows.length;
      });
    /** Each link's text, and whether the element it points at is on the page. */
    const links = (): Promise<Array<[string, boolean]>> =>
      nav
        .getByRole('link')
        .evaluateAll((as) =>
          as.map((a) => [
            a.textContent ?? '',
            document.querySelector(a.getAttribute('href') ?? '#none') !== null,
          ]),
        );

    await open(page, 375);
    // First run: only the sections that exist yet.
    expect(await links()).toEqual([
      ['Séance Table', true],
      ['Haunted Page', true],
    ]);
    expect(await headerRows()).toBeLessThanOrEqual(2);

    await page.getByRole('button', { name: 'Haunt the Cursed Bakery', exact: true }).click();
    await expect(page.locator('#audit-status')).toContainText('Audit finished', {
      timeout: 15_000,
    });
    expect(await links()).toEqual([
      ['Séance Table', true],
      ['Haunted Page', true],
      ['Ledger', true],
      ['Exorcism', true],
    ]);
    expect(await headerRows()).toBeLessThanOrEqual(2);
    // The skip link is followed by the nav, then the toggle (R1.2), and the screen shows them in
    // the same order, row by row (R1.3).
    for (const width of [375, 1280] as const) {
      await page.setViewportSize({ width, height: 900 });
      const sequence = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            '.skip-link, .site-header a, .site-header button',
          ),
        ].map((el) => {
          const r = el.getBoundingClientRect();
          return { text: el.textContent?.trim() ?? '', y: r.top + r.height / 2, x: r.left };
        }),
      );
      expect(sequence.map((s) => s.text)).toEqual([
        'Skip to main content',
        'Séance Table',
        'Haunted Page',
        'Ledger',
        'Exorcism',
        'Reduce motion',
      ]);
      const onScreen = sequence.slice(1); // the skip link is off screen until it has focus
      const reading = [...onScreen].sort((a, b) =>
        Math.abs(a.y - b.y) < 12 ? a.x - b.x : a.y - b.y,
      );
      expect(
        reading.map((s) => s.text),
        `${String(width)} px`,
      ).toEqual(onScreen.map((s) => s.text));
    }
    await page.setViewportSize({ width: 375, height: 900 });
    await nav.getByRole('link', { name: 'Ledger' }).click();
    await expect(page).toHaveURL(/#ledger$/);
    await expect(page.getByRole('region', { name: 'Ledger' })).toBeInViewport();

    for (const width of [768, 1280] as const) {
      await page.setViewportSize({ width, height: 900 });
      expect(await headerRows(), `${String(width)} px`).toBeLessThanOrEqual(width >= 1024 ? 1 : 2);
    }
  });

  test('the self-hosted fonts load and the tokens resolve', async ({ page }) => {
    await open(page, 1280);
    const faces = await page.evaluate(() =>
      [...document.fonts]
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family.replace(/"/g, '')),
    );
    // Brand v2: Barlow Condensed is static, one face per weight in use (700 and 800).
    expect(faces.sort()).toEqual([
      'Barlow Condensed',
      'Barlow Condensed',
      'Geist Mono Variable',
      'Geist Variable',
    ]);
    const families = await page.evaluate(() => ({
      body: getComputedStyle(document.body).fontFamily,
      h1: getComputedStyle(document.querySelector('h1') as Element).fontFamily,
      paste: getComputedStyle(document.querySelector('#paste-input') as Element).fontFamily,
      scheme: getComputedStyle(document.documentElement).colorScheme,
    }));
    expect(families.body).toContain('Geist Variable');
    expect(families.h1).toContain('Barlow Condensed');
    expect(families.paste).toContain('Geist Mono Variable');
    expect(families.scheme).toBe('dark');
  });
});

test.describe('privacy', () => {
  test('every request is same-origin, including fonts', async ({ page, baseURL }) => {
    const log = await recordRequests(page, baseURL ?? 'http://localhost:4173');
    await open(page, 1280);
    await page.locator('#paste-input').fill('<p>hello</p>');
    await page.getByRole('button', { name: 'Haunt', exact: true }).click();
    await expect(page.getByRole('complementary', { name: 'Notices' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    expect(log.foreign()).toEqual([]);
    expect(log.cspBlocked()).toEqual([]);
    const origin = new URL(baseURL ?? 'http://localhost:4173').origin;
    for (const url of log.all()) expect(new URL(url).origin, url).toBe(origin);

    const fontUrls = log.all().filter((u) => u.endsWith('.woff2'));
    // Geist, Geist Mono, and Barlow Condensed 700 and 800 (brand v2; Newsreader is retired).
    expect(fontUrls).toHaveLength(4);
    let total = 0;
    for (const url of fontUrls) total += (await (await page.request.get(url)).body()).length;
    test.info().annotations.push({ type: 'font bytes', description: String(total) });
    console.log(`font files: ${String(fontUrls.length)}, ${String(total)} bytes`);
    expect(total).toBeLessThan(150 * 1024); // the ~150 KB target; measured, not a guess
  });
});

test.describe('motion', () => {
  const transition = (page: Page): Promise<string> =>
    page.evaluate(
      () =>
        getComputedStyle(document.querySelector('.button--primary') as Element).transitionDuration,
    );

  test('the toggle stops transitions, is remembered, and can be turned off again', async ({
    page,
  }) => {
    await open(page, 1280);
    const toggle = page.getByRole('button', { name: 'Reduce motion' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(await transition(page)).toBe('0.12s');

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
    expect(await transition(page)).toBe('0s');

    await page.reload();
    await expect(page.getByRole('button', { name: 'Reduce motion' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await transition(page)).toBe('0s');

    await page.getByRole('button', { name: 'Reduce motion' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'full');
    expect(await transition(page)).toBe('0.12s');
  });

  test('works when localStorage throws', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('blocked');
        },
      });
    });
    await open(page, 1280);
    await page.getByRole('button', { name: 'Reduce motion' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  });

  test('prefers-reduced-motion stops transitions and the toggle reports it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 1280);
    const toggle = page.getByRole('button', { name: 'Reduce motion' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
    expect(await transition(page)).toBe('0s');
    await toggle.click({ force: true }); // aria-disabled: Playwright would otherwise wait
    await expect(toggle).toHaveAttribute('aria-pressed', 'true'); // the system setting wins
    expect(await transition(page)).toBe('0s');
  });
});
