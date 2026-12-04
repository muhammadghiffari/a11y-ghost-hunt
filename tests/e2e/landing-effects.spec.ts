import { expect, test, type Page } from '@playwright/test';
import { HERO_HEADLINE } from '../../src/landing/copy';
import { AMBIENT_LEVEL } from '../../src/landing/effects/ambient';
import {
  EFFECTS_COPY,
  EFFECTS_KEY,
  SOUND_COPY,
  SOUND_KEY,
} from '../../src/landing/effects/preference';
import { animationsSettled, appAxeViolations } from './app-helpers';

// Spec 06 Requirement 12: the opt-in Effects and ambient sound, the first-visit question, the
// header's Effects panel and the glass header. The page's other e2e specs (landing.spec.ts,
// landing-graveyard.spec.ts) run with the question open, since every test starts with empty
// storage, so their Tab walk, axe, reflow and reduced-motion checks cover it as well.

const LANDING = '/a11y-ghost-hunt/';
const RUNTIME_CHUNK = /\/assets\/runtime-[\w-]+\.js$/;
const AMBIENT_CHUNK = /\/assets\/ambient-[\w-]+\.js$/;

async function open(page: Page, width: number, height = 900): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(LANDING);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(HERO_HEADLINE, {
    ignoreCase: true,
  });
  await page.evaluate(() => document.fonts.ready);
}

/** Answers stored before the page loads, as on a later visit. */
async function remembered(page: Page, effects: 'on' | 'off', sound: 'on' | 'off'): Promise<void> {
  await page.addInitScript(
    ([ek, ev, sk, sv]) => {
      if (sessionStorage.getItem('seeded') !== null) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(ek, ev);
      localStorage.setItem(sk, sv);
    },
    [EFFECTS_KEY, effects, SOUND_KEY, sound] as const,
  );
}

const question = (page: Page) => page.getByRole('complementary', { name: 'Effects and sound' });
const menuButton = (page: Page) =>
  page.getByRole('button', { name: 'Effects and sound', exact: true });
const effectsSwitch = (page: Page) => page.getByRole('button', { name: 'Effects', exact: true });
const soundSwitch = (page: Page) =>
  page.getByRole('button', { name: SOUND_COPY.label, exact: true });
const stored = (page: Page) =>
  page.evaluate(
    ([ek, sk]) => ({ effects: localStorage.getItem(ek), sound: localStorage.getItem(sk) }),
    [EFFECTS_KEY, SOUND_KEY] as const,
  );
const running = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === 'running')
      .map((a) => {
        const target = (a.effect as KeyframeEffect | null)?.target;
        return target instanceof Element ? target.className : 'unknown';
      }),
  );
const transformOf = (page: Page, selector: string) =>
  page.evaluate((s) => document.querySelector<HTMLElement>(s)?.style.transform ?? null, selector);
/** The translate of an inline `translate3d(x, y, 0) ...` transform. */
const translate = (transform: string | null): { x: number; y: number } => {
  const m = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec(transform ?? '');
  return { x: Number(m?.[1] ?? NaN), y: Number(m?.[2] ?? NaN) };
};

interface AudioProbe {
  contexts: AudioContext[];
  analysers: AnalyserNode[];
}

/** Counts every AudioContext the page makes and taps what reaches its speakers. */
async function watchAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const probe = { contexts: [] as AudioContext[], analysers: [] as AnalyserNode[] };
    Object.defineProperty(window, '__audio', { value: probe });
    const Native = window.AudioContext;
    class Watched extends Native {
      constructor(options?: AudioContextOptions) {
        super(options);
        probe.contexts.push(this);
      }
    }
    Object.defineProperty(window, 'AudioContext', { value: Watched, configurable: true });
    const connect = Object.getOwnPropertyDescriptor(AudioNode.prototype, 'connect')?.value as (
      ...args: unknown[]
    ) => unknown;
    Object.defineProperty(AudioNode.prototype, 'connect', {
      configurable: true,
      value: function (this: AudioNode, ...args: unknown[]): unknown {
        if (args[0] instanceof AudioDestinationNode) {
          const analyser = this.context.createAnalyser();
          analyser.fftSize = 2048;
          Reflect.apply(connect, this, [analyser]);
          probe.analysers.push(analyser);
        }
        return Reflect.apply(connect, this, args);
      },
    });
  });
}

const audio = (page: Page) =>
  page.evaluate(() => {
    const probe = (window as unknown as { __audio: AudioProbe }).__audio;
    return { contexts: probe.contexts.length, states: probe.contexts.map((c) => c.state) };
  });

test.describe('effects: the first-visit question (06-R12.1, R12.2)', () => {
  test('appears after the header, takes no focus, loads nothing and plays nothing', async ({
    page,
  }) => {
    await watchAudio(page);
    const chunks: string[] = [];
    page.on('request', (r) => chunks.push(r.url()));
    await open(page, 1280);
    await expect(question(page)).toBeVisible();
    await expect(question(page).getByRole('button', { name: EFFECTS_COPY.turnOn })).toBeVisible();
    await expect(question(page).getByRole('button', { name: SOUND_COPY.turnOn })).toBeVisible();
    await expect(question(page).getByRole('button', { name: 'Not now' })).toHaveCount(2);
    // Between the banner and main in the document, so Tab meets it right after the header.
    const order = await page.evaluate(() => {
      const aside = document.querySelector('aside.lp-fx-ask');
      const header = document.querySelector('header');
      const main = document.querySelector('main');
      if (aside === null || header === null || main === null) return null;
      return {
        afterHeader: Boolean(
          header.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING,
        ),
        beforeMain: Boolean(aside.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING),
        focus: document.activeElement?.tagName,
        modal: aside.closest('[aria-modal="true"], dialog[open]') !== null,
      };
    });
    expect(order).toEqual({ afterHeader: true, beforeMain: true, focus: 'BODY', modal: false });
    await page.waitForTimeout(1000);
    expect(await audio(page)).toEqual({ contexts: 0, states: [] });
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'off');
    await expect(page.locator('.lp-fx')).toHaveCount(0);
    expect(chunks.filter((u) => RUNTIME_CHUNK.test(u) || AMBIENT_CHUNK.test(u))).toEqual([]);
    expect(await stored(page)).toEqual({ effects: null, sound: null });
  });

  test('traps nothing: Tab goes through it into main, and Escape closes it from anywhere', async ({
    page,
  }) => {
    await open(page, 1280);
    // Walk until focus is in the question, then on until it leaves.
    let inside = false;
    for (let i = 0; i < 30 && !inside; i += 1) {
      await page.keyboard.press('Tab');
      inside = await page.evaluate(
        () => document.activeElement?.closest('aside.lp-fx-ask') != null,
      );
    }
    expect(inside).toBe(true);
    for (let i = 0; i < 10 && inside; i += 1) {
      await page.keyboard.press('Tab');
      inside = await page.evaluate(
        () => document.activeElement?.closest('aside.lp-fx-ask') != null,
      );
    }
    expect(inside).toBe(false);
    const where = await page.evaluate(() => ({
      inMain: document.activeElement?.closest('main') != null,
      text: document.activeElement?.textContent ?? '',
    }));
    expect(where.inMain).toBe(true);
    // Escape with focus in main: the question closes and focus stays where it is.
    await page.keyboard.press('Escape');
    await expect(question(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.textContent ?? '')).toBe(where.text);
    // Unanswered counts as "Not now", so it does not come back.
    expect(await stored(page)).toEqual({ effects: 'off', sound: 'off' });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(question(page)).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'off');
  });

  test('Escape from inside returns focus to the Effects button; "Not now" moves focus on', async ({
    page,
  }) => {
    await open(page, 375, 812);
    const notNow = question(page).getByRole('button', { name: 'Not now' });
    await notNow.first().focus();
    await page.keyboard.press('Enter');
    // The Effects row is answered and gone; focus went on to the sound question.
    await expect(notNow).toHaveCount(1);
    await expect(question(page).getByRole('button', { name: SOUND_COPY.turnOn })).toBeFocused();
    expect(await stored(page)).toEqual({ effects: 'off', sound: null });
    await page.keyboard.press('Escape');
    await expect(question(page)).toHaveCount(0);
    await expect(menuButton(page)).toBeFocused();
    expect(await stored(page)).toEqual({ effects: 'off', sound: 'off' });
  });

  test('under reduced motion it says why the Effects stay off, and offers only the sound', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 1280);
    await expect(question(page)).toContainText(EFFECTS_COPY.blocked.system);
    await expect(page.getByRole('button', { name: EFFECTS_COPY.turnOn })).toHaveCount(0);
    await expect(question(page).getByRole('button', { name: SOUND_COPY.turnOn })).toBeVisible();
    // Nothing moves, as before (landing.spec.ts), with the question open.
    expect(await running(page)).toEqual([]);
  });
});

test.describe('effects: on, off, and reduced motion (06-R12.3 to R12.5)', () => {
  test('turned on, the lantern and the spirits follow a mouse with an eased lag', async ({
    page,
  }) => {
    const chunks: string[] = [];
    page.on('request', (r) => chunks.push(r.url()));
    await open(page, 1280);
    expect(chunks.filter((u) => RUNTIME_CHUNK.test(u))).toEqual([]);
    await question(page).getByRole('button', { name: EFFECTS_COPY.turnOn }).click();
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'on');
    await expect(page.locator('.lp-fx')).toHaveAttribute('data-ready', 'true');
    expect(chunks.filter((u) => RUNTIME_CHUNK.test(u))).toHaveLength(1);
    expect(await stored(page)).toEqual({ effects: 'on', sound: null });

    const lantern = '.lp-hero .lp-lantern';
    await page.mouse.move(300, 300);
    await page.mouse.move(900, 500, { steps: 2 });
    const scene = await page.locator('.lp-hero__scene').boundingBox();
    if (scene === null) throw new Error('no hero scene');
    const target = { x: 900 - scene.x, y: 500 - scene.y };
    // Right after the move it is still on its way (the lag), then it arrives.
    const early = translate(await transformOf(page, lantern));
    expect(Math.hypot(early.x - target.x, early.y - target.y)).toBeGreaterThan(5);
    await expect
      .poll(async () => {
        const at = translate(await transformOf(page, lantern));
        return Math.hypot(at.x - target.x, at.y - target.y);
      })
      .toBeLessThan(2);
    await expect(page.locator(lantern)).toHaveAttribute('data-shown', 'true');
    await expect(page.locator('.lp-fx__spirit').first()).toHaveAttribute('data-shown', 'true');
    // At rest, the spirits fade out.
    await expect(page.locator('.lp-fx__spirit').first()).toHaveAttribute('data-shown', 'false', {
      timeout: 4000,
    });
    // The layer takes no pointer and is hidden from assistive technology.
    expect(
      await page.locator('.lp-fx').evaluate((el) => ({
        events: getComputedStyle(el).pointerEvents,
        hidden: el.getAttribute('aria-hidden'),
      })),
    ).toEqual({ events: 'none', hidden: 'true' });
  });

  test('layers shift a few pixels with the scroll and the pointer, never the scrim', async ({
    page,
  }) => {
    await remembered(page, 'on', 'off');
    await open(page, 1280);
    await expect(page.locator('.lp-fx')).toHaveAttribute('data-ready', 'true');
    await page.mouse.move(640, 360);
    await page.waitForTimeout(600);
    const first = translate(await transformOf(page, '.lp-hero__image'));
    expect(await transformOf(page, '.lp-hero__image')).toContain('scale(1.08)');
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(800);
    const scrolled = translate(await transformOf(page, '.lp-hero__image'));
    expect(scrolled.y).toBeGreaterThan(first.y + 2);
    for (const v of [first.x, first.y, scrolled.x, scrolled.y]) {
      expect(Math.abs(v)).toBeLessThanOrEqual(32);
    }
    // The copy's scrim and the text never move.
    expect(await transformOf(page, '.lp-hero__veil')).toBe('');
    expect(await transformOf(page, '.lp-hero__copy')).toBe('');
  });

  test('a press leaves at most one ring every 340 ms (never more than three a second)', async ({
    page,
  }) => {
    await remembered(page, 'on', 'off');
    await open(page, 1280);
    await expect(page.locator('.lp-fx')).toHaveAttribute('data-ready', 'true');
    await page.evaluate(() => {
      const times: number[] = [];
      Object.defineProperty(window, '__rings', { value: times });
      new MutationObserver((records) => {
        for (const r of records) {
          for (const n of r.addedNodes) {
            if (n instanceof Element && n.classList.contains('lp-fx__ring')) {
              times.push(performance.now());
            }
          }
        }
      }).observe(document.body, { childList: true, subtree: true });
    });
    // The Effects button only opens and closes its panel, so twelve presses change nothing else.
    const box = await menuButton(page).boundingBox();
    if (box === null) throw new Error('no button');
    const start = Date.now();
    for (let i = 0; i < 12; i += 1) {
      await page.mouse.move(box.x + 10, box.y + 10);
      await page.mouse.down();
      await page.mouse.up();
      await page.mouse.move(box.x - 200, box.y + 300);
      await page.waitForTimeout(60);
    }
    const elapsed = Date.now() - start;
    const times = await page.evaluate(() => (window as unknown as { __rings: number[] }).__rings);
    expect(times.length).toBeGreaterThanOrEqual(1);
    expect(times.length).toBeLessThanOrEqual(Math.ceil(elapsed / 340) + 1);
    for (let i = 1; i < times.length; i += 1) {
      expect((times[i] ?? 0) - (times[i - 1] ?? 0)).toBeGreaterThan(300);
    }
    await expect(page.locator('#lp-fx-panel')).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'on');
  });

  test('the header panel turns them off and on, and the choice is remembered', async ({ page }) => {
    await remembered(page, 'on', 'off');
    await open(page, 1280);
    await expect(page.locator('.lp-fx')).toHaveAttribute('data-ready', 'true');
    await expect(question(page)).toHaveCount(0);
    await menuButton(page).click();
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(effectsSwitch(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(effectsSwitch(page)).toHaveAccessibleDescription(EFFECTS_COPY.help);
    await effectsSwitch(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'off');
    await expect(page.locator('.lp-fx')).toHaveCount(0);
    await expect(page.locator('.lp-lantern')).toHaveCount(0);
    expect(await transformOf(page, '.lp-hero__image')).toBe('');
    expect(await stored(page)).toEqual({ effects: 'off', sound: 'off' });
    // Escape closes the panel and gives focus back to its button.
    await effectsSwitch(page).focus();
    await page.keyboard.press('Escape');
    await expect(page.locator('#lp-fx-panel')).toHaveCount(0);
    await expect(menuButton(page)).toBeFocused();
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'off');
    // Opened again by keyboard, turned back on.
    await menuButton(page).focus();
    await page.keyboard.press('Enter');
    await effectsSwitch(page).focus();
    await page.keyboard.press('Space');
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'on');
    // A press outside the panel closes it.
    await page.getByRole('heading', { level: 1 }).click();
    await expect(page.locator('#lp-fx-panel')).toHaveCount(0);
  });

  test('reduced motion holds them off: the system setting, or the Reduce motion button', async ({
    page,
  }) => {
    await remembered(page, 'on', 'off');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 1280);
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'off');
    await expect(page.locator('.lp-fx')).toHaveCount(0);
    expect(await running(page)).toEqual([]);
    await menuButton(page).click();
    await expect(effectsSwitch(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(effectsSwitch(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(effectsSwitch(page)).toHaveAccessibleDescription(EFFECTS_COPY.blocked.system);
    // Pressing it anyway (Playwright will not click an aria-disabled button) changes nothing.
    await effectsSwitch(page).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'off');
    expect(
      await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior),
    ).toBe('auto');

    // Without the system setting, the page's own button does the same, and lets go again.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'on');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Reduce motion' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'off');
    await expect(page.locator('.lp-fx')).toHaveCount(0);
    // A hover transition the mouse started on its way to the button may finish; then nothing
    // runs (no ambient loop, no effect).
    await animationsSettled(page);
    expect(await running(page)).toEqual([]);
    await menuButton(page).click();
    await expect(effectsSwitch(page)).toHaveAccessibleDescription(EFFECTS_COPY.blocked.toggle);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Reduce motion' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-effects', 'on');
  });

  test('the 3D graveyard leans toward the mouse only with Effects on, and not while paused', async ({
    page,
  }) => {
    await remembered(page, 'on', 'off');
    await open(page, 1280);
    await page.locator('#graveyard').scrollIntoViewIfNeeded();
    const stage = page.locator('.lp-graveyard__stage');
    await expect(stage).toHaveAttribute('data-scene', 'running', { timeout: 20_000 });
    const lean = (): Promise<number> =>
      page.evaluate(() =>
        Number(document.querySelector('.lp-scene__canvas')?.getAttribute('data-lean') ?? 'NaN'),
      );
    await page.mouse.move(5, 400, { steps: 4 });
    await expect.poll(lean, { timeout: 5000 }).toBeLessThan(-0.5);
    await page.mouse.move(1275, 400, { steps: 4 });
    await expect.poll(lean, { timeout: 5000 }).toBeGreaterThan(0.5);
    // Paused, the view stands still, whatever the mouse does.
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    const still = await lean();
    await page.mouse.move(5, 400, { steps: 4 });
    await page.waitForTimeout(700);
    expect(await lean()).toBe(still);
    // Effects off: no lean at all.
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await menuButton(page).click();
    await effectsSwitch(page).click();
    await page.keyboard.press('Escape');
    await expect.poll(async () => Math.abs(await lean()), { timeout: 5000 }).toBeLessThan(0.02);
    await page.mouse.move(1275, 400, { steps: 4 });
    await page.waitForTimeout(700);
    expect(Math.abs(await lean())).toBeLessThan(0.02);
  });
});

test.describe('effects: smooth scrolling (06-R12.4)', () => {
  test('section links glide only with Effects on, and anchors, keys and focus still work', async ({
    page,
  }) => {
    await open(page, 1280);
    const behavior = (): Promise<string> =>
      page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
    expect(await behavior()).toBe('auto');
    await question(page).getByRole('button', { name: EFFECTS_COPY.turnOn }).click();
    expect(await behavior()).toBe('smooth');
    // A section link: the hash changes and the section ends up below the sticky header.
    await page
      .getByRole('navigation', { name: 'On this page' })
      .getByRole('link', { name: 'Trials' })
      .click();
    await expect(page).toHaveURL(/#trials$/);
    // It glides: part-way first, then the section rests just under the sticky header.
    const gap = () =>
      page.evaluate(() => {
        const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
        const top = document.getElementById('trials')?.getBoundingClientRect().top ?? NaN;
        return Math.round(top - header);
      });
    await expect.poll(gap).toBeLessThan(40);
    await page.waitForTimeout(300);
    const settled = await gap();
    expect(settled).toBeGreaterThanOrEqual(0);
    expect(settled).toBeLessThan(40);
    // The keyboard still scrolls the page: End reaches the foot, Home the top.
    await page.keyboard.press('End');
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            Math.round(window.scrollY + window.innerHeight) >=
            document.documentElement.scrollHeight - 2,
        ),
      )
      .toBe(true);
    await page.keyboard.press('Home');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    // The skip link still moves focus to main.
    await page.getByRole('link', { name: 'Skip to main content' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });
});

test.describe('sound (06-R12.6, WCAG 1.4.2)', () => {
  test('starts only on a press, stays quiet, pauses while the tab is hidden, stops when off', async ({
    page,
  }) => {
    await watchAudio(page);
    const chunks: string[] = [];
    page.on('request', (r) => chunks.push(r.url()));
    await open(page, 1280);
    // Ordinary presses and keys start nothing (the reference started its audio on the first one).
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(500);
    expect((await audio(page)).contexts).toBe(0);
    expect(chunks.filter((u) => AMBIENT_CHUNK.test(u))).toEqual([]);

    await question(page).getByRole('button', { name: SOUND_COPY.turnOn }).click();
    await expect.poll(async () => (await audio(page)).states).toEqual(['running']);
    expect(chunks.filter((u) => AMBIENT_CHUNK.test(u))).toHaveLength(1);
    expect(await stored(page)).toEqual({ effects: null, sound: 'on' });
    // After the 2.5 s fade-in, measure what reaches the speakers for one second.
    await page.waitForTimeout(3000);
    const level = await page.evaluate(async () => {
      const probe = (window as unknown as { __audio: AudioProbe }).__audio;
      const taps = probe.analysers;
      let peak = 0;
      let sum = 0;
      let count = 0;
      for (let i = 0; i < 20; i += 1) {
        for (const tap of taps) {
          const buffer = new Float32Array(tap.fftSize);
          tap.getFloatTimeDomainData(buffer);
          for (const v of buffer) {
            peak = Math.max(peak, Math.abs(v));
            sum += v * v;
            count += 1;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return { taps: taps.length, peak, rms: Math.sqrt(sum / Math.max(1, count)) };
    });
    const line = `ambient sound: peak ${level.peak.toFixed(4)} (${(20 * Math.log10(level.peak)).toFixed(1)} dBFS), RMS ${level.rms.toFixed(4)} (${(20 * Math.log10(level.rms)).toFixed(1)} dBFS), master gain ${String(AMBIENT_LEVEL)}`;
    console.log(line);
    test.info().annotations.push({ type: 'ambient level', description: line });
    expect(level.taps).toBe(1);
    expect(level.peak).toBeGreaterThan(0);
    expect(level.peak).toBeLessThanOrEqual(0.1); // -20 dBFS
    expect(level.rms).toBeLessThanOrEqual(0.03); // about -30 dBFS

    const hide = (state: 'hidden' | 'visible') =>
      page.evaluate((value) => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value });
        document.dispatchEvent(new Event('visibilitychange'));
      }, state);
    await hide('hidden');
    await expect.poll(async () => (await audio(page)).states).toEqual(['suspended']);
    await hide('visible');
    await expect.poll(async () => (await audio(page)).states).toEqual(['running']);

    await menuButton(page).click();
    await expect(soundSwitch(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(soundSwitch(page)).toHaveAccessibleDescription(SOUND_COPY.help);
    await soundSwitch(page).click();
    await expect(soundSwitch(page)).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await audio(page)).states).toEqual(['closed']);
    expect(await stored(page)).toEqual({ effects: 'off', sound: 'off' });
  });

  test('after a reload it waits for a new press, even if it was on', async ({ page }) => {
    await watchAudio(page);
    await remembered(page, 'off', 'on');
    await open(page, 1280);
    await expect(question(page)).toHaveCount(0);
    await page.getByRole('heading', { level: 1 }).click();
    await page.waitForTimeout(800);
    expect((await audio(page)).contexts).toBe(0);
    await menuButton(page).click();
    await expect(soundSwitch(page)).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('the glass header (06-R12.3, WCAG 2.4.11)', () => {
  test('from 1024 px it stays at the top, blurred, and never covers the focused control', async ({
    page,
  }) => {
    await open(page, 1280, 720);
    await page.keyboard.press('Escape'); // the question, answered "Not now"
    const header = page.locator('header.lp-header');
    const style = await header.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        position: s.position,
        filter: s.backdropFilter,
        background: s.backgroundColor,
      };
    });
    expect(style.position).toBe('sticky');
    expect(style.filter).toContain('blur(16px)');
    expect(style.background).toMatch(/0\.92\)$/);
    await page.evaluate(() => {
      window.scrollTo(0, 2400);
    });
    await expect.poll(async () => (await header.boundingBox())?.y).toBe(0);

    // Shift+Tab up through the page from the footer: nothing that takes focus sits under it.
    await page.locator('footer a').last().focus();
    const covered: string[] = [];
    for (let i = 0; i < 60; i += 1) {
      await page.keyboard.press('Shift+Tab');
      const hit = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (el === null || el.closest('header') !== null) return null;
        // Hit-test the focused control's top edge and centre: is the bar painted over it?
        const box = el.getBoundingClientRect();
        const x = box.left + Math.min(box.width / 2, 12);
        const under = [box.top + 2, box.top + box.height / 2].some((y) => {
          if (y < 0 || y > window.innerHeight) return false;
          return document.elementFromPoint(x, y)?.closest('header') != null;
        });
        return under
          ? `${el.tagName} ${el.textContent?.trim().slice(0, 30) ?? ''} at ${box.top.toFixed(0)}`
          : null;
      });
      if (hit !== null) covered.push(hit);
    }
    expect(covered).toEqual([]);
  });

  test('below 1024 px it scrolls away with the page, so a small screen keeps its room', async ({
    page,
  }) => {
    for (const width of [375, 768]) {
      await open(page, width);
      await page.evaluate(() => {
        window.scrollTo(0, 1200);
      });
      const box = await page.locator('header.lp-header').boundingBox();
      expect(box?.y ?? 0, String(width)).toBeLessThan(-100);
    }
  });

  test('the skip link stays above the bar when it is focused', async ({ page }) => {
    await open(page, 1280, 720);
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).toBeFocused();
    const onTop = await skip.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === el;
    });
    expect(onTop).toBe(true);
  });
});

test.describe('effects: axe and reflow with the new controls open (06-R9.1, R9.3)', () => {
  for (const width of [375, 768, 1280] as const) {
    test(`no axe violations at ${String(width)} px: question open, then panel open with Effects on`, async ({
      page,
    }) => {
      await open(page, width);
      await expect(question(page)).toBeVisible();
      expect(await appAxeViolations(page)).toEqual([]);
      await question(page).getByRole('button', { name: EFFECTS_COPY.turnOn }).click();
      await menuButton(page).click();
      await expect(effectsSwitch(page)).toHaveAttribute('aria-pressed', 'true');
      await animationsSettled(page);
      expect(await appAxeViolations(page)).toEqual([]);
    });
  }

  for (const width of [320, 375, 768, 1280] as const) {
    test(`no sideways scroll at ${String(width)} px with the question and with the panel open`, async ({
      page,
    }) => {
      const side = () =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
      await open(page, width);
      await expect(question(page)).toBeVisible();
      expect(await side()).toBeLessThanOrEqual(0);
      await menuButton(page).click();
      await expect(page.locator('#lp-fx-panel')).toBeVisible();
      expect(await side()).toBeLessThanOrEqual(0);
      const panel = await page.locator('#lp-fx-panel').boundingBox();
      expect((panel?.x ?? -1) >= 0 && (panel?.x ?? 0) + (panel?.width ?? 0) <= width).toBe(true);
    });
  }

  test('200% text keeps the question and the panel on screen without sideways scroll', async ({
    page,
  }) => {
    await open(page, 1280);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    const side = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await side()).toBeLessThanOrEqual(0);
    await menuButton(page).click();
    expect(await side()).toBeLessThanOrEqual(0);
  });
});
