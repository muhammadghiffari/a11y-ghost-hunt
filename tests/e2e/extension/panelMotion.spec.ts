// Spec 07 task 7.3: with `prefers-reduced-motion: reduce` emulated, and with the panel's own
// Reduce motion toggle, the side panel runs no transition and no animation (07-R8.4). A recorder
// in the panel logs every transitionrun, transitionstart and animationstart event and samples
// document.getAnimations() while the panel goes through the moments that move without
// reduction: the results reveal, hovering buttons, a filter, and a Haunt with its busy ring. The
// same steps with full motion are the positive control: the recorder sees motion there.
// The last clause of 07-R8.4 is tested at the end: under the panel's Reduce motion (its toggle,
// or the system setting seen by the panel), "Show on page" makes the page jump. A scroll recorder
// in the tab logs scrollY at every scroll event, so an animated scroll shows its steps between
// the start and the end; full motion is the positive control.
// Validates: Requirements 8.4
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { animationsSettled } from '../app-helpers';
import { HOST_A, servePages } from './browser';
import {
  blockTab,
  finished,
  hauntButton,
  launchE2e,
  openPanel,
  openTab,
  record,
  tabIdOf,
  type Extension,
  type PanelOptions,
} from './panelHelpers';

const BAKERY = readFileSync(resolve('src/demo/cursed-bakery.html'), 'utf8');
const URL_BAKERY = `${HOST_A}/cursed-bakery.html`;
/** Long enough to see the auditing state, short enough to keep the test quick. */
const BLOCK_MS = 1_500;

/** Logs motion events in the panel from its first script on. Runs in the panel. */
function recordMotion(): void {
  const events: string[] = [];
  Object.defineProperty(window, '__motionEvents', { value: events });
  const name = (target: EventTarget | null): string => {
    if (!(target instanceof Element)) return target === null ? 'null' : 'a non-element';
    const classes = typeof target.className === 'string' ? target.className.trim() : '';
    return `${target.localName}${classes === '' ? '' : `.${classes.split(/\s+/).join('.')}`}`;
  };
  for (const type of ['transitionrun', 'transitionstart', 'animationstart']) {
    document.addEventListener(
      type,
      (e) => {
        const what =
          e instanceof TransitionEvent
            ? e.propertyName
            : e instanceof AnimationEvent
              ? e.animationName
              : '';
        events.push(`${type} ${what} on ${name(e.target)}`);
      },
      true,
    );
  }
}

interface Seen {
  events: string[];
  running: string[];
}

/** The events since the last call, and the animations running now. */
function take(panel: Page): Promise<Seen> {
  return panel.evaluate(() => {
    const log = (window as unknown as { __motionEvents: string[] }).__motionEvents;
    const events = log.splice(0, log.length);
    const running = document.getAnimations().map((a) => {
      const named = a as Animation & { animationName?: string; transitionProperty?: string };
      return `${a.constructor.name} ${named.animationName ?? named.transitionProperty ?? ''}`;
    });
    return { events, running };
  });
}

/**
 * The moments that move under full motion, after the first results: hover two buttons, press a
 * filter, then Haunt again while the tab is busy (the busy ring), and the new results' reveal.
 * Returns what the recorder saw, with the animations sampled while auditing.
 */
async function exercise(panel: Page, tab: Page): Promise<Seen> {
  const seen: Seen = { events: [], running: [] };
  const add = async (): Promise<void> => {
    const now = await take(panel);
    seen.events.push(...now.events);
    seen.running.push(...now.running);
  };
  await hauntButton(panel).hover();
  await panel.waitForTimeout(300);
  await add();
  const critical = panel.getByRole('region', { name: 'Ledger' }).getByRole('button', {
    name: /^Critical \d+$/,
  });
  await critical.hover();
  await critical.click();
  await expect(critical).toHaveAttribute('aria-pressed', 'true');
  await panel.waitForTimeout(300);
  await add();
  await blockTab(tab, BLOCK_MS);
  await hauntButton(panel).click();
  await expect(hauntButton(panel)).toHaveAttribute('aria-disabled', 'true');
  await panel.waitForTimeout(200);
  await add(); // the busy ring would turn now
  await finished(panel);
  await panel.waitForTimeout(100);
  await add(); // the reveal would run now
  return seen;
}

async function haunted(ext: Extension, options: PanelOptions): Promise<{ panel: Page; tab: Page }> {
  await servePages(ext.context, { [URL_BAKERY]: { body: BAKERY } });
  const tab = await openTab(ext.context, URL_BAKERY);
  const panel = await openPanel(ext, await tabIdOf(ext.worker, URL_BAKERY), {
    ...options,
    initScripts: [recordMotion],
  });
  await finished(panel);
  return { panel, tab };
}

/** How often each kind of motion was seen, for a log line a person can read. */
function counts(seen: Seen): { events: Record<string, number>; running: Record<string, number> } {
  const tally = (list: readonly string[]): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const item of list) {
      const kind = item.replace(/ on .*$/, '');
      out[kind] = (out[kind] ?? 0) + 1;
    }
    return out;
  };
  return { events: tally(seen.events), running: tally(seen.running) };
}

const transitionDuration = (panel: Page): Promise<string> =>
  hauntButton(panel).evaluate((el) => getComputedStyle(el).transitionDuration);

test.describe('spec 07 task 7.3: reduced motion in the side panel', () => {
  test('with prefers-reduced-motion: reduce, no transition or animation runs', async () => {
    const ext = await launchE2e();
    try {
      const { panel, tab } = await haunted(ext, { reducedMotion: 'reduce' });
      const firstResults = await take(panel);
      const later = await exercise(panel, tab);
      const motion = await panel.evaluate(() => document.documentElement.dataset['motion']);
      const duration = await transitionDuration(panel);
      record('motion reduce', { firstResults, later, motion, duration });
      expect(motion).toBe('reduced');
      expect(duration).toBe('0s');
      expect(firstResults).toEqual({ events: [], running: [] });
      expect(later).toEqual({ events: [], running: [] });
    } finally {
      await ext.context.close();
    }
  });

  test('with the panel’s Reduce motion toggle on, no transition or animation runs', async () => {
    const ext = await launchE2e();
    try {
      const { panel, tab } = await haunted(ext, { reducedMotion: 'no-preference' });
      // By keyboard, so the pointer starts no hover transition on the toggle itself.
      const toggle = panel.getByRole('button', { name: 'Reduce motion' });
      await toggle.focus();
      await panel.keyboard.press('Enter');
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await animationsSettled(panel);
      const beforeToggle = await take(panel);
      const later = await exercise(panel, tab);
      const motion = await panel.evaluate(() => document.documentElement.dataset['motion']);
      const duration = await transitionDuration(panel);
      record('motion toggle', { beforeToggle: counts(beforeToggle), later, motion, duration });
      expect(motion).toBe('reduced');
      expect(duration).toBe('0s');
      expect(later).toEqual({ events: [], running: [] });
    } finally {
      await ext.context.close();
    }
  });

  test('positive control: with full motion, the recorder sees transitions and animations', async () => {
    const ext = await launchE2e();
    try {
      const { panel, tab } = await haunted(ext, { reducedMotion: 'no-preference' });
      const firstResults = await take(panel);
      const later = await exercise(panel, tab);
      const motion = await panel.evaluate(() => document.documentElement.dataset['motion']);
      record('motion full', { firstResults: counts(firstResults), later: counts(later), motion });
      expect(motion).toBe('full');
      const all = [...firstResults.events, ...later.events];
      expect(all.some((e) => e.startsWith('transitionrun '))).toBe(true);
      expect(all.some((e) => e.startsWith('animationstart '))).toBe(true);
      expect(later.running.length).toBeGreaterThan(0);
    } finally {
      await ext.context.close();
    }
  });
});

const URL_FAR = `${HOST_A}/show-far.html`;
// One image near the top and one far below. The page asks for smooth scrolling itself, and the
// tab's own media are not emulated, so a jump can only come from the panel's choice.
const FAR_PAGE = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Show far</title>
  <style>
    html { scroll-behavior: smooth; }
    body { margin: 0; height: 3200px; background: #777777; }
    h1 { margin: 16px; color: #000; }
    img { position: absolute; display: block; }
    #near { left: 100px; top: 200px; }
    #far { left: 400px; top: 2400px; }
  </style></head>
  <body><main><h1>Show far</h1>
    <img id="near" width="40" height="40"><img id="far" width="40" height="40">
  </main></body>
</html>`;

type ShowMode = 'toggle' | 'system' | 'full';

/** Logs scrollY at every scroll event of the tab's document. Runs in the tab. */
function recordScroll(): void {
  const log: number[] = [];
  Object.defineProperty(window, '__scrollLog', { value: log, configurable: true });
  document.addEventListener(
    'scroll',
    () => {
      log.push(Math.round(scrollY));
    },
    { capture: true, passive: true },
  );
}

test.describe('spec 07 task 7.3: "Show on page" under the panel’s Reduce motion', () => {
  for (const mode of ['toggle', 'system', 'full'] as const satisfies readonly ShowMode[]) {
    const title =
      mode === 'full'
        ? 'positive control: with full motion the page scrolls there in steps'
        : `with ${mode === 'toggle' ? 'the panel’s toggle' : 'prefers-reduced-motion in the panel'}, the page jumps with no step between`;
    test(title, async () => {
      const ext = await launchE2e();
      try {
        await servePages(ext.context, { [URL_FAR]: { body: FAR_PAGE } });
        const tab = await openTab(ext.context, URL_FAR);
        const panel = await openPanel(ext, await tabIdOf(ext.worker, URL_FAR), {
          reducedMotion: mode === 'system' ? 'reduce' : 'no-preference',
        });
        await finished(panel);
        if (mode === 'toggle') {
          const toggle = panel.getByRole('button', { name: 'Reduce motion' });
          await toggle.focus();
          await panel.keyboard.press('Enter');
          await expect(toggle).toHaveAttribute('aria-pressed', 'true');
        }
        const motion = await panel.evaluate(() => document.documentElement.dataset['motion']);
        const target = await tab.evaluate(() => {
          const r = document.getElementById('far')?.getBoundingClientRect();
          if (r === undefined) throw new Error('no #far');
          return Math.round(r.top + scrollY + r.height / 2 - innerHeight / 2);
        });
        const tabMotion = await tab.evaluate(
          () => matchMedia('(prefers-reduced-motion: reduce)').matches,
        );

        // The tab in front, so its frames (and a smooth scroll's steps) run; the panel keeps
        // keyboard input. "Show on page" for #far, by keyboard.
        await tab.evaluate(recordScroll);
        await tab.bringToFront();
        const far = panel
          .getByRole('list', { name: 'Ghosts' })
          .getByRole('listitem')
          .filter({ has: panel.locator('code', { hasText: /^#far$/ }) })
          .getByRole('button', { name: 'Show on page' });
        await far.focus();
        await panel.keyboard.press('Enter');
        await expect.poll(() => tab.evaluate(() => Math.round(scrollY))).toBe(target);
        // A few more frames, in case the scroll had more steps to report.
        await tab.evaluate(
          () =>
            new Promise<void>((done) => {
              let n = 0;
              const next = (): void => {
                n += 1;
                if (n >= 10) done();
                else requestAnimationFrame(next);
              };
              requestAnimationFrame(next);
            }),
        );
        const log = await tab.evaluate(
          () => (window as unknown as { __scrollLog: number[] }).__scrollLog,
        );
        const between = log.filter((y) => y > 0 && y < target);
        record(`show motion ${mode}`, { motion, tabMotion, target, log, between: between.length });

        expect(tabMotion).toBe(false);
        expect(log.length).toBeGreaterThan(0);
        expect(log.at(-1)).toBe(target);
        if (mode === 'full') {
          expect(motion).toBe('full');
          expect(between.length).toBeGreaterThan(0);
        } else {
          expect(motion).toBe('reduced');
          expect(between).toEqual([]);
        }
      } finally {
        await ext.context.close();
      }
    });
  }
});
