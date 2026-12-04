// Spec 07 task 7.3: with `prefers-reduced-motion: reduce` emulated, and with the panel's own
// Reduce motion toggle, the side panel runs no transition and no animation (07-R8.4). A recorder
// in the panel logs every transitionrun, transitionstart and animationstart event and samples
// document.getAnimations() while the panel goes through the moments that move without
// reduction: the results reveal, hovering buttons, a filter, and a Haunt with its busy ring. The
// same steps with full motion are the positive control: the recorder sees motion there.
// "Show on page" jumps is not tested here: the panel does not send "show" yet (another branch).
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
