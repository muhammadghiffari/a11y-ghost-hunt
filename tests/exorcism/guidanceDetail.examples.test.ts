// @vitest-environment jsdom
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { AXE_TAGS } from '../../src/core/constants';
import {
  GUIDE_DETAILS_LIST,
  exampleDocument,
  type GuideExample,
} from '../../src/exorcism/guidanceDetail';

// Validates: Requirements 4.5. Every example of every guide goes through the project's axe-core
// with the app's tags and result types (src/runner/runner.js): the incorrect markup must be a
// violation of its rule, and the correct markup must pass that rule (not merely be left out of
// it). tests/e2e/guide-examples.spec.ts runs the same check in Chromium for every example,
// including the ones skipped here.

/**
 * Rules whose examples jsdom cannot judge, with the reason. Each entry's `browserOnly` note says
 * the same; the test below keeps the two lists equal, so nothing is skipped silently.
 */
const JSDOM_SKIP: Readonly<Record<string, string>> = {
  'color-contrast': 'needs rendered colors and layout; jsdom has neither',
  'target-size': 'needs layout to measure targets; jsdom reports every size as zero',
  'scrollable-region-focusable': 'needs layout to see the overflow; jsdom reports no scroll size',
  'link-in-text-block': 'needs rendered colors of the link and its text; jsdom has none',
  'frame-title': 'axe messages every frame, and jsdom frames cannot answer, so axe.run throws',
  'aria-hidden-focus': 'jsdom cannot tell axe whether the element is focusable: always incomplete',
  'page-has-heading-one': 'a page-level result that axe always leaves incomplete in jsdom',
  'landmark-one-main': 'a page-level result that axe always leaves incomplete in jsdom',
  'object-alt': 'axe measures the fallback content to see that the object loaded; jsdom cannot',
};

/**
 * Rules whose fix removes the very thing the rule looks at, so the correct markup leaves axe
 * nothing to check ("inapplicable"). Each such guide also has a pair whose correct markup passes.
 */
const FIX_REMOVES_TARGET: Readonly<Record<string, string>> = {
  tabindex: 'removing a positive tabindex leaves no tabindex for the rule to check',
};

interface RuleOutcome {
  violation: boolean;
  pass: boolean;
  incomplete: boolean;
  inapplicable: boolean;
}

async function outcome(html: string, ruleId: string): Promise<RuleOutcome> {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.replaceChild(
    document.importNode(parsed.documentElement, true),
    document.documentElement,
  );
  const results = await axe.run(document, {
    runOnly: { type: 'tag', values: [...AXE_TAGS] },
    resultTypes: ['violations', 'incomplete'],
  });
  const has = (list: axe.Result[]) => list.some((r) => r.id === ruleId);
  return {
    violation: has(results.violations),
    pass: has(results.passes),
    incomplete: has(results.incomplete),
    inapplicable: has(results.inapplicable),
  };
}

const examples: Array<{ name: string; example: GuideExample; skip: string | undefined }> =
  GUIDE_DETAILS_LIST.flatMap((detail) =>
    detail.examples.map((example, index) => ({
      name: `${example.ruleId} #${String(index + 1)}`,
      example,
      skip: JSDOM_SKIP[example.ruleId],
    })),
  );

describe('guide examples under axe-core in jsdom (R4.5)', () => {
  it('skips exactly the rules whose guide says it needs a browser', () => {
    const browserOnly = GUIDE_DETAILS_LIST.filter((d) => d.browserOnly !== undefined)
      .flatMap((d) => d.rules)
      .sort();
    expect(Object.keys(JSDOM_SKIP).sort()).toEqual(browserOnly);
  });

  for (const { name, example, skip } of examples) {
    if (skip !== undefined) {
      it.skip(`${name}: skipped in jsdom (${skip}); checked in Chromium`, () => undefined);
      continue;
    }
    it(`${name}: the incorrect markup is a violation of ${example.ruleId}`, async () => {
      const result = await outcome(exampleDocument(example, 'bad'), example.ruleId);
      expect(result.violation).toBe(true);
    });
    it(`${name}: the correct markup passes ${example.ruleId}`, async () => {
      const result = await outcome(exampleDocument(example, 'good'), example.ruleId);
      const removed = Object.hasOwn(FIX_REMOVES_TARGET, example.ruleId) && result.inapplicable;
      expect(result).toEqual({
        violation: false,
        pass: !removed,
        incomplete: false,
        inapplicable: removed,
      });
    });
  }

  it.each(Object.keys(FIX_REMOVES_TARGET))(
    'a rule whose fix may remove its target still has a correct example that passes: %s',
    async (ruleId) => {
      const own = examples.filter((e) => e.example.ruleId === ruleId);
      const passes: boolean[] = [];
      // One axe run at a time: axe refuses to start while another run is going.
      for (const e of own)
        passes.push((await outcome(exampleDocument(e.example, 'good'), ruleId)).pass);
      expect(passes).toContain(true);
    },
  );
});
