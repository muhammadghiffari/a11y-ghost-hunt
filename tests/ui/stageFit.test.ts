import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { WIDTHS } from '../../src/core/constants';
import { fitScale } from '../../src/ui/state/stageFit';

// Validates: Requirements 1.4 (spec 04): the audited page is scaled to fit the Stage (known issue 1).

describe('fitScale', () => {
  it('shrinks a page wider than the Stage to the Stage width, and never enlarges one', () => {
    expect(fitScale(343, 1280)).toBeCloseTo(343 / 1280, 10);
    expect(fitScale(662, 768)).toBeCloseTo(662 / 768, 10);
    expect(fitScale(662, 375)).toBe(1);
    expect(fitScale(1280, 1280)).toBe(1);
  });

  it('keeps the page at full size until the Stage is measured, and for sizes that are not positive', () => {
    expect(fitScale(null, 1280)).toBe(1);
    expect(fitScale(0, 1280)).toBe(1);
    expect(fitScale(-5, 1280)).toBe(1);
    expect(fitScale(Number.NaN, 1280)).toBe(1);
    expect(fitScale(400, 0)).toBe(1);
  });

  it('the scaled page is never wider than the Stage, and the scale is in (0, 1]', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 4000, noNaN: true }),
        fc.constantFrom(...WIDTHS),
        (available, width) => {
          const scale = fitScale(available, width);
          expect(scale).toBeGreaterThan(0);
          expect(scale).toBeLessThanOrEqual(1);
          expect(width * scale).toBeLessThanOrEqual(available + 1e-9);
          // Fitting is exact whenever the page is wider than the Stage.
          if (width > available) expect(width * scale).toBeCloseTo(available, 9);
        },
      ),
    );
  });
});
