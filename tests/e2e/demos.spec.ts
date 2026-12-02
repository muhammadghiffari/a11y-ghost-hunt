// Spec 04, Requirement 8: each demo, audited in the app, stays inside its measured budget and
// holds at least one ghost of each Exorcism mode.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { IMPACTS, WIDTHS } from '../../src/core/constants';
import type { Impact } from '../../src/core/types';
import { APP_PATH, DEMOS, type DemoId, downloadReport, waitForLedger } from './app-helpers';

// Measured in the app at 375, 768 and 1280 px (Chromium, axe-core 4.14.1); min and max per impact.
const budgets = JSON.parse(
  readFileSync(new URL('budgets.json', import.meta.url), 'utf8'),
) as Record<DemoId, { before: Record<Impact, [number, number]> }>;

// Recipe modes from .kiro/steering/axe-rules-cheatsheet.md; every other rule is manual. Spec 03
// will own the real plan; this list only checks that each demo gives Exorcism something to do.
const AUTO = [
  'color-contrast',
  'link-in-text-block',
  'meta-viewport',
  'tabindex',
  'scrollable-region-focusable',
];
const ASSISTED = [
  'html-has-lang',
  'document-title',
  'image-alt',
  'button-name',
  'link-name',
  'select-name',
  'label',
];
const modeOf = (ruleId: string): 'auto' | 'assisted' | 'manual' => {
  if (AUTO.includes(ruleId)) return 'auto';
  return ASSISTED.includes(ruleId) ? 'assisted' : 'manual';
};

// The defects each page is written to have (R8.1).
const EXPECTED_RULES: Record<DemoId, readonly string[]> = {
  'cursed-bakery': ['color-contrast', 'image-alt', 'link-in-text-block', 'list'],
  'haunted-hotel': ['label', 'select-name', 'button-name', 'tabindex', 'aria-required-attr'],
  'seance-blog': ['html-has-lang', 'document-title', 'heading-order', 'meta-viewport'],
};

for (const demo of DEMOS) {
  test(`${demo.label}: within budget at every width, with auto, assisted and manual ghosts`, async ({
    page,
  }) => {
    await page.goto(APP_PATH);
    for (const width of WIDTHS) {
      await page.locator(`input[name="viewport-width"][value="${String(width)}"]`).check();
      await page.getByRole('button', { name: `Haunt the ${demo.label}`, exact: true }).click();
      await waitForLedger(page);
      // R8.2: the Sanitizer removed nothing and found nothing external, in the real browser.
      await expect(page.getByRole('complementary', { name: 'Notices' })).toContainText(
        'Nothing was removed and no external resources were found.',
      );

      const { report } = await downloadReport(page);
      expect(report.target).toEqual({ name: `${demo.id}.html`, width });
      const budget = budgets[demo.id].before;
      for (const impact of IMPACTS) {
        const [min, max] = budget[impact];
        const n = report.counts.byImpact[impact];
        expect(n, `${demo.id} at ${String(width)} px, ${impact}`).toBeGreaterThanOrEqual(min);
        expect(n, `${demo.id} at ${String(width)} px, ${impact}`).toBeLessThanOrEqual(max);
      }
      const rules = new Set(report.ghosts.map((g) => g.ruleId));
      expect([...rules]).toEqual(expect.arrayContaining([...EXPECTED_RULES[demo.id]]));
      const modes = new Set([...rules].map(modeOf));
      expect([...modes].sort()).toEqual(['assisted', 'auto', 'manual']);
    }
  });
}
