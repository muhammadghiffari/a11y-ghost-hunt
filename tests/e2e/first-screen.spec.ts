import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { INTRO_MS } from '../../src/ui/state/intro';
import { APP_PATH, animationsSettled, waitForLedger } from './app-helpers';

// Validates: Requirements 1.4, 5.1, 5.3, 6.1, 6.2 (spec 04) for the first screen's art: the
// images load under the production base path, the hero text stays on the full-strength scrim
// (art.css; the contrast proof is tests/ui/art.test.ts), no art covers text, and the one-time
// intro runs once and never under reduced motion.

const BASE = '/a11y-ghost-hunt/';
const SCREENSHOT_DIR = new URL('../../docs/media/', import.meta.url).pathname;
const ART = ['hero-night.webp', 'hero-ghost.webp', 'candle.webp', 'cobweb-corner.webp'] as const;

async function open(page: Page, width: number, height = 900): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(APP_PATH);
  await expect(page.locator('main#main')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Waits until the one-time intro is over (Hero.tsx removes the class after INTRO_MS). */
async function introDone(page: Page): Promise<void> {
  await expect(page.locator('.hero')).not.toHaveClass(/hero--intro/, { timeout: 5_000 });
}

interface Box {
  name: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Boxes of the hero's text, the backdrop, the ghost and the candle, in page coordinates. */
function heroBoxes(page: Page): Promise<{
  text: Box[];
  backdrop: Box;
  art: Box[];
  scrimEnd: string;
}> {
  return page.evaluate(() => {
    const box = (el: Element, name: string) => {
      const r = el.getBoundingClientRect();
      return {
        name,
        left: r.left + scrollX,
        right: r.right + scrollX,
        top: r.top + scrollY,
        bottom: r.bottom + scrollY,
      };
    };
    const hero = document.querySelector('.hero');
    const backdrop = document.querySelector('.hero__backdrop');
    if (hero === null || backdrop === null) throw new Error('no hero');
    // Text boxes are measured on the text itself (a Range), not the block, so a wide column
    // whose words end early is not counted as text where there is none.
    const text = [...hero.querySelectorAll('h1, p')].flatMap((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return [...range.getClientRects()].map((r) => ({
        name: `${el.tagName.toLowerCase()}.${el.className}`,
        left: r.left + scrollX,
        right: r.right + scrollX,
        top: r.top + scrollY,
        bottom: r.bottom + scrollY,
      }));
    });
    const art = [...hero.querySelectorAll('.hero-art__spirit, .first-run__candle')]
      .filter((el) => getComputedStyle(el).display !== 'none')
      .map((el) => box(el, el.className));
    return {
      text,
      backdrop: box(backdrop, 'backdrop'),
      art,
      scrimEnd: getComputedStyle(hero).getPropertyValue('--hero-scrim-end').trim(),
    };
  });
}

const overlaps = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test.describe('first-screen art', () => {
  test('every image loads under the production base path', async ({ page }) => {
    const responses: { url: string; status: number }[] = [];
    page.on('response', (response) => {
      if (response.url().includes('/art/')) {
        responses.push({ url: new URL(response.url()).pathname, status: response.status() });
      }
    });
    await open(page, 1280);
    await introDone(page);
    await expect.poll(() => responses.length).toBeGreaterThanOrEqual(ART.length);
    for (const name of ART) {
      expect(responses, name).toContainEqual({ url: `${BASE}art/${name}`, status: 200 });
    }
    // Every image the CSS names resolves under the base, never at the site root.
    const urls = await page.evaluate(() =>
      [
        ['.hero__backdrop', null],
        ['.hero-art__ghost', null],
        ['.first-run__candle', null],
        ['.site-footer', '::after'],
      ].map(([selector, pseudo]) => {
        const el = document.querySelector(selector ?? '');
        return el === null ? 'missing' : getComputedStyle(el, pseudo).backgroundImage;
      }),
    );
    for (const value of urls) expect(value).toContain(`${BASE}art/`);
  });

  for (const width of [960, 1024, 1280, 1600, 1920] as const) {
    test(`at ${String(width)} px the hero text sits on the full scrim and under no art`, async ({
      page,
    }) => {
      await open(page, width);
      await introDone(page);
      const { text, backdrop, art, scrimEnd } = await heroBoxes(page);
      expect(scrimEnd).toMatch(/^\d+(\.\d+)?%$/);
      const fullScrimRight =
        backdrop.left + ((backdrop.right - backdrop.left) * parseFloat(scrimEnd)) / 100;
      expect(text.length).toBeGreaterThan(3);
      for (const t of text) {
        expect(t.right, `${t.name} ends before the scrim fades`).toBeLessThanOrEqual(
          fullScrimRight,
        );
        expect(t.top, t.name).toBeGreaterThanOrEqual(backdrop.top);
        expect(t.bottom, t.name).toBeLessThanOrEqual(backdrop.bottom);
        for (const a of art) expect(overlaps(t, a), `${t.name} under ${a.name}`).toBe(false);
      }
      // The band reaches both edges of the page without widening it.
      expect(Math.round(backdrop.left)).toBe(0);
      expect(Math.round(backdrop.right)).toBe(
        await page.evaluate(() => document.documentElement.clientWidth),
      );
    });
  }

  for (const width of [320, 375, 768] as const) {
    test(`at ${String(width)} px the scrim covers the band, no art covers text, no sideways scroll`, async ({
      page,
    }) => {
      await open(page, width);
      await introDone(page);
      const { text, backdrop, art } = await heroBoxes(page);
      expect(art.length).toBe(2); // the ghost and the candle
      for (const t of text) {
        expect(t.top, t.name).toBeGreaterThanOrEqual(backdrop.top);
        expect(t.bottom, t.name).toBeLessThanOrEqual(backdrop.bottom);
        for (const a of art) expect(overlaps(t, a), `${t.name} under ${a.name}`).toBe(false);
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test('200% zoom at 1280 px and 200% text size keep the page in one column width', async ({
    browser,
  }) => {
    // 200% browser zoom of a 1280 px window: 640 CSS px at device scale 2.
    const context = await browser.newContext({
      viewport: { width: 640, height: 450 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    await page.goto(APP_PATH);
    await expect(page.locator('h1')).toBeVisible();
    const overflow = (): Promise<number> =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await overflow()).toBeLessThanOrEqual(0);
    await context.close();

    // Text resized to 200% at 1280 px wide (WCAG 1.4.4): nothing spills sideways.
    const text = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await text.goto(APP_PATH);
    await text.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    expect(
      await text.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await text.close();
  });

  test('no layout shift while the art loads; LCP and CLS are logged (indicative only)', async ({
    page,
  }) => {
    for (const width of [375, 1280] as const) {
      await page.addInitScript(() => {
        const w = window as unknown as { __lcp: number; __cls: number };
        w.__lcp = 0;
        w.__cls = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) w.__lcp = entry.startTime;
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & {
            value: number;
            hadRecentInput: boolean;
          })[]) {
            if (!entry.hadRecentInput) w.__cls += entry.value;
          }
        }).observe({ type: 'layout-shift', buffered: true });
      });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(APP_PATH, { waitUntil: 'networkidle' });
      await introDone(page);
      const { lcp, cls } = await page.evaluate(() => {
        const w = window as unknown as { __lcp: number; __cls: number };
        return { lcp: w.__lcp, cls: w.__cls };
      });
      console.log(
        `first screen at ${String(width)} px: LCP ${lcp.toFixed(0)} ms, CLS ${cls.toFixed(4)}`,
      );
      test.info().annotations.push({
        type: `LCP and CLS at ${String(width)} px`,
        description: `${lcp.toFixed(0)} ms, ${cls.toFixed(4)}`,
      });
      expect(cls).toBeLessThan(0.1); // the "good" bar; every image has a reserved box
    }
  });
});

test.describe('one-time intro', () => {
  /** Records, from the first frame the hero exists, its title's animation and when the intro
   *  class went away. */
  async function recordIntro(page: Page): Promise<void> {
    await page.addInitScript(() => {
      const w = window as unknown as {
        __intro: {
          first: string | null;
          opacity: string | null;
          mountedAt: number;
          endedAt: number;
        };
      };
      w.__intro = { first: null, opacity: null, mountedAt: 0, endedAt: 0 };
      const tick = (): void => {
        const hero = document.querySelector('.hero');
        const title = document.querySelector('.hero__title');
        if (hero !== null && title !== null) {
          if (w.__intro.first === null) {
            const style = getComputedStyle(title);
            w.__intro.first = style.animationName;
            w.__intro.opacity = style.opacity;
            w.__intro.mountedAt = performance.now();
          }
          if (!hero.classList.contains('hero--intro')) {
            w.__intro.endedAt = performance.now();
            return;
          }
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  const intro = (page: Page) =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            __intro: {
              first: string | null;
              opacity: string | null;
              mountedAt: number;
              endedAt: number;
            };
          }
        ).__intro,
    );

  test('plays once, under a second, and the ghost bob waits for it', async ({ page }) => {
    await recordIntro(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_PATH);
    await introDone(page);
    const record = await intro(page);
    expect(record.first).toBe('hero-rise');
    expect(record.endedAt - record.mountedAt).toBeGreaterThanOrEqual(900);

    // Over: no intro animation left, the bob runs, the title is at rest.
    const after = await page.evaluate(() => ({
      title: getComputedStyle(document.querySelector('.hero__title') as Element).animationName,
      spirit: getComputedStyle(document.querySelector('.hero-art__spirit') as Element)
        .animationName,
      bob: getComputedStyle(document.querySelector('.hero-art__ghost') as Element)
        .animationPlayState,
      opacity: getComputedStyle(document.querySelector('.hero__title') as Element).opacity,
    }));
    expect(after).toEqual({ title: 'none', spirit: 'none', bob: 'running', opacity: '1' });

    // Turning motion off and on again does not replay it.
    const toggle = page.getByRole('button', { name: 'Reduce motion' });
    await toggle.click();
    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'full');
    await expect(page.locator('.hero')).not.toHaveClass(/hero--intro/);
    expect(
      await page.evaluate(
        () => getComputedStyle(document.querySelector('.hero__title') as Element).animationName,
      ),
    ).toBe('none');
  });

  test('a Haunt during the intro ends it at once, so it never shares the screen with the results (issue 4)', async ({
    page,
  }) => {
    await page.addInitScript((introMs) => {
      // The app only, never the audited page in its frame.
      if (window.top !== window) return;
      // Hold back the intro's own end (Hero.tsx sets one INTRO_MS timer), so only the Haunt can
      // end it; every other timer runs as usual.
      const realSetTimeout = window.setTimeout.bind(window);
      window.setTimeout = ((handler: TimerHandler, timeout?: number, ...rest: unknown[]) =>
        timeout === introMs
          ? 0
          : realSetTimeout(handler, timeout, ...rest)) as unknown as typeof window.setTimeout;
      const w = window as unknown as {
        __intro: { clickedAt: number; endedAt: number; together: number; frames: number };
      };
      w.__intro = { clickedAt: 0, endedAt: 0, together: 0, frames: 0 };
      document.addEventListener(
        'click',
        () => {
          if (w.__intro.clickedAt === 0) w.__intro.clickedAt = performance.now();
        },
        true,
      );
      const tick = (): void => {
        const hero = document.querySelector('.hero');
        const intro = hero?.classList.contains('hero--intro') ?? false;
        if (hero !== null && !intro && w.__intro.endedAt === 0) {
          w.__intro.endedAt = performance.now();
        }
        // Frames where the intro and any part of the results (meter, rows) are on the page.
        if (intro && document.querySelector('.haunt-meter, .ledger__list') !== null) {
          w.__intro.together += 1;
        }
        w.__intro.frames += 1;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, INTRO_MS);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_PATH);
    await expect(page.locator('.hero')).toHaveClass(/hero--intro/);
    await page.getByRole('button', { name: 'Haunt the Cursed Bakery', exact: true }).click();
    // Ended by the Haunt: the timer that would end it is held back.
    await expect(page.locator('.hero')).not.toHaveClass(/hero--intro/);
    await waitForLedger(page);
    const record = await page.evaluate(
      () =>
        (
          window as unknown as {
            __intro: { clickedAt: number; endedAt: number; together: number; frames: number };
          }
        ).__intro,
    );
    expect(record.clickedAt).toBeGreaterThan(0);
    expect(record.endedAt).toBeGreaterThanOrEqual(record.clickedAt);
    expect(record.endedAt - record.clickedAt).toBeLessThan(250); // a frame or two, not INTRO_MS
    expect(record.frames).toBeGreaterThan(0);
    expect(record.together).toBe(0);
    // No intro animation is left on the title, and the ghost no longer bobs: from the first Haunt
    // the moving layers are the fog and the results reveal.
    const after = await page.evaluate(() => ({
      title: getComputedStyle(document.querySelector('.hero__title') as Element).animationName,
      bob: getComputedStyle(document.querySelector('.hero-art__ghost') as Element).animationName,
    }));
    expect(after).toEqual({ title: 'none', bob: 'none' });
  });

  test('under reduced motion the final state shows at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await recordIntro(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_PATH);
    await introDone(page);
    const record = await intro(page);
    expect(record.first).toBe('none');
    expect(record.opacity).toBe('1');
  });

  test('with the in-app toggle on, the intro does not run either', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('ghost-hunt-motion', 'reduced');
      } catch {
        /* storage blocked: nothing to set */
      }
    });
    await recordIntro(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_PATH);
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
    await introDone(page);
    const record = await intro(page);
    expect(record.first).toBe('none');
    expect(record.opacity).toBe('1');
  });
});

test.describe('first-screen screenshots', () => {
  test.skip(process.env['SAVE_SCREENSHOTS'] !== '1', 'set SAVE_SCREENSHOTS=1 to write docs/media');

  for (const width of [375, 768, 1280] as const) {
    test(`first run, after one Haunt and reduced motion at ${String(width)} px`, async ({
      page,
    }) => {
      mkdirSync(SCREENSHOT_DIR, { recursive: true });
      await open(page, width);
      await introDone(page);
      await page.screenshot({
        path: `${SCREENSHOT_DIR}first-run-${String(width)}.png`,
        fullPage: true,
        animations: 'disabled',
      });

      await page.getByRole('button', { name: 'Haunt the Cursed Bakery', exact: true }).click();
      await waitForLedger(page);
      // A full-page capture does not paint the sandboxed iframe (the audited page came out
      // white, and a clipped capture stopped above the Haunted Page). So the Haunted Page is
      // scrolled to the top of the viewport and the viewport is captured, which composites the
      // frame like the screen does.
      await page.locator('#haunted-page').evaluate((el) => {
        scrollTo(0, el.getBoundingClientRect().top + scrollY - 16);
      });
      await page.mouse.move(0, 0);
      await animationsSettled(page);
      await page.screenshot({
        path: `${SCREENSHOT_DIR}after-haunt-${String(width)}.png`,
        animations: 'disabled',
      });

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.reload();
      await expect(page.locator('main#main')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: `${SCREENSHOT_DIR}reduced-motion-${String(width)}.png`,
        fullPage: true,
      });
    });
  }

  test('200% zoom at 1280 px', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 640, height: 450 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    await page.goto(APP_PATH);
    await expect(page.locator('main#main')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await introDone(page);
    await page.screenshot({
      path: `${SCREENSHOT_DIR}zoom-200-1280.png`,
      fullPage: true,
      clip: { x: 0, y: 0, width: 640, height: 1400 },
      animations: 'disabled',
    });
    await context.close();
  });
});
