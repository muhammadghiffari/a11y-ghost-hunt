// Spec 07 task 7.2: the side panel with the keyboard only (07-R8.2). The real panel
// (panel.html?tab=<id> opened as a page, design.md "Testing the click") audits the Cursed Bakery
// served on 127.0.0.1, and the test uses no pointer in the panel: the skip link, Haunt, a filter,
// a walk through the Ledger, "Show on page", both "Copy fix prompt" buttons, "Clear ghosts from
// the page" and a report download, then Tab to the end and Shift+Tab back to the start, so there
// is no keyboard trap. Every stop
// shows spec 04's 3 px focus ring. The tab records every focus event of its own document: none
// fires, so focus never goes into the page. The panel records pointer events: none fires.
// The line "[panel keyboard]" prints what was measured.
// Validates: Requirements 8.2, 8.6, 16.3 (spec 07)
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  CLEAR_LABEL,
  CLEARED_TEXT,
  COPIED_TEXT,
  COPY_ROW_LABEL,
  COPY_SEVERE_LABEL,
  markedText,
} from '../../../src/extension/panel/state/panelText';
import { HOST_A, servePages } from './browser';
import { finished, launchE2e, openPanel, openTab, record, tabIdOf } from './panelHelpers';
import { ghostRows, marksLine, parsed, statusLog } from './panelSession';

const BAKERY = readFileSync(resolve('src/demo/cursed-bakery.html'), 'utf8');
const URL_BAKERY = `${HOST_A}/cursed-bakery.html`;
/** Spec 04 R5.2, base.css: `:focus-visible { outline: 3px solid; outline-offset: 3px }`. */
const RING = 'solid 3px 3px';

/** Counts pointer events in the panel from its first script on. Runs in the panel. */
function recordPointer(): void {
  const seen: string[] = [];
  Object.defineProperty(window, '__pointerEvents', { value: seen });
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'mousemove']) {
    document.addEventListener(
      type,
      (e) => {
        seen.push(e.type);
      },
      true,
    );
  }
}

interface Stop {
  tag: string;
  name: string;
  ring: string;
}

/** The focused element of the panel and its outline, or BODY when nothing is focused. */
function focused(panel: Page): Promise<Stop> {
  return panel.evaluate(() => {
    const el = document.activeElement;
    if (el === null || el === document.body) return { tag: 'BODY', name: '', ring: '' };
    const s = getComputedStyle(el);
    return {
      tag: el.tagName,
      name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40),
      ring: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineOffset}`,
    };
  });
}

/**
 * Presses `key` until `target` has focus, at most `max` times, and keeps every stop on the way.
 * The caller checks the rings, so a missing ring names its element.
 */
async function pressTo(
  panel: Page,
  target: Locator,
  stops: Stop[],
  key: 'Tab' | 'Shift+Tab' = 'Tab',
  max = 120,
): Promise<void> {
  for (let i = 0; i < max; i += 1) {
    await panel.keyboard.press(key);
    stops.push(await focused(panel));
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error(`${key} never reached ${target.toString()}`);
}

test.describe('spec 07 task 7.2: the side panel by keyboard only', () => {
  test('haunt, filter, move through the Ledger, Show on page, Clear and download, with no pointer and no trap', async () => {
    const ext = await launchE2e();
    try {
      await servePages(ext.context, { [URL_BAKERY]: { body: BAKERY } });
      const tab = await openTab(ext.context, URL_BAKERY);
      // The page's own focus, on its first link.
      await tab.locator('a[href="#menu"]').first().focus();

      const panel = await openPanel(ext, await tabIdOf(ext.worker, URL_BAKERY), {
        initScripts: [recordPointer],
      });
      await panel.bringToFront();
      await finished(panel);
      // From here on, every focus event in the page's document is logged.
      await tab.evaluate(() => {
        const log: string[] = [];
        Object.defineProperty(window, '__focusLog', { value: log });
        for (const type of ['focus', 'blur', 'focusin', 'focusout']) {
          window.addEventListener(
            type,
            (e) => {
              const t = e.target;
              log.push(`${e.type} ${t instanceof Element ? t.localName : 'window or document'}`);
            },
            true,
          );
        }
      });
      const pageFocusBefore = await tab.evaluate(() => document.activeElement?.outerHTML ?? null);
      const stops: Stop[] = [];
      const announced = await statusLog(panel);

      // The skip link comes first and lands on main.
      await panel.keyboard.press('Tab');
      stops.push(await focused(panel));
      const skip = panel.getByRole('link', { name: 'Skip to main content' });
      await expect(skip).toBeFocused();
      await panel.keyboard.press('Enter');
      await expect(panel).toHaveURL(/#main$/);

      // Haunt again with Enter; focus stays on the button while it audits.
      const haunt = panel.getByRole('button', { name: 'Haunt', exact: true });
      await pressTo(panel, haunt, stops);
      await panel.keyboard.press('Enter');
      await expect
        .poll(announced, { timeout: 20_000 })
        .toContainEqual(expect.stringMatching(/^Audit finished:/));
      await finished(panel);
      await expect(haunt).toBeFocused();
      const total = await ghostRows(panel).count();

      // A filter: Critical only, for the Ledger and the markers alike (07-R4.4).
      const ledger = panel.getByRole('region', { name: 'Ledger' });
      const critical = ledger.getByRole('button', { name: /^Critical \d+$/ });
      await pressTo(panel, critical, stops);
      await panel.keyboard.press('Enter');
      await expect(critical).toHaveAttribute('aria-pressed', 'true');
      const criticalRows = await ghostRows(panel).count();
      await expect
        .poll(announced)
        .toContainEqual(`Showing ${String(criticalRows)} of ${String(total)} ghosts`);
      // Back to all, then through the Ledger to the third row's "Show on page".
      const all = ledger.getByRole('button', { name: /^All \d+$/ }).first();
      await pressTo(panel, all, stops, 'Shift+Tab');
      await panel.keyboard.press('Enter');
      await expect(ghostRows(panel)).toHaveCount(total);
      const third = ghostRows(panel).nth(2);
      const show = third.getByRole('button', { name: 'Show on page' });
      await pressTo(panel, show, stops);
      await panel.keyboard.press('Enter');
      await expect(third).toHaveAttribute('aria-current', 'true');
      await expect.poll(announced).toContainEqual(expect.stringMatching(/^Shown on the page: /));
      await expect(show).toBeFocused();

      // The row's "Copy fix prompt", next after "Show on page", then the serious-and-critical
      // prompt above the list (07-R16): each announces "Copied", and focus stays on the button.
      const copyRow = third.getByRole('button', { name: COPY_ROW_LABEL });
      await pressTo(panel, copyRow, stops);
      await panel.keyboard.press('Enter');
      await expect(third.locator('.panel-copy__done')).toBeVisible();
      await expect(copyRow).toBeFocused();
      const copySevere = ledger.getByRole('button', { name: COPY_SEVERE_LABEL });
      await pressTo(panel, copySevere, stops, 'Shift+Tab');
      await panel.keyboard.press('Enter');
      await expect(ledger.locator('.panel-copy > .panel-copy__done')).toBeVisible();
      await expect(copySevere).toBeFocused();
      await expect
        .poll(async () => (await announced()).filter((t) => t === COPIED_TEXT).length)
        .toBe(2);

      // Clear is above the Ledger: Shift+Tab back to it.
      const clear = panel.getByRole('button', { name: CLEAR_LABEL });
      await pressTo(panel, clear, stops, 'Shift+Tab');
      await panel.keyboard.press('Enter');
      await expect.poll(announced).toContainEqual(CLEARED_TEXT);
      await expect(marksLine(panel)).toHaveText(markedText(0));
      await expect(clear).toBeFocused();

      // The JSON report, from the keyboard.
      const json = panel.getByRole('button', { name: 'Download JSON' });
      await pressTo(panel, json, stops);
      const [file] = await Promise.all([
        panel.waitForEvent('download'),
        panel.keyboard.press('Enter'),
      ]);
      const report = parsed(readFileSync(await file.path(), 'utf8'));

      // No trap: on to the footer's last control, then Shift+Tab all the way back to the skip link.
      const limits = panel.getByText('Read the limits', { exact: true });
      await pressTo(panel, limits, stops);
      await pressTo(panel, skip, stops, 'Shift+Tab', 400);

      const pageFocusAfter = await tab.evaluate(() => document.activeElement?.outerHTML ?? null);
      const focusLog = await tab.evaluate(
        () => (window as unknown as { __focusLog: string[] }).__focusLog,
      );
      const pointer = await panel.evaluate(
        () => (window as unknown as { __pointerEvents: string[] }).__pointerEvents,
      );
      // Positive controls, after the flow: both recorders see what they are there to see.
      await tab.locator('a[href="#hours"]').first().focus();
      const focusControl = await tab.evaluate(
        () => (window as unknown as { __focusLog: string[] }).__focusLog.length,
      );
      await panel.mouse.move(5, 5);
      await panel.mouse.down();
      await panel.mouse.up();
      const pointerControl = await panel.evaluate(
        () => (window as unknown as { __pointerEvents: string[] }).__pointerEvents.length,
      );
      const visited = stops.filter((s) => s.tag !== 'BODY');
      const unringed = visited.filter((s) => s.ring !== RING);
      record('keyboard', {
        stops: stops.length,
        tags: [...new Set(visited.map((s) => s.tag))],
        unringed,
        bodyStops: stops.length - visited.length,
        total,
        criticalRows,
        reportGhosts: report.counts.total,
        fileName: file.suggestedFilename(),
        pageFocusBefore,
        pageFocusAfter,
        focusLog,
        pointer,
        focusControl,
        pointerControl,
        announced: await announced(),
      });

      expect(unringed).toEqual([]);
      expect(criticalRows).toBeGreaterThan(0);
      expect(criticalRows).toBeLessThan(total);
      expect(report.counts.total).toBe(total);
      expect(file.suggestedFilename()).toMatch(/-report\.json$/);
      // Focus never went into the page: no focus event there, and its focus is where it was.
      expect(focusLog).toEqual([]);
      expect(pageFocusAfter).toBe(pageFocusBefore);
      expect(pointer).toEqual([]);
      expect(focusControl).toBeGreaterThan(0);
      expect(pointerControl).toBeGreaterThan(0);
    } finally {
      await ext.context.close();
    }
  });
});
