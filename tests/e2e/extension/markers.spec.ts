// Spec 07 task 3.5, driven by the real side panel this time: the panel (panel.html?tab=<id>
// opened as a page, design.md "Testing the click") audits a fixture tab on 127.0.0.1 and the real
// content.js draws the markers. The shadow root is closed, so markers are checked in the tab's
// pixels and through the panel's marker count (07-R3.11). Each test prints what it measured on a
// line that starts with "[markers ...]".
// Validates: Requirements 3.2, 3.3, 3.8, 3.9, 3.11, 4.4, 4.5 (spec 07)
import { expect, test, type Page } from '@playwright/test';
import { MAX_MARKERS } from '../../../src/core/constants';
import { OVERLAY_TAG } from '../../../src/extension/constants';
import {
  CAPPED_TEXT,
  CLEARED_TEXT,
  markedText,
} from '../../../src/extension/panel/state/panelText';
import { markerNoticeText } from '../../../src/ui/state/markers';
import { HOST_A, servePages } from './browser';
import {
  GRAY,
  centers,
  finished,
  ghostRows,
  hauntAgain,
  hosts,
  html,
  launchE2E,
  markersAt,
  marksLine,
  openPanel,
  openTab,
  record,
  reportOf,
  rowFor,
  statusLog,
  statusRegion,
  tabIdOf,
} from './panelSession';

const FILTER_URL = `${HOST_A}/markers-filters.html`;
// One critical ghost (image-alt) and one serious ghost (list), far apart on a gray page.
const FILTER_PAGE = html(
  'Markers and filters',
  `<p>An image without a text alternative and a list with a stray child.</p>
   <img id="crit" width="40" height="40">
   <ul id="list"><div>Not a list item</div></ul>`,
  `<style>
    body { margin: 0; background: ${GRAY}; height: 1400px; }
    h1, p { color: #000; margin: 16px; }
    #crit { position: absolute; left: 100px; top: 180px; display: block; }
    #list { position: absolute; left: 400px; top: 300px; width: 120px; height: 40px;
            margin: 0; padding: 0; list-style: none; color: #000; }
  </style>`,
);

const BASIC_URL = `${HOST_A}/markers-basic.html`;
const BASIC_PAGE = html(
  'Three images',
  `<p>Three images without a text alternative, and one button.</p>
   <button type="button">Page button</button>
   <img id="a" width="40" height="40">
   <img id="b" width="40" height="40">
   <img id="c" width="40" height="40">`,
  `<style>
    body { margin: 0; background: ${GRAY}; height: 2600px; }
    h1, p { color: #000; margin: 16px; }
    img { position: absolute; display: block; }
    #a { left: 100px; top: 180px; }
    #b { left: 400px; top: 300px; }
    #c { left: 700px; top: 1800px; }
  </style>`,
);

const GRID_URL = `${HOST_A}/markers-cap.html`;
const GRID_COUNT = MAX_MARKERS + 10;
const GRID_PAGE = html(
  'More ghosts than markers',
  `<div class="grid">${Array.from({ length: GRID_COUNT }, (_, i) => `<img id="g${String(i)}">`).join('')}</div>`,
  `<style>
    body { margin: 0; background: ${GRAY}; }
    h1 { color: #000; margin: 0; padding: 8px 40px; font-size: 20px; }
    .grid { display: grid; grid-template-columns: repeat(10, 40px); gap: 20px; padding: 0 40px; }
    img { display: block; width: 40px; height: 40px; }
  </style>`,
);

const impactButton = (panel: Page, name: string) =>
  panel
    .getByRole('group', { name: 'Impact' })
    .getByRole('button', { name: new RegExp(`^${name}`) });

test.describe('spec 07 task 3.5: the markers, driven by the side panel', () => {
  test('the markers follow the Ledger’s filters, and a second audit with them on the page gives the same ids', async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [FILTER_URL]: { body: FILTER_PAGE } });
      const tab = await openTab(ext.context, FILTER_URL);
      // A host left by an earlier instance of the extension (07 design.md, "main.ts").
      await tab.evaluate((tag) => {
        const stale = document.createElement(tag);
        stale.setAttribute('data-planted', '');
        document.documentElement.append(stale);
      }, OVERLAY_TAG);
      const panel = await openPanel(ext, await tabIdOf(ext.worker, FILTER_URL));
      await finished(panel);
      await expect(marksLine(panel)).toHaveText(markedText(2));
      const hostsAfterAudit = await hosts(tab);

      const [crit, list] = [...(await centers(tab, '#crit')), ...(await centers(tab, '#list'))];
      if (crit === undefined || list === undefined) throw new Error('no fixture elements');
      const spots = [
        { center: crit, impact: 'critical' as const },
        { center: list, impact: 'serious' as const },
      ];
      const all = await markersAt(ext.context, tab, spots);

      await impactButton(panel, 'Critical').click();
      await expect(marksLine(panel)).toHaveText(markedText(1));
      const critical = await markersAt(ext.context, tab, spots);
      await expect(ghostRows(panel)).toHaveCount(1);

      await impactButton(panel, 'All').click();
      await expect(marksLine(panel)).toHaveText(markedText(2));
      const allAgain = await markersAt(ext.context, tab, spots);

      const first = await reportOf(panel);
      const announcements = await hauntAgain(panel);
      await expect(marksLine(panel)).toHaveText(markedText(2));
      const second = await reportOf(panel);
      const afterSecond = await markersAt(ext.context, tab, spots);
      const hostsAfterSecond = await hosts(tab);
      record('markers filters', {
        hostsAfterAudit,
        hostsAfterSecond,
        all,
        critical,
        allAgain,
        afterSecond,
        firstIds: first.ghosts.map((g) => g.id),
        secondIds: second.ghosts.map((g) => g.id),
        announcements,
      });

      expect(first.ghosts.map((g) => [g.ruleId, g.impact, g.target])).toEqual([
        ['image-alt', 'critical', ['#crit']],
        ['list', 'serious', ['#list']],
      ]);
      // The planted host is gone; the one host is the extension's own.
      expect(hostsAfterAudit).toEqual({ total: 1, planted: 0 });
      expect(all.map((m) => m.marked)).toEqual([true, true]);
      expect(critical.map((m) => m.marked)).toEqual([true, false]);
      expect(critical[1]?.bare).toBe(true);
      expect(allAgain.map((m) => m.marked)).toEqual([true, true]);
      // A second audit with the markers on the page (AXE_CONTEXT leaves the host out).
      expect(second.ghosts.map((g) => g.id)).toEqual(first.ghosts.map((g) => g.id));
      expect(afterSecond.map((m) => m.marked)).toEqual([true, true]);
      expect(hostsAfterSecond).toEqual({ total: 1, planted: 0 });
    } finally {
      await ext.context.close();
    }
  });

  test(`more than ${String(MAX_MARKERS)} ghosts: ${String(MAX_MARKERS)} markers and the cap notice in the panel`, async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [GRID_URL]: { body: GRID_PAGE } });
      await openTab(ext.context, GRID_URL);
      const panel = await openPanel(ext, await tabIdOf(ext.worker, GRID_URL));
      await finished(panel);
      await expect(marksLine(panel)).toHaveText(markedText(MAX_MARKERS));
      const notices = await panel.locator('.notices__item').allInnerTexts();
      const rows = await ghostRows(panel).count();
      record('markers cap', { rows, notices, marks: await marksLine(panel).innerText() });

      expect(rows).toBe(GRID_COUNT);
      expect(notices).toEqual([markerNoticeText(MAX_MARKERS, GRID_COUNT)]);
      expect(notices).toEqual([
        'Showing 60 of 70 ghosts on the page. The Ledger lists all of them.',
      ]);
    } finally {
      await ext.context.close();
    }
  });

  test(`Show on page for a ghost past the cap says it has no marker, never "Shown on the page"`, async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [GRID_URL]: { body: GRID_PAGE } });
      const tab = await openTab(ext.context, GRID_URL);
      const panel = await openPanel(ext, await tabIdOf(ext.worker, GRID_URL));
      await finished(panel);
      await expect(marksLine(panel)).toHaveText(markedText(MAX_MARKERS));
      const announced = await statusLog(panel);

      // Ghost order is by target (#g0, #g1, #g10, …, #g9), so the last row is past the cap.
      const report = await reportOf(panel);
      const lastTarget = report.ghosts.at(-1)?.target[0] ?? '';
      const firstTarget = report.ghosts[0]?.target[0] ?? '';
      const lastRow = rowFor(panel, lastTarget);
      await lastRow.getByRole('button', { name: 'Show on page' }).click();
      await expect(statusRegion(panel)).toHaveText(CAPPED_TEXT);
      await expect(lastRow).toHaveAttribute('aria-current', 'true');
      const [lastCenter] = await centers(tab, lastTarget);
      if (lastCenter === undefined) throw new Error(`no ${lastTarget}`);
      const [lastSpot] = await markersAt(ext.context, tab, [
        { center: lastCenter, impact: 'critical' },
      ]);

      // Control: the first row has a marker, so it is "Shown on the page".
      const firstRow = rowFor(panel, firstTarget);
      await firstRow.getByRole('button', { name: 'Show on page' }).click();
      await expect(statusRegion(panel)).toHaveText(
        'Shown on the page: Nameless: image-alt (Critical)',
      );
      const [firstCenter] = await centers(tab, firstTarget);
      if (firstCenter === undefined) throw new Error(`no ${firstTarget}`);
      const [firstSpot] = await markersAt(ext.context, tab, [
        { center: firstCenter, impact: 'critical' },
      ]);
      const lines = await announced();
      record('markers cap show', {
        lastTarget,
        firstTarget,
        lines,
        lastSpot,
        firstSpot,
        marks: await marksLine(panel).innerText(),
      });

      expect(lines.filter((l) => l.startsWith('Shown on the page'))).toHaveLength(1);
      expect(lines[0]).toBe(CAPPED_TEXT);
      // Nothing drawn where the capped ghost is; a marker where the first one is.
      expect(lastSpot?.bare).toBe(true);
      expect(firstSpot?.marked).toBe(true);
      await expect(marksLine(panel)).toHaveText(markedText(MAX_MARKERS));
      await expect(panel.getByRole('alert')).toHaveText('');
    } finally {
      await ext.context.close();
    }
  });

  test('Clear ghosts from the page removes the markers at once', async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [BASIC_URL]: { body: BASIC_PAGE } });
      const tab = await openTab(ext.context, BASIC_URL);
      const panel = await openPanel(ext, await tabIdOf(ext.worker, BASIC_URL));
      await finished(panel);
      await expect(marksLine(panel)).toHaveText(markedText(3));
      const spots = (await centers(tab, '#a, #b')).map((center) => ({
        center,
        impact: 'critical' as const,
      }));
      const before = await markersAt(ext.context, tab, spots);

      await panel.getByRole('button', { name: 'Clear ghosts from the page' }).click();
      await expect(statusRegion(panel)).toHaveText(CLEARED_TEXT);
      await expect(marksLine(panel)).toHaveText(markedText(0));
      const cleared = await markersAt(ext.context, tab, spots);
      const hostsAfterClear = await hosts(tab);
      const rowsAfterClear = await ghostRows(panel).count();

      // "Show on page" after a Clear draws the last audit's markers again.
      await rowFor(panel, '#a').getByRole('button', { name: 'Show on page' }).click();
      await expect(marksLine(panel)).toHaveText(markedText(3));
      const shownAgain = await markersAt(ext.context, tab, spots);
      record('markers clear', { before, cleared, hostsAfterClear, rowsAfterClear, shownAgain });

      expect(before.map((m) => m.marked)).toEqual([true, true]);
      expect(cleared.map((m) => m.bare)).toEqual([true, true]);
      // The empty host stays until the panel closes; the Ledger keeps every row.
      expect(hostsAfterClear.total).toBe(1);
      expect(rowsAfterClear).toBe(3);
      expect(shownAgain.map((m) => m.marked)).toEqual([true, true]);
    } finally {
      await ext.context.close();
    }
  });

  test('the page’s aria snapshot is the same with the markers and the chip the panel asked for', async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [BASIC_URL]: { body: BASIC_PAGE } });
      const tab = await openTab(ext.context, BASIC_URL);
      const aria = () => tab.locator('html').ariaSnapshot();
      const before = await aria();
      const panel = await openPanel(ext, await tabIdOf(ext.worker, BASIC_URL));
      await finished(panel);
      await expect(marksLine(panel)).toHaveText(markedText(3));
      const withMarkers = await aria();
      await rowFor(panel, '#a').getByRole('button', { name: 'Show on page' }).click();
      await expect(statusRegion(panel)).toHaveText(/^Shown on the page: /);
      const withChip = await aria();
      record('markers aria', {
        unchangedWithMarkers: withMarkers === before,
        unchangedWithChip: withChip === before,
        hosts: await hosts(tab),
      });

      expect((await hosts(tab)).total).toBe(1);
      expect(withMarkers).toBe(before);
      expect(withChip).toBe(before);
    } finally {
      await ext.context.close();
    }
  });
});
