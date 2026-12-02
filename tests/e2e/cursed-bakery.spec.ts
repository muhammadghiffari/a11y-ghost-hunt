// Gate G2: the app audits the Cursed Bakery in the sandbox and lists real ghosts (spec 01
// tasks 9 and 10), plus the checks of spec 01 task 11 (byte-identical reports, demo timing).
import { expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';
import { AUDIT_TIMEOUT_MS, AXE_TAGS, SANDBOX_ATTRIBUTE } from '../../src/core/constants';
import { hauntingLevel, levelSentence } from '../../src/core/level';
import { serializeReport } from '../../src/core/report';
import {
  APP_PATH,
  DEMOS,
  animationsSettled,
  download,
  downloadReport,
  waitForLedger,
} from './app-helpers';
import { recordRequests } from './harness-helpers';

const FRAME = 'iframe[title="Audited page"]';

async function hauntTheBakery(page: Page): Promise<void> {
  await page.goto(APP_PATH);
  await page.getByRole('button', { name: 'Haunt the Cursed Bakery' }).click();
  await waitForLedger(page);
}

/** axe on the app itself, with the product's tags. The audited frame is not the app. */
async function appViolations(page: Page): Promise<string[]> {
  // The steady state: a Ledger row that is still fading in has a lower contrast for a moment.
  await animationsSettled(page);
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(
    async (tags) => {
      const run = (window as unknown as { axe: typeof axe }).axe.run;
      const result = await run(document, {
        runOnly: { type: 'tag', values: tags },
        iframes: false,
      });
      return result.violations.map(
        (v) => `${v.id} (${String(v.impact)}): ${JSON.stringify(v.nodes.map((n) => n.target))}`,
      );
    },
    [...AXE_TAGS],
  );
  return violations;
}

test.describe('Cursed Bakery flow (gate G2)', () => {
  test('one click audits the demo in the sandbox and lists real ghosts and Shadows', async ({
    page,
    baseURL,
  }) => {
    const requests = await recordRequests(page, baseURL ?? 'http://localhost:4173');
    await hauntTheBakery(page);

    // It ran in the locked-down frame, with a fresh nonce in the CSP.
    const frame = page.locator(FRAME);
    await expect(frame).toHaveAttribute('sandbox', SANDBOX_ATTRIBUTE);
    expect(await frame.getAttribute('srcdoc')).toMatch(/script-src 'nonce-[0-9a-f]{32}'/);

    // Every ghost row shows species, rule, impact and WCAG criteria as text.
    const ledger = page.getByRole('region', { name: 'Ledger' });
    const rows = ledger.getByRole('list', { name: 'Ghosts' }).getByRole('listitem');
    const { text, report } = await downloadReport(page);
    await expect(rows).toHaveCount(report.counts.total);
    expect(report.counts.total).toBeGreaterThan(0);
    const expectRow = async (heading: string, impact: string, wcag: string): Promise<void> => {
      const row = rows.filter({ has: page.getByRole('heading', { level: 3, name: heading }) });
      await expect(row.first()).toContainText(`Impact${impact}`);
      await expect(row.first()).toContainText(`WCAG${wcag}`);
    };
    await expectRow('Nameless: image-alt', 'Critical', '1.1.1');
    await expectRow('Faded: color-contrast', 'Serious', '1.4.3');
    await expectRow('Faded: link-in-text-block', 'Serious', '1.4.1');
    await expectRow('Lost: list', 'Serious', '1.3.1');

    // The list is the report: same ids, same order, from real axe results.
    expect(report.target).toEqual({ name: 'cursed-bakery.html', width: 1280 });
    expect(report.tool.axeVersion).toBe('4.14.1');
    expect(report.ghosts.map((g) => g.id)).toContain('image-alt::li:nth-child(1) > img');
    const headings = await rows.getByRole('heading', { level: 3 }).allTextContents();
    expect(headings).toEqual(report.ghosts.map((g) => `${g.species}: ${g.ruleId}`));

    // Shadows are listed apart and do not count towards the level.
    const shadows = ledger.locator('details.shadow-list');
    await expect(shadows.locator('summary')).toHaveText(
      `Shadows (needs a human look): ${String(report.counts.shadows)}`,
    );
    expect(report.counts.shadows).toBeGreaterThan(0);
    expect(report.level).toBe(hauntingLevel(report.ghosts));
    await expect(ledger).toContainText(levelSentence(report.level));

    // Exported and re-imported, the report is byte for byte the same.
    expect(serializeReport(report)).toBe(text);
    const markdown = await download(page, 'Download Markdown');
    expect(markdown.name).toBe('cursed-bakery-report.md');
    expect(markdown.text).toContain(levelSentence(report.level));

    // The app stays clean with the Ledger on screen, and nothing left the origin.
    expect(await appViolations(page)).toEqual([]);
    expect(requests.foreign()).toEqual([]);
  });
});

test.describe('checkpoint (spec 01 task 11)', () => {
  test('the same page audited twice gives byte-identical Report JSON (R7.1)', async ({ page }) => {
    await hauntTheBakery(page);
    const first = (await downloadReport(page)).text;

    await page.getByRole('button', { name: 'Haunt the Cursed Bakery', exact: true }).click();
    await waitForLedger(page);
    const second = (await downloadReport(page)).text;

    await page.reload();
    await page.getByRole('button', { name: 'Haunt the Cursed Bakery' }).click();
    await waitForLedger(page);
    const third = (await downloadReport(page)).text;

    expect(second).toBe(first);
    expect(third).toBe(first);
  });

  test('every bundled demo finishes within AUDIT_TIMEOUT_MS (R7.2)', async ({ page }) => {
    await page.goto(APP_PATH);
    for (const demo of DEMOS) {
      const started = Date.now();
      await page.getByRole('button', { name: `Haunt the ${demo.label}`, exact: true }).click();
      await waitForLedger(page, AUDIT_TIMEOUT_MS);
      const elapsed = Date.now() - started;
      test.info().annotations.push({ type: `${demo.id} ms`, description: String(elapsed) });
      expect(elapsed, demo.id).toBeLessThan(AUDIT_TIMEOUT_MS);
      // The finished run is this demo's, not the one before it.
      expect((await downloadReport(page)).report.target.name).toBe(`${demo.id}.html`);
    }
  });
});
