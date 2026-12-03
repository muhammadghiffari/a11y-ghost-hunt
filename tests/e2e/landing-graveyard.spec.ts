import { mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { SPECIES } from '../../src/core/constants';
import { FALLBACK_NOTES, type FallbackReason } from '../../src/landing/graveyard/gate';
import { HERO_HEADLINE } from '../../src/landing/copy';
import { animationsSettled, appAxeViolations } from './app-helpers';
import { recordRequests } from './harness-helpers';

// Round 2 of PR #16, scope B: the 3D graveyard. Headless Chromium draws WebGL with SwiftShader,
// a software renderer, so "running" here means software rendering. The section must load the
// scene only when it may (gate.ts), be fully usable by keyboard and by the ten buttons, pause,
// stop drawing when nobody can see it, survive a lost WebGL context, never capture the page
// scroll, and stay clean under axe in every state.

const LANDING = '/a11y-ghost-hunt/';
const DIR = new URL('../../docs/media/', import.meta.url).pathname;
const WORLD_CHUNK = /\/assets\/world-[\w-]+\.js$/;

async function open(page: Page, width: number, height = 900): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(LANDING);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(HERO_HEADLINE, {
    ignoreCase: true,
  });
  await page.evaluate(() => document.fonts.ready);
}

const stage = (page: Page) => page.locator('.lp-graveyard__stage');
const view = (page: Page) => page.getByRole('slider', { name: 'Direction of the 3D view' });
const spirit = (page: Page, name: string) =>
  page.getByRole('list', { name: 'The ten spirits' }).getByRole('button', { name, exact: true });

async function toGraveyard(page: Page): Promise<void> {
  await page.locator('#graveyard').scrollIntoViewIfNeeded();
}

async function running(page: Page): Promise<void> {
  await toGraveyard(page);
  await expect(stage(page)).toHaveAttribute('data-scene', 'running', { timeout: 20_000 });
}

async function fallback(page: Page, reason: FallbackReason): Promise<void> {
  await toGraveyard(page);
  await expect(stage(page)).toHaveAttribute('data-scene', 'fallback');
  await expect(stage(page)).toHaveAttribute('data-reason', reason);
  await expect(page.locator('.lp-graveyard__note')).toHaveText(FALLBACK_NOTES[reason]);
  await expect(page.locator('.lp-scene__canvas')).toHaveCount(0);
}

const frames = (page: Page): Promise<number> =>
  page.evaluate(() =>
    Number(document.querySelector('.lp-scene__canvas')?.getAttribute('data-frames') ?? 'NaN'),
  );
const drift = (page: Page): Promise<number> =>
  page.evaluate(() =>
    Number(document.querySelector('.lp-scene__canvas')?.getAttribute('data-drift') ?? 'NaN'),
  );

async function drawing(page: Page): Promise<boolean> {
  const before = await frames(page);
  await page.waitForTimeout(700);
  return (await frames(page)) > before;
}

/** WebGL contexts fail, as in a browser without WebGL. */
async function withoutWebgl(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')
      ?.value as unknown;
    if (typeof original !== 'function') return;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (this: HTMLCanvasElement, type: string, ...rest: unknown[]): unknown {
        if (/webgl/i.test(type)) return null;
        return Reflect.apply(original, this, [type, ...rest]);
      },
    });
  });
}

/** The browser asks for less data (the Save-Data client hint). */
async function withSaveData(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true },
    });
  });
}

test.describe('graveyard: when the 3D view loads (scope B.1)', () => {
  test('at 1280 px it loads near the section and draws, the canvas hidden from assistive technology', async ({
    page,
    baseURL,
  }) => {
    const log = await recordRequests(page, baseURL ?? 'http://localhost:4173');
    await open(page, 1280);
    await running(page);
    expect(log.all().some((u) => WORLD_CHUNK.test(u))).toBe(true);
    await expect(page.locator('.lp-scene__canvas')).toHaveAttribute('aria-hidden', 'true');
    await expect(view(page)).toHaveAttribute('aria-valuetext', 'Facing Faded, 0 degrees');
    expect(await drawing(page)).toBe(true);
    // The illustration stays underneath, hidden too: the ten buttons are what is read.
    await expect(page.locator('.lp-yard')).toHaveAttribute('aria-hidden', 'true');
  });

  const never: {
    name: string;
    width: number;
    reason: FallbackReason;
    setup?: (p: Page) => Promise<void>;
  }[] = [
    { name: 'below 768 px', width: 767, reason: 'narrow' },
    { name: 'at 375 px', width: 375, reason: 'narrow' },
    {
      name: 'with reduced motion',
      width: 1280,
      reason: 'reduced-motion',
      setup: (p) => p.emulateMedia({ reducedMotion: 'reduce' }),
    },
    { name: 'with Save-Data', width: 1280, reason: 'save-data', setup: withSaveData },
    { name: 'without WebGL', width: 1280, reason: 'no-webgl', setup: withoutWebgl },
  ];
  for (const c of never) {
    test(`${c.name} it never loads: the illustration shows the same ten spirits`, async ({
      page,
      baseURL,
    }) => {
      const log = await recordRequests(page, baseURL ?? 'http://localhost:4173');
      if (c.setup !== undefined) await c.setup(page);
      await open(page, c.width);
      await fallback(page, c.reason);
      await expect(page.locator('.lp-grave')).toHaveCount(10);
      await expect(page.locator('.lp-grave--selected .lp-grave__name')).toHaveText('Faded');
      await spirit(page, 'Imp').click();
      await expect(page.locator('#spirit-card h3')).toHaveText('Imp');
      await expect(page.locator('.lp-grave--selected .lp-grave__name')).toHaveText('Imp');
      await page.waitForTimeout(500);
      expect(log.all().filter((u) => WORLD_CHUNK.test(u))).toEqual([]);
      await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
    });
  }

  test('the page’s Reduce motion toggle removes a running scene and frees its canvas', async ({
    page,
  }) => {
    await open(page, 1280);
    await running(page);
    await page.getByRole('button', { name: 'Reduce motion' }).click();
    await fallback(page, 'reduced-motion');
  });

  test('paused before it could load, it waits for Play', async ({ page }) => {
    await open(page, 1280);
    await running(page);
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.setViewportSize({ width: 700, height: 900 });
    await fallback(page, 'narrow');
    await page.setViewportSize({ width: 1280, height: 900 });
    await fallback(page, 'paused');
    await page.getByRole('button', { name: 'Play' }).click();
    await running(page);
  });
});

test.describe('graveyard: controls (scope B.3, B.4)', () => {
  test('Tab reaches the view, Pause and the turn buttons, then the ten spirits, in order', async ({
    page,
  }) => {
    await open(page, 1280);
    await running(page);
    await page.locator('.lp-hero__cue').focus();
    const order: string[] = [];
    for (let i = 0; i < 14; i += 1) {
      await page.keyboard.press('Tab');
      order.push(
        await page.evaluate(() => {
          const el = document.activeElement;
          if (el === null) return '';
          return el.getAttribute('role') === 'slider' ? 'view' : (el.textContent ?? '').trim();
        }),
      );
    }
    expect(order).toEqual(['view', 'Pause', 'Turn left', 'Turn right', ...SPECIES]);
  });

  test('the view is a slider: arrows, Page Up and Down, Home and End turn it', async ({ page }) => {
    await open(page, 1280);
    await running(page);
    await view(page).focus();
    await page.keyboard.press('ArrowRight');
    await expect(view(page)).toHaveAttribute('aria-valuenow', '12');
    await expect(view(page)).toHaveAttribute(
      'aria-valuetext',
      'Between Faded and Nameless, 12 degrees',
    );
    await page.keyboard.press('PageUp');
    await expect(view(page)).toHaveAttribute('aria-valuenow', '48');
    await page.keyboard.press('ArrowLeft');
    await expect(view(page)).toHaveAttribute('aria-valuetext', 'Facing Nameless, 36 degrees');
    await page.keyboard.press('ArrowLeft');
    await expect(view(page)).toHaveAttribute(
      'aria-valuetext',
      'Between Faded and Nameless, 24 degrees',
    );
    await page.keyboard.press('End');
    await expect(view(page)).toHaveAttribute('aria-valuetext', 'Facing Wisp, 324 degrees');
    await page.keyboard.press('Home');
    await expect(view(page)).toHaveAttribute('aria-valuenow', '0');
    // The keys never scroll the page while the view has focus.
    const y = await page.evaluate(() => window.scrollY);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('PageDown');
    expect(await page.evaluate(() => window.scrollY)).toBe(y);
  });

  test('Pause and Play work from the keyboard, and paused means no frames', async ({ page }) => {
    await open(page, 1280);
    await running(page);
    expect(await drawing(page)).toBe(true);
    const pause = page.getByRole('button', { name: 'Pause' });
    await pause.focus();
    await page.keyboard.press('Space');
    await expect(stage(page)).toHaveAttribute('data-paused', 'true');
    await page.waitForTimeout(200);
    expect(await drawing(page)).toBe(false);
    // Turning while paused draws one still frame at the new angle, without motion.
    const still = await frames(page);
    await page.getByRole('button', { name: 'Turn right' }).click();
    await expect(view(page)).toHaveAttribute('aria-valuetext', 'Facing Nameless, 36 degrees');
    await expect.poll(() => frames(page)).toBeGreaterThan(still);
    expect(await drawing(page)).toBe(false);
    await page.getByRole('button', { name: 'Play' }).focus();
    await page.keyboard.press('Enter');
    await expect(stage(page)).not.toHaveAttribute('data-paused', 'true');
    expect(await drawing(page)).toBe(true);
  });

  test('the turn buttons and the spirit buttons turn the camera to a grave', async ({ page }) => {
    await open(page, 1280);
    await running(page);
    await page.getByRole('button', { name: 'Turn left' }).click();
    await expect(view(page)).toHaveAttribute('aria-valuetext', 'Facing Wisp, 324 degrees');
    await spirit(page, 'Babel').click();
    await expect(view(page)).toHaveAttribute('aria-valuetext', 'Facing Babel, 216 degrees');
    await expect(spirit(page, 'Babel')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('#spirit-card h3')).toHaveText('Babel');
  });

  test('dragging the view turns it, and a click on the grave in front chooses that spirit', async ({
    page,
  }) => {
    await open(page, 1280);
    await running(page);
    const box = await view(page).boundingBox();
    if (box === null) throw new Error('no view');
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 50, cy, { steps: 5 });
    await page.mouse.move(cx - 100, cy, { steps: 5 });
    await page.mouse.up();
    await expect(view(page)).toHaveAttribute('aria-valuenow', '35');
    // Face Nameless's grave (the selection stays Faded), then click that grave.
    await view(page).focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('PageUp');
    await expect(view(page)).toHaveAttribute('aria-valuetext', 'Facing Nameless, 36 degrees');
    await expect(page.locator('#spirit-card h3')).toHaveText('Faded');
    await page.waitForTimeout(1500); // the camera eases over about a second
    await page.mouse.click(cx, box.y + box.height * 0.72);
    await expect(page.locator('#spirit-card h3')).toHaveText('Nameless');
    await expect(spirit(page, 'Nameless')).toHaveAttribute('aria-current', 'true');
  });
});

test.describe('graveyard: robustness (scope B.2, B.5)', () => {
  test('it stops drawing off screen and in a hidden tab, and starts again', async ({ page }) => {
    await open(page, 1280);
    await running(page);
    expect(await drawing(page)).toBe(true);
    await page.locator('footer').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    expect(await drawing(page)).toBe(false);
    await toGraveyard(page);
    await expect.poll(() => drawing(page)).toBe(true);
    const hide = (state: 'hidden' | 'visible') =>
      page.evaluate((value) => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value });
        document.dispatchEvent(new Event('visibilitychange'));
      }, state);
    await hide('hidden');
    await page.waitForTimeout(300);
    expect(await drawing(page)).toBe(false);
    await hide('visible');
    await expect.poll(() => drawing(page)).toBe(true);
  });

  test('a lost WebGL context switches to the illustration and removes the canvas', async ({
    page,
  }) => {
    await open(page, 1280);
    await running(page);
    await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('.lp-scene__canvas');
      canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    });
    await fallback(page, 'context-lost');
    await spirit(page, 'Hex').click();
    await expect(page.locator('#spirit-card h3')).toHaveText('Hex');
  });

  test('the camera drifts with the scroll in view, not while paused, and the page still scrolls', async ({
    page,
  }) => {
    await open(page, 1280);
    await running(page);
    const at = async (fraction: number): Promise<void> => {
      await page.evaluate((f) => {
        const el = document.querySelector('.lp-graveyard__stage');
        if (el === null) return;
        const top = el.getBoundingClientRect().top + window.scrollY;
        window.scrollTo(0, top - window.innerHeight * f);
      }, fraction);
      await page.waitForTimeout(1200);
    };
    await at(0.7); // the stage low in the viewport
    const low = await drift(page);
    await at(0); // the stage at the top
    const high = await drift(page);
    expect(high).toBeGreaterThan(low + 0.15);
    await page.getByRole('button', { name: 'Pause' }).click();
    const paused = await drift(page);
    await at(0.7);
    expect(await drift(page)).toBe(paused);
    // A wheel over the canvas scrolls the page: native scroll is never captured.
    const box = await view(page).boundingBox();
    if (box === null) throw new Error('no view');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 400);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 200);
  });

  test('no request leaves the origin and no cookie is set while the scene runs', async ({
    page,
    baseURL,
  }) => {
    const log = await recordRequests(page, baseURL ?? 'http://localhost:4173');
    await open(page, 1280);
    await running(page);
    await spirit(page, 'Shackle').click();
    await page.getByRole('button', { name: 'Turn right' }).click();
    await page.waitForTimeout(800);
    expect(log.foreign()).toEqual([]);
    const origin = new URL(baseURL ?? 'http://localhost:4173').origin;
    for (const url of log.all()) {
      if (url.startsWith('data:')) continue;
      expect(new URL(url).origin, url).toBe(origin);
    }
    expect(await page.evaluate(() => document.cookie)).toBe('');
    expect(await page.context().cookies()).toEqual([]);
  });
});

test.describe('graveyard: axe in every state (round 2 checks)', () => {
  type State = 'running' | 'paused' | 'reduced motion' | 'fallback without WebGL' | 'fallback';
  const cases: { width: number; state: State }[] = [
    { width: 375, state: 'fallback' },
    { width: 375, state: 'reduced motion' },
    ...[768, 1280].flatMap((width) =>
      (['running', 'paused', 'reduced motion', 'fallback without WebGL'] as const).map((state) => ({
        width,
        state,
      })),
    ),
  ];
  for (const c of cases) {
    test(`no violations at ${String(c.width)} px, ${c.state}`, async ({ page }) => {
      if (c.state === 'reduced motion') await page.emulateMedia({ reducedMotion: 'reduce' });
      if (c.state === 'fallback without WebGL') await withoutWebgl(page);
      await open(page, c.width);
      if (c.state === 'running' || c.state === 'paused') await running(page);
      if (c.state === 'paused') {
        await page.getByRole('button', { name: 'Pause' }).click();
        await expect(stage(page)).toHaveAttribute('data-paused', 'true');
      }
      if (c.state === 'reduced motion') await fallback(page, 'reduced-motion');
      if (c.state === 'fallback without WebGL') await fallback(page, 'no-webgl');
      if (c.state === 'fallback') await fallback(page, 'narrow');
      await animationsSettled(page);
      expect(await appAxeViolations(page)).toEqual([]);
    });
  }
});

test.describe('graveyard: bundle budget (scope B.6, C)', () => {
  test('the 3D chunk is measured against 200 KB gzip and is not part of the first load', async ({
    page,
    baseURL,
  }) => {
    const log = await recordRequests(page, baseURL ?? 'http://localhost:4173');
    const html = await (await page.request.get(LANDING)).text();
    expect(html).not.toMatch(/world-[\w-]+\.js/);
    await open(page, 1280);
    await running(page);
    const chunk = log.all().find((u) => WORLD_CHUNK.test(u));
    expect(chunk).toBeDefined();
    const body = await (await page.request.get(chunk ?? '')).body();
    const gzip = gzipSync(body).length;
    const line = `graveyard 3D chunk ${String(body.length)} B (gzip ${String(gzip)} B), budget 204800 B gzip`;
    console.log(line);
    test.info().annotations.push({ type: 'graveyard chunk', description: line });
    // Spec 06 R9.7: size targets are measured and warned about, never a CI failure.
    if (gzip > 200 * 1024) console.warn(`graveyard 3D chunk over the 200 KB gzip budget: ${line}`);
  });
});

test.describe('graveyard screenshots (software rendering)', () => {
  test.skip(process.env['SAVE_SCREENSHOTS'] !== '1', 'set SAVE_SCREENSHOTS=1 to write docs/media');

  for (const width of [768, 1280]) {
    test(`the running 3D graveyard at ${String(width)} px`, async ({ page }) => {
      mkdirSync(DIR, { recursive: true });
      await open(page, width, width === 768 ? 1024 : 900);
      await running(page);
      await spirit(page, 'Poltergeist').click();
      await page.waitForTimeout(2000);
      await page
        .locator('#graveyard')
        .screenshot({ path: `${DIR}landing2-graveyard-${String(width)}.png` });
    });
  }

  test('the illustrated fallback at 1280 px (no WebGL)', async ({ page }) => {
    await withoutWebgl(page);
    await open(page, 1280);
    await fallback(page, 'no-webgl');
    await spirit(page, 'Poltergeist').click();
    await page.waitForTimeout(500);
    await page.locator('#graveyard').screenshot({ path: `${DIR}landing2-fallback-1280.png` });
  });
});
