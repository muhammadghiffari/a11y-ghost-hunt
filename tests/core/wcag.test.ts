import { describe, expect, it } from 'vitest';
import { extractWcag } from '../../src/core/wcag';

// Validates: Requirements 3.4 (spec 01). Example cases; Property 8 (optional) is not written yet.
describe('extractWcag (R3.4)', () => {
  it('turns a success-criterion tag into a dotted number', () => {
    expect(extractWcag(['cat.color', 'wcag2aa', 'wcag143', 'TTv5', 'EN-301-549'])).toEqual([
      '1.4.3',
    ]);
  });

  it('ignores level tags and anything that is not exactly wcag plus 3 or 4 digits', () => {
    expect(
      extractWcag([
        'wcag2a',
        'wcag2aa',
        'wcag21a',
        'wcag21aa',
        'wcag22aa',
        'best-practice',
        'WCAG143',
        'wcag143a',
        'xwcag143',
        'wcag14',
        'wcag14100',
        'wcag 143',
        '',
      ]),
    ).toEqual([]);
  });

  it('sorts numerically, so 1.4.3 comes before 1.4.10, and removes duplicates', () => {
    expect(
      extractWcag(['wcag1410', 'wcag412', 'wcag143', 'wcag111', 'wcag143', 'wcag244']),
    ).toEqual(['1.1.1', '1.4.3', '1.4.10', '2.4.4', '4.1.2']);
  });

  it('reads two-digit criteria such as 2.4.11 and drops a leading zero', () => {
    expect(extractWcag(['wcag2411', 'wcag258', 'wcag1403'])).toEqual(['1.4.3', '2.4.11', '2.5.8']);
  });

  it('returns an empty list for no tags', () => {
    expect(extractWcag([])).toEqual([]);
  });
});
