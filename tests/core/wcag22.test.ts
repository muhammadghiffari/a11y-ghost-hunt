import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { extractWcag } from '../../src/core/wcag';
import {
  OBSOLETE_IN_WCAG22,
  WCAG22_CRITERIA,
  understandingUrl,
  wcag22Criterion,
} from '../../src/core/wcag22';
import { WCAG_NAMES } from '../../src/landing/wcagNames';

// Validates: Requirements 4.4 (spec 03). The table was written, not fetched (docs/SOURCES.md);
// these checks are what can be confirmed offline.

const ids = WCAG22_CRITERIA.map((c) => c.id);

function numeric(id: string): number[] {
  return id.split('.').map(Number);
}

describe('WCAG 2.2 criteria table', () => {
  it('has the 86 success criteria of WCAG 2.2, once each, in document order', () => {
    expect(WCAG22_CRITERIA).toHaveLength(86);
    expect(new Set(ids).size).toBe(86);
    const sorted = [...ids].sort((a, b) => {
      const [x, y] = [numeric(a), numeric(b)];
      return (x[0] ?? 0) - (y[0] ?? 0) || (x[1] ?? 0) - (y[1] ?? 0) || (x[2] ?? 0) - (y[2] ?? 0);
    });
    expect(ids).toEqual(sorted);
  });

  it('counts 31 at level A, 24 at AA and 31 at AAA', () => {
    const count = (level: string) => WCAG22_CRITERIA.filter((c) => c.level === level).length;
    expect([count('A'), count('AA'), count('AAA')]).toEqual([31, 24, 31]);
  });

  it('contains the nine criteria new in 2.2', () => {
    for (const id of [
      '2.4.11',
      '2.4.12',
      '2.4.13',
      '2.5.7',
      '2.5.8',
      '3.2.6',
      '3.3.7',
      '3.3.8',
      '3.3.9',
    ]) {
      expect(ids, id).toContain(id);
    }
  });

  it('leaves out 4.1.1 Parsing, which is obsolete in 2.2, and names it as obsolete', () => {
    expect(ids).not.toContain('4.1.1');
    expect(OBSOLETE_IN_WCAG22).toEqual(['4.1.1']);
    expect(wcag22Criterion('4.1.1')).toBeNull();
  });

  it('derives every slug from the name the way the Understanding pages are named', () => {
    for (const c of WCAG22_CRITERIA) {
      const slug = c.name.toLowerCase().replace(/[(),]/g, '').replace(/\s+/g, '-');
      expect(c.slug, c.id).toBe(slug);
    }
  });

  it('builds https Understanding URLs on www.w3.org from the slug', () => {
    for (const c of WCAG22_CRITERIA) {
      expect(understandingUrl(c)).toBe(
        `https://www.w3.org/WAI/WCAG22/Understanding/${c.slug}.html`,
      );
    }
  });

  it('knows every WCAG criterion that the installed axe-core tags a rule with', () => {
    const tagged = new Set(axe.getRules().flatMap((rule) => extractWcag(rule.tags)));
    const unknown = [...tagged].filter(
      (id) => wcag22Criterion(id) === null && !OBSOLETE_IN_WCAG22.includes(id),
    );
    expect(tagged.size).toBeGreaterThan(20);
    expect(unknown).toEqual([]);
  });

  it('agrees with the names the landing page cites', () => {
    for (const [id, name] of Object.entries(WCAG_NAMES)) {
      expect(wcag22Criterion(id)?.name, id).toBe(name);
    }
  });

  it.each(['', '9.9.9', '__proto__', 'constructor', '1.4'])('returns null for %j', (id) => {
    expect(wcag22Criterion(id)).toBeNull();
  });
});
