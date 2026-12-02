import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  parseColor,
  relativeLuminance,
  toHex,
  type Rgb,
} from '../../src/core/color';
import { hexColor, rgb } from '../arbitraries';

const BLACK: Rgb = { r: 0, g: 0, b: 0 };
const WHITE: Rgb = { r: 255, g: 255, b: 255 };

describe('parseColor and toHex (spec 02 R9.1, R9.3)', () => {
  it.each([
    ['#ffffff', WHITE],
    ['#FFF', WHITE],
    ['#000', BLACK],
    ['#c4b2a0', { r: 196, g: 178, b: 160 }],
    ['  #C4B2A0 ', { r: 196, g: 178, b: 160 }],
    ['rgb(1, 2, 3)', { r: 1, g: 2, b: 3 }],
    ['rgb(255,255,255)', WHITE],
    ['RGB( 0 , 10 ,200 )', { r: 0, g: 10, b: 200 }],
  ])('%j is %o', (text, expected) => {
    expect(parseColor(text)).toEqual({ ok: true, value: expected });
  });

  it.each([
    '',
    '#',
    '#ff',
    '#ffff',
    '#fffffff',
    '#ggg',
    'red',
    'transparent',
    'rgb(256, 0, 0)',
    'rgb(-1, 0, 0)',
    'rgb(1.5, 2, 3)',
    'rgb(1, 2)',
    'rgba(0, 0, 0, 0.5)',
  ])('%j is an error value', (text) => {
    expect(parseColor(text)).toEqual({ ok: false, error: 'UNPARSEABLE' });
  });

  it('formats lowercase #rrggbb with leading zeros', () => {
    expect(toHex({ r: 0, g: 10, b: 255 })).toBe('#000aff');
    expect(toHex({ r: 196, g: 178, b: 160 })).toBe('#c4b2a0');
  });
});

describe('relativeLuminance and contrastRatio (spec 02 R9.2)', () => {
  it('black is 0, white is 1, black on white is 21', () => {
    expect(relativeLuminance(BLACK)).toBe(0);
    expect(relativeLuminance(WHITE)).toBe(1);
    expect(contrastRatio(BLACK, WHITE)).toBeCloseTo(21, 9);
  });

  it('matches known ratios around the 4.5:1 line', () => {
    const on = (hex: string): number => {
      const parsed = parseColor(hex);
      if (!parsed.ok) throw new Error(hex);
      return contrastRatio(parsed.value, WHITE);
    };
    // #767676 is the lightest gray that passes 4.5:1 on white; #777777 just fails.
    expect(on('#767676')).toBeGreaterThanOrEqual(4.5);
    expect(on('#777777')).toBeLessThan(4.5);
    expect(on('#767676')).toBeCloseTo(4.54, 2);
    expect(on('#777777')).toBeCloseTo(4.48, 2);
    // #949494 is the lightest gray that passes 3:1 on white.
    expect(on('#949494')).toBeGreaterThanOrEqual(3);
    expect(on('#959595')).toBeLessThan(3);
  });
});

describe('color utilities: properties', () => {
  it('Property 7: Contrast ratio laws', () => {
    // Feature: 02-lenses, Property 7
    // Validates: Requirements 9.2
    fc.assert(
      fc.property(rgb, rgb, (a, b) => {
        const ab = contrastRatio(a, b);
        expect(ab).toBe(contrastRatio(b, a));
        expect(ab).toBeGreaterThanOrEqual(1);
        expect(ab).toBeLessThanOrEqual(21 + 1e-9);
        expect(contrastRatio(a, a)).toBe(1);
      }),
    );
    expect(Math.abs(contrastRatio(BLACK, WHITE) - 21)).toBeLessThan(1e-9);
  });

  it('Property 9: Color formatting round trip', () => {
    // Feature: 02-lenses, Property 9
    // Validates: Requirements 9.1, 9.3
    const space = fc.constantFrom('', ' ', '  ', '\t');
    fc.assert(
      fc.property(rgb, space, space, space, space, (c, s1, s2, s3, s4) => {
        expect(parseColor(toHex(c))).toEqual({ ok: true, value: c });
        const fn = `rgb(${s1}${String(c.r)}${s2},${s3}${String(c.g)}, ${String(c.b)}${s4})`;
        expect(parseColor(fn)).toEqual({ ok: true, value: c });
      }),
    );
    // Strings that are not #rgb, #rrggbb or rgb(r, g, b) give an error value and never throw.
    const valid = /^\s*(#[0-9a-f]{3}|#[0-9a-f]{6})\s*$/i;
    fc.assert(
      fc.property(hexColor, (text) => {
        const out = parseColor(text);
        if (valid.test(text)) {
          expect(out.ok).toBe(true);
        } else if (!/^\s*rgb\(/i.test(text)) {
          expect(out).toEqual({ ok: false, error: 'UNPARSEABLE' });
        }
      }),
    );
  });
});
