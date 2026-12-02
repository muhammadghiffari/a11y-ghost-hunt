import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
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

/** Downloads the JSON report and reads it back with the app's own parser. */
export async function downloadReport(page: Page): Promise<{ text: string; report: Report }> {
  const { text } = await download(page, 'Download JSON');
  const parsed = parseReport(text);
  if (!parsed.ok) throw new Error(parsed.error);
  return { text, report: parsed.value };
}
