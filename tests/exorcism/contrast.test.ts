import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor, toHex, type Rgb } from '../../src/core/color';
import { CONTRAST_LIGHTNESS_STEP } from '../../src/core/constants';
import { fixForeground, hslToRgb, rgbToHsl } from '../../src/exorcism/contrast';
import { rgb } from '../arbitraries';
import { numRuns } from '../numRuns';

const WHITE: Rgb = { r: 255, g: 255, b: 255 };
const BLACK: Rgb = { r: 0, g: 0, b: 0 };
const target = fc.constantFrom(3, 4.5);
// Contrast is a security-adjacent promise ("reaches the ratio"), so it runs more than 200 times.
const RUNS = numRuns(2000);

function hex(text: string): Rgb {
  const parsed = parseColor(text);
  if (!parsed.ok) throw new Error(text);
  return parsed.value;
}

function fixed(fg: string, bg: string, ratio: number): string {
  const out = fixForeground(hex(fg), hex(bg), ratio);
  if (!out.ok) throw new Error(`${fg} on ${bg} at ${String(ratio)}: ${out.error}`);
  return toHex(out.value);
}

const GRID = Array.from(
  { length: Math.round(100 / CONTRAST_LIGHTNESS_STEP) + 1 },
  (_, i) => i * CONTRAST_LIGHTNESS_STEP,
);

/**
 * Independent check of "closest lightness": the result's own grid lightness is found by
 * search, and every grid lightness strictly closer to the current one must fail the target.
 */
function isNearestPassing(fg: Rgb, bg: Rgb, ratio: number, result: Rgb): boolean {
  const { h, s, l } = rgbToHsl(fg);
  const same = (c: Rgb): boolean => c.r === result.r && c.g === result.g && c.b === result.b;
  const own = GRID.filter((L) => same(hslToRgb(h, s, L))).map((L) => Math.abs(L - l));
  if (own.length === 0) return false;
  const distance = Math.min(...own);
  return GRID.filter((L) => Math.abs(L - l) < distance).every(
    (L) => contrastRatio(hslToRgb(h, s, L), bg) < ratio,
  );
}

describe('rgbToHsl and hslToRgb', () => {
  it.each([
    [
      { r: 255, g: 0, b: 0 },
      { h: 0, s: 100, l: 50 },
    ],
    [
      { r: 0, g: 255, b: 0 },
      { h: 120, s: 100, l: 50 },
    ],
    [
      { r: 0, g: 0, b: 255 },
      { h: 240, s: 100, l: 50 },
    ],
    [WHITE, { h: 0, s: 0, l: 100 }],
    [BLACK, { h: 0, s: 0, l: 0 }],
  ])('%o is %o', (color, hsl) => {
    expect(rgbToHsl(color)).toEqual(hsl);
    expect(hslToRgb(hsl.h, hsl.s, hsl.l)).toEqual(color);
  });

  it('round-trips every 8-bit color', () => {
    fc.assert(
      fc.property(rgb, (c) => {
        const { h, s, l } = rgbToHsl(c);
        expect(hslToRgb(h, s, l)).toEqual(c);
      }),
    );
  });

  it('lightness 0 is black and 100 is white for any hue and saturation', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 359.99, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        (h, s) => {
          expect(hslToRgb(h, s, 0)).toEqual(BLACK);
          expect(hslToRgb(h, s, 100)).toEqual(WHITE);
        },
      ),
    );
  });
});

describe('fixForeground: examples (R2.1)', () => {
  it('leaves #767676 on white at 4.5:1 alone (4.54, it passes)', () => {
    expect(fixed('#767676', '#ffffff', 4.5)).toBe('#767676');
  });

  it('darkens #777777 on white (4.48) one 0.5 step, to #757575 (4.61)', () => {
    // Lightness 46.5 rounds back to #777777, which still fails; 46.0 is the nearest that passes.
    // #767676 passes too, but its lightness (46.27) is not on the 0.5 grid the spec scans.
    expect(fixed('#777777', '#ffffff', 4.5)).toBe('#757575');
    expect(contrastRatio(hex('#757575'), WHITE)).toBeCloseTo(4.61, 2);
  });

  it('makes #999999 on white a darker gray that passes, and no closer step passes', () => {
    const out = fixed('#999999', '#ffffff', 4.5);
    const color = hex(out);
    expect(color.r).toBe(color.g);
    expect(color.g).toBe(color.b);
    expect(color.r).toBeLessThan(0x99);
    expect(contrastRatio(color, WHITE)).toBeGreaterThanOrEqual(4.5);
    expect(isNearestPassing(hex('#999999'), WHITE, 4.5, color)).toBe(true);
  });

  it('uses 3:1 for large text: #949494 stays, #959595 moves', () => {
    expect(fixed('#949494', '#ffffff', 3)).toBe('#949494');
    const out = hex(fixed('#959595', '#ffffff', 3));
    expect(contrastRatio(out, WHITE)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(out, WHITE)).toBeLessThan(3.1);
  });

  it('lightens text on a dark background', () => {
    const out = hex(fixed('#333333', '#000000', 4.5));
    expect(out.r).toBeGreaterThan(0x33);
    expect(contrastRatio(out, BLACK)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the hue of a colored foreground (Cursed Bakery tagline)', () => {
    const fg = hex('#c4b2a0');
    const bg = hex('#fbf6ee');
    const out = hex(fixed('#c4b2a0', '#fbf6ee', 4.5));
    expect(contrastRatio(fg, bg)).toBeLessThan(4.5);
    expect(contrastRatio(out, bg)).toBeGreaterThanOrEqual(4.5);
    expect(Math.abs(rgbToHsl(out).h - rgbToHsl(fg).h)).toBeLessThan(3);
    expect(isNearestPassing(fg, bg, 4.5, out)).toBe(true);
  });

  it('reaches exactly 21:1 on white only with black', () => {
    expect(fixed('#808080', '#ffffff', 21)).toBe('#000000');
  });

  it('is UNREACHABLE when no lightness meets the target', () => {
    // On mid gray, black reaches 4.68 and white 4.48: 7:1 cannot be met, 4.5:1 can.
    expect(fixForeground(hex('#999999'), hex('#777777'), 7)).toEqual({
      ok: false,
      error: 'UNREACHABLE',
    });
    // 4.5:1 is met only near black: #060606 (lightness 2.5) passes, lightness 3.0 does not.
    expect(fixed('#999999', '#777777', 4.5)).toBe('#060606');
    expect(contrastRatio(hslToRgb(0, 0, 3), hex('#777777'))).toBeLessThan(4.5);
    expect(fixForeground(hex('#000000'), WHITE, 21.5)).toEqual({ ok: false, error: 'UNREACHABLE' });
  });
});

describe('fixForeground: properties', () => {
  it('Property 3: Contrast fix meets the target', () => {
    // Feature: 03-exorcism, Property 3
    // Validates: Requirements 2.1
    fc.assert(
      fc.property(rgb, rgb, target, (fg, bg, ratio) => {
        const out = fixForeground(fg, bg, ratio);
        // Black or white always reaches 4.58:1, so 3:1 and 4.5:1 are always reachable.
        expect(out.ok).toBe(true);
        if (!out.ok) return;
        expect(contrastRatio(out.value, bg)).toBeGreaterThanOrEqual(ratio);
      }),
      { numRuns: RUNS },
    );
  });

  it('Property 4: Contrast fix is the identity when passing, and idempotent', () => {
    // Feature: 03-exorcism, Property 4
    // Validates: Requirements 2.1, 6.2
    fc.assert(
      fc.property(rgb, rgb, target, (fg, bg, ratio) => {
        const out = fixForeground(fg, bg, ratio);
        if (!out.ok) return;
        if (contrastRatio(fg, bg) >= ratio) expect(out.value).toEqual(fg);
        expect(fixForeground(out.value, bg, ratio)).toEqual(out);
      }),
      { numRuns: RUNS },
    );
  });

  it('Property 5: Contrast fix never lowers contrast', () => {
    // Feature: 03-exorcism, Property 5
    // Validates: Requirements 2.1
    fc.assert(
      fc.property(rgb, rgb, target, (fg, bg, ratio) => {
        const out = fixForeground(fg, bg, ratio);
        if (!out.ok) return;
        expect(contrastRatio(out.value, bg)).toBeGreaterThanOrEqual(contrastRatio(fg, bg));
      }),
      { numRuns: RUNS },
    );
  });

  it('picks the passing lightness nearest the current one (no overshoot beyond one 0.5 step)', () => {
    // Validates: Requirements 2.1 ("closest to the current lightness")
    fc.assert(
      fc.property(rgb, rgb, target, (fg, bg, ratio) => {
        fc.pre(contrastRatio(fg, bg) < ratio);
        const out = fixForeground(fg, bg, ratio);
        if (!out.ok) return;
        expect(isNearestPassing(fg, bg, ratio, out.value)).toBe(true);
      }),
      { numRuns: RUNS },
    );
  });
});
