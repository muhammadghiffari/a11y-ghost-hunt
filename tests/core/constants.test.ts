import fc from 'fast-check';
import { describe, it } from 'vitest';
import { LEVEL_BANDS } from '../../src/core/constants';

describe('constants', () => {
  it('Property 0: every level from 0 to 100 falls in exactly one band', () => {
    // Feature: 01-audit-engine (scaffold sample; the real Property 12 arrives with level.ts)
    // Validates: Requirements 4.3
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), (level) => {
        const matches = LEVEL_BANDS.filter((band) => level >= band.min && level <= band.max);
        return matches.length === 1;
      }),
    );
  });
});
