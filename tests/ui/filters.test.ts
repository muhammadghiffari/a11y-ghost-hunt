import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { IMPACTS, SPECIES } from '../../src/core/constants';
import type { Ghost } from '../../src/core/types';
import {
  NO_FILTERS,
  announcementText,
  applyFilters,
  impactCounts,
  speciesOptions,
  type Filters,
} from '../../src/ui/state/filters';
import { ghostList, ledgerFilters } from '../arbitraries';

const g = (impact: Ghost['impact'], species: Ghost['species'], id: string) => ({
  id,
  impact,
  species,
});
const SAMPLE = [
  g('critical', 'Nameless', 'a'),
  g('serious', 'Faded', 'b'),
  g('serious', 'Nameless', 'c'),
  g('minor', 'Faded', 'd'),
];

/** True when `sub` is `list` with some items left out, order kept, nothing new. */
function isSubsequence<T>(sub: readonly T[], list: readonly T[]): boolean {
  let i = 0;
  for (const item of list) if (i < sub.length && sub[i] === item) i += 1;
  return i === sub.length;
}

describe('applyFilters and announcementText (R3.2, R3.3)', () => {
  it('combines the impact and species filters with AND, in ghost order', () => {
    expect(applyFilters(SAMPLE, { impact: 'serious', species: 'all' }).map((x) => x.id)).toEqual([
      'b',
      'c',
    ]);
    expect(applyFilters(SAMPLE, { impact: 'all', species: 'Faded' }).map((x) => x.id)).toEqual([
      'b',
      'd',
    ]);
    expect(applyFilters(SAMPLE, { impact: 'serious', species: 'Faded' }).map((x) => x.id)).toEqual([
      'b',
    ]);
    expect(applyFilters(SAMPLE, { impact: 'moderate', species: 'all' })).toEqual([]);
  });

  it('says "Showing N of M ghosts", singular only for a total of 1', () => {
    expect(announcementText(3, 9)).toBe('Showing 3 of 9 ghosts');
    expect(announcementText(1, 1)).toBe('Showing 1 of 1 ghost');
    expect(announcementText(0, 1)).toBe('Showing 0 of 1 ghost');
    expect(announcementText(1, 2)).toBe('Showing 1 of 2 ghosts');
    expect(announcementText(0, 0)).toBe('Showing 0 of 0 ghosts');
  });

  it('counts each impact button under the species filter', () => {
    expect(impactCounts(SAMPLE, 'all')).toEqual({
      all: 4,
      critical: 1,
      serious: 2,
      moderate: 0,
      minor: 1,
    });
    expect(impactCounts(SAMPLE, 'Faded')).toEqual({
      all: 2,
      critical: 0,
      serious: 1,
      moderate: 0,
      minor: 1,
    });
  });

  it('offers the species the audit found, plus the selected one, in SPECIES order', () => {
    expect(speciesOptions(SAMPLE, NO_FILTERS)).toEqual([
      { species: 'Faded', count: 2 },
      { species: 'Nameless', count: 2 },
    ]);
    expect(speciesOptions(SAMPLE, { impact: 'critical', species: 'Wisp' })).toEqual([
      { species: 'Faded', count: 0 },
      { species: 'Nameless', count: 1 },
      { species: 'Wisp', count: 0 },
    ]);
  });
});

describe('filters: properties', () => {
  it('Property 5: Filtering returns an ordered sub-list', () => {
    // Feature: 04-haunted-ui, Property 5
    // Validates: Requirements 3.2
    fc.assert(
      fc.property(ghostList, ledgerFilters, (ghosts, filters) => {
        const before = structuredClone(ghosts);
        const shown = applyFilters(ghosts, filters);
        expect(ghosts).toEqual(before); // never mutates
        expect(isSubsequence(shown, ghosts)).toBe(true);
        for (const ghost of shown) {
          if (filters.impact !== 'all') expect(ghost.impact).toBe(filters.impact);
          if (filters.species !== 'all') expect(ghost.species).toBe(filters.species);
        }
        // Nothing that matches is left out.
        const matching = ghosts.filter(
          (x) =>
            (filters.impact === 'all' || x.impact === filters.impact) &&
            (filters.species === 'all' || x.species === filters.species),
        );
        expect(shown).toHaveLength(matching.length);
      }),
    );
  });

  it('Property 6: Filters combine as AND, are idempotent and commute', () => {
    // Feature: 04-haunted-ui, Property 6
    // Validates: Requirements 3.2
    fc.assert(
      fc.property(ghostList, ledgerFilters, (ghosts, filters) => {
        const impactOnly: Filters = { impact: filters.impact, species: 'all' };
        const speciesOnly: Filters = { impact: 'all', species: filters.species };
        const combined = applyFilters(ghosts, filters);
        expect(applyFilters(applyFilters(ghosts, impactOnly), speciesOnly)).toEqual(combined);
        expect(applyFilters(applyFilters(ghosts, speciesOnly), impactOnly)).toEqual(combined);
        expect(applyFilters(combined, filters)).toEqual(combined);
      }),
    );
  });

  it('Property 7: "All" is the identity', () => {
    // Feature: 04-haunted-ui, Property 7
    // Validates: Requirements 3.2
    fc.assert(
      fc.property(ghostList, (ghosts) => {
        expect(applyFilters(ghosts, { impact: 'all', species: 'all' })).toEqual(ghosts);
      }),
    );
  });

  it('Property 8: The announcement matches the counts', () => {
    // Feature: 04-haunted-ui, Property 8
    // Validates: Requirements 3.3
    // "Exactly once each" is read as whole numbers: the text holds two numbers, shown then
    // total. (As substrings, "1" is inside "11", and shown may equal total.)
    const counts = fc
      .nat({ max: 10_000 })
      .chain((total) => fc.tuple(fc.nat({ max: total }), fc.constant(total)));
    fc.assert(
      fc.property(counts, ([shown, total]) => {
        const text = announcementText(shown, total);
        expect(text.match(/\d+/g)).toEqual([String(shown), String(total)]);
        expect(/\bghost\b/.test(text)).toBe(total === 1);
        expect(/\bghosts\b/.test(text)).toBe(total !== 1);
      }),
      { examples: [[[1, 1]], [[0, 1]], [[1, 11]], [[0, 0]], [[11, 11]]] },
    );
  });

  it('impact counts add up and match applyFilters', () => {
    fc.assert(
      fc.property(ghostList, fc.constantFrom('all' as const, ...SPECIES), (ghosts, species) => {
        const counts = impactCounts(ghosts, species);
        expect(IMPACTS.reduce((sum, i) => sum + counts[i], 0)).toBe(counts.all);
        for (const impact of IMPACTS) {
          expect(counts[impact]).toBe(applyFilters(ghosts, { impact, species }).length);
        }
      }),
    );
  });
});
