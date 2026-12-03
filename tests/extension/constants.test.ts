import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor, type Rgb } from '../../src/core/color';
import { OVERLAY_CHIP_COLORS, OVERLAY_RING_COLORS } from '../../src/extension/constants';
import { rgb } from '../arbitraries';

const ROOT = new URL('../../', import.meta.url).pathname;
const TOKENS_CSS = readFileSync(join(ROOT, 'src/ui/styles/tokens.css'), 'utf8');

/** Custom properties of tokens.css, read now, so a changed token fails this test. */
function customProperties(css: string): Map<string, string> {
  const props = new Map<string, string>();
  for (const [, name, value] of css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    if (name !== undefined && value !== undefined) props.set(name, value.trim());
  }
  return props;
}

const PROPS = customProperties(TOKENS_CSS);

/** Follows var(--x) chains down to a value. */
function tokenValue(name: string): string {
  let current = name;
  for (let hops = 0; hops < 10; hops += 1) {
    const value = PROPS.get(current);
    if (value === undefined) throw new Error(`tokens.css does not declare ${current}`);
    const reference = /^var\((--[\w-]+)\)$/.exec(value);
    if (reference?.[1] === undefined) return value;
    current = reference[1];
  }
  throw new Error(`${name}: var() chain is too long or circular`);
}

function color(hex: string): Rgb {
  const parsed = parseColor(hex);
  if (!parsed.ok) throw new Error(`not a color: ${hex}`);
  return parsed.value;
}

const [RING_LIGHT, RING_DARK] = OVERLAY_RING_COLORS.map(color) as [Rgb, Rgb];
const CHIP_FG = color(OVERLAY_CHIP_COLORS.fg);
const CHIP_BG = color(OVERLAY_CHIP_COLORS.bg);

describe('overlay colors: properties', () => {
  it('Property 6: Marker rings stay visible on any background', () => {
    // Feature: 07-browser-extension, Property 6
    // Validates: Requirements 3.4, 8.5
    fc.assert(
      fc.property(rgb, (background) => {
        const best = Math.max(
          contrastRatio(RING_LIGHT, background),
          contrastRatio(RING_DARK, background),
        );
        expect(best).toBeGreaterThanOrEqual(3);
      }),
    );
    expect(contrastRatio(RING_LIGHT, RING_DARK)).toBeGreaterThanOrEqual(9);
    expect(contrastRatio(CHIP_FG, CHIP_BG)).toBeGreaterThanOrEqual(4.5);

    // Every overlay color equals its token in tokens.css (07 design.md, "Constants").
    const pairs: Array<[string, string]> = [
      [OVERLAY_RING_COLORS[0], '--focus'],
      [OVERLAY_RING_COLORS[1], '--bg-0'],
      [OVERLAY_CHIP_COLORS.fg, '--text-primary'],
      [OVERLAY_CHIP_COLORS.bg, '--surface-panel'],
    ];
    for (const [constant, token] of pairs) {
      expect(constant.toLowerCase(), token).toBe(tokenValue(token).toLowerCase());
    }
  });

  it('clears 3:1 on all 256 grays, which include the backgrounds where the two rings come closest', () => {
    // The worst background is the luminance at which both rings have the same contrast; random
    // colors rarely land next to it, the full gray ramp always does.
    const ties = Array.from({ length: 256 }, (_, v) => ({ r: v, g: v, b: v })).map((gray) =>
      Math.max(contrastRatio(RING_LIGHT, gray), contrastRatio(RING_DARK, gray)),
    );
    expect(Math.min(...ties)).toBeGreaterThanOrEqual(3);
  });
});
