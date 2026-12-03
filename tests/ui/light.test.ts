import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor, type Rgb } from '../../src/core/color';

// Validates: Requirements 5.1 (spec 04): text and controls stay readable on the decorative light.
//
// The design pass paints two lights from the art: the ghost's teal (--light-ghost) and the
// candle's flame (--light-candle; orange since brand v2). axe measures a gradient at one point at best, so the worst
// case is proven here from the CSS itself, like the fog in art.test.ts:
// - every light is a `color-mix(in oklab, var(--light-*) <amount>, transparent)` layer, with an
//   amount of at most --light-max;
// - lights are painted only in the rules listed in LIGHT_RULES, each an opaque panel or card, so
//   no light ever falls on the bare page where the fog is (fog plus light at full strength would
//   fail: --text-muted 4.46);
// - one kind of light per rule, so the two never stack on one point (both at full strength on a
//   panel would leave --border-control at 2.79);
// - one light at full strength over the page or a panel keeps every text pair at 4.5:1 and every
//   UI pair at 3:1.

const ROOT = new URL('../../', import.meta.url).pathname;
const STYLES = join(ROOT, 'src/ui/styles');
const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');
const TOKENS = strip(readFileSync(join(STYLES, 'tokens.css'), 'utf8'));
const SHEETS = readdirSync(STYLES)
  .filter((f) => f.endsWith('.css') && f !== 'tokens.css')
  .map((f) => ({ file: f, css: strip(readFileSync(join(STYLES, f), 'utf8')) }));

/** The rules allowed to paint a light, and which one. Each is an opaque panel or card. */
const LIGHT_RULES: Record<string, '--light-ghost' | '--light-candle'> = {
  '.demo-card--featured': '--light-candle',
  '.ledger': '--light-candle',
  // The window's light spills onto the Haunted Page panel around it (an opaque panel).
  '.haunted-page--lit .stage-window': '--light-ghost',
};

function declared(name: string): string {
  const value = new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(TOKENS)?.[1]?.trim();
  if (value === undefined) throw new Error(`tokens.css does not declare ${name}`);
  return value;
}

/** Follows var(--x) chains in tokens.css down to a hex value. */
function token(name: string): Rgb {
  let current = name;
  for (let hops = 0; hops < 10; hops += 1) {
    const value = declared(current);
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

/** Source-over of `top` at `alpha` on an opaque `bottom`, 8-bit result, as the browser paints. */
function over(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  const mix = (a: number, b: number): number => Math.round(alpha * a + (1 - alpha) * b);
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b) };
}

const MAX = Number(/^(\d+(?:\.\d+)?)%$/.exec(declared('--light-max'))?.[1] ?? NaN) / 100;

interface Use {
  file: string;
  selector: string;
  light: string;
  amount: number;
  raw: string;
}

/** Every `var(--light-*)` in the component styles, with the rule it is in. */
const USES: Use[] = SHEETS.flatMap(({ file, css }) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selector = '', body = '']) =>
    [...body.matchAll(/[^;]*var\(--light-(?:ghost|candle)\)[^;]*/g)].flatMap(([declaration]) =>
      [
        ...declaration.matchAll(
          /var\((--light-(?:ghost|candle))\)\s*(var\(--light-max\)|\d+(?:\.\d+)?%|[^,)]*)/g,
        ),
      ].map((m) => {
        const amountText = (m[2] ?? '').trim(); // a percentage or exactly var(--light-max)
        const amount =
          amountText === 'var(--light-max)'
            ? MAX
            : Number(/^(\d+(?:\.\d+)?)%$/.exec(amountText)?.[1] ?? NaN) / 100;
        return {
          file,
          selector: selector.trim(),
          light: m[1] ?? '',
          amount,
          raw: declaration.trim(),
        };
      }),
    ),
  ),
);

const TEXT = [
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
const UI = [
  '--border-control',
  '--focus-ring',
  '--impact-critical',
  '--impact-serious',
  '--impact-moderate',
  '--impact-minor',
];

describe('decorative light (design pass)', () => {
  it('reads --light-max from tokens.css, and it is at most 6%', () => {
    expect(MAX).toBeGreaterThan(0);
    expect(MAX).toBeLessThanOrEqual(0.06);
  });

  it('finds a light in every listed rule, so the list is the real one', () => {
    for (const [rule, light] of Object.entries(LIGHT_RULES)) {
      const painted = USES.some(
        (u) =>
          u.light === light &&
          u.selector.split(',').some((s) => s.trim() === rule || s.trim().startsWith(`${rule}:`)),
      );
      expect(painted, `${rule} paints ${light}`).toBe(true);
    }
  });

  it('paints every light as a color-mix toward transparent, at no more than --light-max', () => {
    for (const use of USES) {
      expect(use.raw, `${use.file}: ${use.selector}`).toMatch(
        /color-mix\(\s*in oklab\s*,\s*var\(--light-(?:ghost|candle)\)\s+[^,]+,\s*transparent\s*\)/,
      );
      expect(use.amount, `${use.file}: ${use.selector}`).toBeLessThanOrEqual(MAX);
    }
  });

  it('paints lights only in the listed panels, one kind each, so no two lights stack', () => {
    for (const use of USES) {
      // A rule may list several selectors; each must be an allowed panel with this light.
      for (const part of use.selector.split(',').map((s) => s.trim())) {
        const base = Object.keys(LIGHT_RULES).find(
          (allowed) => part === allowed || part.startsWith(`${allowed}:`),
        );
        expect(base, `${use.file}: "${part}" may not paint a light`).toBeDefined();
        if (base !== undefined) expect(use.light, part).toBe(LIGHT_RULES[base]);
      }
    }
  });

  it('keeps every text pair at 4.5:1 and every UI pair at 3:1 on one light at full strength', () => {
    const results: string[] = [];
    for (const light of ['--light-ghost', '--light-candle']) {
      for (const surface of ['--surface-page', '--surface-panel']) {
        const ground = over(token(light), MAX, token(surface));
        for (const name of TEXT) {
          const ratio = contrastRatio(token(name), ground);
          results.push(`${name} on ${surface} + ${light}: ${ratio.toFixed(2)}`);
          expect(ratio, `${name} on ${surface} + ${light}`).toBeGreaterThanOrEqual(4.5);
        }
        for (const name of UI) {
          expect(
            contrastRatio(token(name), ground),
            `${name} on ${surface} + ${light}`,
          ).toBeGreaterThanOrEqual(3);
        }
      }
    }
    expect(results).toHaveLength(2 * 2 * TEXT.length);
  });

  it('records the worst numbers documented in docs/SPEC_CHANGES.md', () => {
    const at = (name: string, light: string, surface: string): number =>
      Number(contrastRatio(token(name), over(token(light), MAX, token(surface))).toFixed(2));
    // Brand v2 numbers (docs/SPEC_CHANGES.md, "Brand v2"): teal mist and the orange flame.
    expect(at('--text-muted', '--light-ghost', '--surface-panel')).toBe(5.66);
    expect(at('--border-control', '--light-ghost', '--surface-panel')).toBe(3.13);
    expect(at('--text-muted', '--light-candle', '--surface-panel')).toBe(5.97);
    expect(at('--border-control', '--light-candle', '--surface-panel')).toBe(3.3);
  });
});
