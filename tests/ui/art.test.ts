import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor, type Rgb } from '../../src/core/color';

// Validates: Requirements 5.1 (spec 04): the first screen's own text over its art.
//
// axe cannot measure text over a background image, so the worst case is proven here from the
// CSS itself. The scrim between the hero text and the night painting is --surface-page at
// alpha a. The brightest pixel the painting can have is pure white, so the darkest the text
// can see is "the scrim over white"; the text must reach 4.5:1 on that. The fog is checked the
// same way: every one of its banks at full strength, stacked on one point.

const ROOT = new URL('../../', import.meta.url).pathname;
const read = (path: string): string =>
  readFileSync(join(ROOT, path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const TOKENS = read('src/ui/styles/tokens.css');
const ART = read('src/ui/styles/art.css');
const COMPONENTS = read('src/ui/styles/components.css');

const WHITE: Rgb = { r: 255, g: 255, b: 255 };

/** Follows var(--x) chains in tokens.css down to a hex value. */
function token(name: string): Rgb {
  let current = name;
  for (let hops = 0; hops < 10; hops += 1) {
    const match = new RegExp(`${current}\\s*:\\s*([^;]+);`).exec(TOKENS);
    const value = match?.[1]?.trim();
    if (value === undefined) throw new Error(`tokens.css does not declare ${current}`);
    const reference = /^var\((--[\w-]+)\)$/.exec(value);
    if (reference?.[1] !== undefined) {
      current = reference[1];
      continue;
    }
    const parsed = parseColor(value);
    if (!parsed.ok) throw new Error(`${name} resolves to "${value}"`);
    return parsed.value;
  }
  throw new Error(`${name}: var() chain is too long`);
}

/** Source-over compositing of `top` at `alpha` on an opaque `bottom`, in sRGB, 8-bit result
 *  (what the browser paints for a gradient or color-mix with transparent). */
function over(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  const mix = (a: number, b: number): number => Math.round(alpha * a + (1 - alpha) * b);
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b) };
}

// --- The hero scrims (art.css) ---

interface Scrim {
  name: string;
  alpha: number;
}

const SCRIMS: Scrim[] = [
  ...ART.matchAll(
    /(--hero-scrim[\w-]*)\s*:\s*color-mix\(\s*in srgb\s*,\s*var\(--surface-page\)\s+(\d+(?:\.\d+)?)%\s*,\s*transparent\s*\)/g,
  ),
].map((m) => ({ name: m[1] ?? '', alpha: Number(m[2]) / 100 }));

/** Text the hero puts over the scrim: headline and first-run text, promise and privacy line. */
const HERO_TEXT = ['--text-primary', '--text-secondary'] as const;
/** Non-text over the scrim: the lock icon (--link), the first-run rule (--highlight). */
const HERO_UI = ['--link', '--highlight'] as const;

/** The worst case each scrim allows: the darkest color text can sit on is the scrim over white. */
function scrimWorstCase(scrim: Scrim): Rgb {
  return over(token('--surface-page'), scrim.alpha, WHITE);
}

describe('hero scrim over the night painting', () => {
  it('finds both scrims in art.css, and every gradient over the image uses one of them', () => {
    expect(SCRIMS.map((s) => s.name).sort()).toEqual(['--hero-scrim', '--hero-scrim-strong']);
    // Each backdrop rule that paints the image puts a --hero-scrim* layer above it.
    const backdrops = [...ART.matchAll(/background:([^;]*hero-night\.webp[^;]*);/g)];
    expect(backdrops.length).toBeGreaterThanOrEqual(2);
    for (const [, layers] of backdrops) {
      const scrimAt = layers?.search(/var\(--hero-scrim/) ?? -1;
      const imageAt = layers?.indexOf('hero-night.webp') ?? -1;
      expect(scrimAt, 'a scrim layer comes before (above) the image').toBeGreaterThanOrEqual(0);
      expect(scrimAt).toBeLessThan(imageAt);
    }
  });

  it('every scrim is at least 85% --surface-page', () => {
    for (const scrim of SCRIMS) expect(scrim.alpha, scrim.name).toBeGreaterThanOrEqual(0.85);
  });

  it('text on the scrim over pure white reaches 4.5:1, icons and rules 3:1', () => {
    const results: string[] = [];
    for (const scrim of SCRIMS) {
      const ground = scrimWorstCase(scrim);
      for (const name of HERO_TEXT) {
        const ratio = contrastRatio(token(name), ground);
        results.push(`${name} on ${scrim.name}: ${ratio.toFixed(2)}`);
        expect(ratio, `${name} on ${scrim.name}`).toBeGreaterThanOrEqual(4.5);
      }
      for (const name of HERO_UI) {
        expect(
          contrastRatio(token(name), ground),
          `${name} on ${scrim.name}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
    expect(results).toHaveLength(SCRIMS.length * HERO_TEXT.length);
  });

  it('the bare minimum holds too: 85% --surface-page over white (the stated floor)', () => {
    const floor = over(token('--surface-page'), 0.85, WHITE);
    expect(contrastRatio(token('--text-primary'), floor)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(token('--text-secondary'), floor)).toBeGreaterThanOrEqual(4.5);
  });

  it('records the numbers documented in docs/SPEC_CHANGES.md', () => {
    const at = (alpha: number, name: string): number =>
      Number(contrastRatio(token(name), over(token('--surface-page'), alpha, WHITE)).toFixed(2));
    // Brand v2 numbers (docs/SPEC_CHANGES.md, "Brand v2"). The night is darker, so each
    // scrim's worst case is darker too and every number rose.
    expect(at(0.85, '--text-primary')).toBe(12.22);
    expect(at(0.85, '--text-secondary')).toBe(7.27);
    expect(at(0.88, '--text-primary')).toBe(13.46);
    expect(at(0.88, '--text-secondary')).toBe(8.01);
    expect(at(0.92, '--text-primary')).toBe(15.1);
    expect(at(0.92, '--text-secondary')).toBe(8.99);
    // --text-muted is still never used over the scrim. With brand v2 it would pass at the 85%
    // floor (4.66, against 3.98 before), but by a margin too thin to build on.
    expect(at(0.85, '--text-muted')).toBe(4.66);
  });
});

// --- The fog (components.css, .atmosphere__fog) ---

const FOG_RULE = /\.atmosphere__fog\s*\{([^}]*)\}/.exec(COMPONENTS)?.[1] ?? '';
const FOG_BANKS = [
  ...FOG_RULE.matchAll(
    /color-mix\(\s*in oklab\s*,\s*var\((--[\w-]+)\)\s+(\d+(?:\.\d+)?)%\s*,\s*transparent\s*\)/g,
  ),
].map((m) => ({ color: m[1] ?? '', alpha: Number(m[2]) / 100 }));

/** Every bank at its peak, stacked on one point over the page (more than can really happen). */
function fogWorstCase(): Rgb {
  // Paint order: the last listed background layer is painted first.
  return [...FOG_BANKS]
    .reverse()
    .reduce((ground, bank) => over(token(bank.color), bank.alpha, ground), token('--surface-page'));
}

describe('fog behind the first screen', () => {
  it('reads the banks from the fog rule', () => {
    expect(FOG_BANKS.length).toBeGreaterThanOrEqual(3);
  });

  it('every pair of the design-system list still passes where all banks overlap', () => {
    const ground = fogWorstCase();
    const text = [
      '--text-primary',
      '--text-secondary',
      '--text-muted',
      '--link',
      '--highlight',
      '--impact-critical',
      '--impact-serious',
      '--impact-moderate',
      '--impact-minor',
    ];
    const ui = [
      '--border-control',
      '--focus-ring',
      '--impact-critical',
      '--impact-serious',
      '--impact-moderate',
      '--impact-minor',
    ];
    for (const name of text) {
      expect(contrastRatio(token(name), ground), name).toBeGreaterThanOrEqual(4.5);
    }
    for (const name of ui) {
      expect(contrastRatio(token(name), ground), name).toBeGreaterThanOrEqual(3);
    }
  });

  it('the fade from the hero into the fog keeps the hero text readable', () => {
    // The backdrop fades into the fog at its bottom edge. A mix of two colors is, channel by
    // channel, never lighter than the lighter of the two, and luminance grows with each
    // channel. So text in the fade sees at worst the channel-wise maximum of the scrim over
    // white and the fog's worst case.
    const fog = fogWorstCase();
    for (const scrim of SCRIMS) {
      const hero = scrimWorstCase(scrim);
      const ceiling: Rgb = {
        r: Math.max(fog.r, hero.r),
        g: Math.max(fog.g, hero.g),
        b: Math.max(fog.b, hero.b),
      };
      for (const name of HERO_TEXT) {
        expect(
          contrastRatio(token(name), ceiling),
          `${name}, ${scrim.name}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('records the fog numbers documented in docs/SPEC_CHANGES.md', () => {
    const ground = fogWorstCase();
    const at = (name: string): number => Number(contrastRatio(token(name), ground).toFixed(2));
    // Brand v2 numbers (docs/SPEC_CHANGES.md, "Brand v2").
    expect(at('--text-muted')).toBe(5.79);
    expect(at('--text-secondary')).toBe(9.04);
    expect(at('--border-control')).toBe(3.2);
    expect(at('--impact-critical')).toBe(6.34);
  });
});
