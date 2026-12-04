import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { guidanceFor } from '../../src/exorcism/guidance';
import {
  GUIDE_DETAILS,
  GUIDE_DETAILS_LIST,
  guideFor,
  guideTexts,
} from '../../src/exorcism/guidanceDetail';
import { urlsIn } from '../../src/exorcism/guidanceSources';
import { guideRuleIdArb, urlFreeText, urlLikeArb } from '../arbitraries';

describe('detailed guides: properties', () => {
  it('Property 18: The guide lookup is total', () => {
    // Feature: 03-exorcism, Property 18
    // Validates: Requirements 4.2, 4.3
    fc.assert(
      fc.property(guideRuleIdArb, fc.string(), fc.string(), (ruleId, help, helpUrl) => {
        const view = guideFor(ruleId, help, helpUrl);
        expect(view.short).toEqual(guidanceFor(ruleId, help, helpUrl));
        expect(view.detail !== null).toBe(Object.hasOwn(GUIDE_DETAILS, ruleId));
        if (view.detail !== null) expect(view.detail.rules).toContain(ruleId);
      }),
      {
        examples: [
          ['__proto__', '', ''],
          ['BUTTON-NAME', '', ''],
          ['button-name', 'h', 'u'],
        ],
      },
    );
  });

  it('Property 20: No guide text carries a URL outside its sources', () => {
    // Feature: 03-exorcism, Property 20
    // Validates: Requirements 4.4
    // The scanner finds every URL shape, wherever it sits in text...
    fc.assert(
      fc.property(urlFreeText, urlLikeArb, urlFreeText, (before, url, after) => {
        expect(urlsIn(`${before} ${url} ${after}`)).toContain(url);
        expect(urlsIn(`${before}"${url}"${after}`)).toContain(url);
      }),
    );
    // ...and finds nothing in text that cannot hold a URL...
    fc.assert(
      fc.property(urlFreeText, (text) => {
        expect(urlsIn(text)).toEqual([]);
      }),
    );
    // ...so a URL in a guide is one of its own sources (in these guides, there are none).
    for (const detail of GUIDE_DETAILS_LIST) {
      const allowed = new Set(detail.sources.map((s) => s.url));
      const found = guideTexts(detail).flatMap(urlsIn);
      expect(
        found.filter((url) => !allowed.has(url)),
        detail.rules.join(', '),
      ).toEqual([]);
    }
  });
});
