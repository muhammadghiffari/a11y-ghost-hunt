import { expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';
import { AXE_TAGS } from '../../src/core/constants';
import { GUIDE_DETAILS_LIST, exampleDocument } from '../../src/exorcism/guidanceDetail';
import { APP_PATH, DEMOS, appAxeViolations, waitForLedger } from './app-helpers';

// Spec 03, Requirement 4.5, in a real browser. Every example of every guide is loaded as a page
// in Chromium and checked with the project's axe-core, the app's tags and its result types,
// including the rules jsdom cannot judge (tests/exorcism/guidanceDetail.examples.test.ts).
// The incorrect markup must be a violation of its rule; the correct markup must pass that rule
// and must not be a violation of any other rule, so it is safe to copy.

/** Same list and reason as in the jsdom test: the fix removes what the rule looks at. */
const FIX_REMOVES_TARGET: ReadonlySet<string> = new Set(['tabindex']);

// A made-up origin, served by the route below, so relative URLs in the examples resolve and
// nothing leaves the machine.
const ORIGIN = 'http://guide-example.test';

interface Outcome {
  violations: string[];
  passes: string[];
  incomplete: string[];
  inapplicable: string[];
}

async function audit(page: Page, html: string): Promise<Outcome> {
  await page.route('**/*', (route) =>
    route.request().url() === `${ORIGIN}/`
      ? route.fulfill({ status: 200, contentType: 'text/html', body: html })
      : route.fulfill({ status: 404, contentType: 'text/plain', body: '' }),
  );
  await page.goto(`${ORIGIN}/`);
  // axe asks every frame for its results, so every frame needs axe.
  for (const frame of page.frames()) await frame.addScriptTag({ content: axe.source });
  return page.evaluate(
    async (tags) => {
      const run = (window as unknown as { axe: typeof axe }).axe.run;
      const r = await run(document, {
        runOnly: { type: 'tag', values: tags },
        resultTypes: ['violations', 'incomplete'],
      });
      const ids = (list: Array<{ id: string }>) => list.map((x) => x.id);
      return {
        violations: ids(r.violations),
        passes: ids(r.passes),
        incomplete: ids(r.incomplete),
        inapplicable: ids(r.inapplicable),
      };
    },
    [...AXE_TAGS],
  );
}

// The guides inside the app (03-R4.3): every section opened, then axe on the app with the
// product's tags, and no sideways scroll at the narrowest width.
for (const width of [375, 1280] as const) {
  test(`the opened guides in the app pass axe at ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(APP_PATH);
    await page.evaluate(() => document.fonts.ready);
    const opened: Record<string, number> = {};
    for (const demo of DEMOS) {
      await page.getByRole('button', { name: `Haunt the ${demo.label}`, exact: true }).click();
      await waitForLedger(page);
      const sections = page.locator('#exorcism .guide details');
      opened[demo.id] = await sections.count();
      for (const summary of await page.locator('#exorcism .guide details > summary').all()) {
        await summary.click();
      }
      await expect(page.locator('#exorcism .guide details:not([open])')).toHaveCount(0);
      expect(await appAxeViolations(page), demo.id).toEqual([]);
      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sideways, demo.id).toBeLessThanOrEqual(0);
    }
    // At least one demo has a manual ghost with a guide, so the check is not empty.
    expect(
      Object.values(opened).some((n) => n > 0),
      JSON.stringify(opened),
    ).toBe(true);
  });
}

test.describe('guide examples under axe-core in Chromium (03-R4.5)', () => {
  for (const detail of GUIDE_DETAILS_LIST) {
    detail.examples.forEach((example, index) => {
      const name = `${example.ruleId} #${String(index + 1)}`;

      test(`${name}: the incorrect markup is a violation of ${example.ruleId}`, async ({
        page,
      }) => {
        const result = await audit(page, exampleDocument(example, 'bad'));
        expect(result.violations).toContain(example.ruleId);
      });

      test(`${name}: the correct markup passes and has no violation at all`, async ({ page }) => {
        const result = await audit(page, exampleDocument(example, 'good'));
        expect(result.violations).toEqual([]);
        expect(result.incomplete).not.toContain(example.ruleId);
        if (
          FIX_REMOVES_TARGET.has(example.ruleId) &&
          result.inapplicable.includes(example.ruleId)
        ) {
          return;
        }
        expect(result.passes).toContain(example.ruleId);
      });
    });
  }
});
