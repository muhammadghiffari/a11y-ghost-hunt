import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import axe from 'axe-core';
import { AXE_TAGS } from '../../src/core/constants';
import { parseReport } from '../../src/core/report';
import type { Report } from '../../src/core/types';

// Must match BASE in playwright.config.ts (the production base path).
export const APP_PATH = '/a11y-ghost-hunt/app/';

export const DEMOS = [
  { id: 'cursed-bakery', label: 'Cursed Bakery' },
  { id: 'haunted-hotel', label: 'Haunted Hotel' },
  { id: 'seance-blog', label: 'Séance Blog' },
] as const;
export type DemoId = (typeof DEMOS)[number]['id'];

/** Waits until the current run has finished and its Ledger is on the page. */
export async function waitForLedger(page: Page, timeout = 15_000): Promise<void> {
  await expect(page.locator('#audit-status')).toContainText('Audit finished', { timeout });
  await expect(page.getByRole('region', { name: 'Ledger' })).toBeVisible();
}

/** Clicks a download button and returns the file's text. */
export async function download(
  page: Page,
  button: string,
): Promise<{ name: string; text: string }> {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: button }).click(),
  ]);
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') };
}

/**
 * Waits until every finite animation (the results reveal, the meter fill) has finished. A row
 * that is still fading in has a lower contrast, which axe would report; the ambient loops (fog,
 * ghost bob) never finish and are left out.
 */
export async function animationsSettled(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getTiming().iterations !== Number.POSITIVE_INFINITY)
      .every((a) => a.playState === 'finished' || a.playState === 'idle'),
  );
}

/** axe on the app with the product's own tags; the audited frame's content is left out (R7.1). */
export async function appAxeViolations(page: Page): Promise<string[]> {
  await animationsSettled(page);
  await page.addScriptTag({ content: axe.source });
  return page.evaluate(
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
}

/** Opens the app at this viewport and haunts the Cursed Bakery. */
export async function hauntBakery(page: Page, width: number, height = 900): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(APP_PATH);
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: 'Haunt the Cursed Bakery', exact: true }).click();
  await waitForLedger(page);
}

/** Downloads the JSON report and reads it back with the app's own parser. */
export async function downloadReport(page: Page): Promise<{ text: string; report: Report }> {
  const { text } = await download(page, 'Download JSON');
  const parsed = parseReport(text);
  if (!parsed.ok) throw new Error(parsed.error);
  return { text, report: parsed.value };
}
