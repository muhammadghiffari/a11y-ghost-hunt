import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Feature: 04-haunted-ui, Property 10
// Validates: Requirements 5.1

const ROOT = new URL('../../', import.meta.url).pathname;
const TOKENS_CSS = readFileSync(join(ROOT, 'src/ui/styles/tokens.css'), 'utf8');
/**
 * The verified contrast table. Brand v2 (2026-12-03) changed the primitive values, and specs and
 * steering are not edited from a build branch, so the table that matches tokens.css is the
 * proposed replacement in docs/SPEC_CHANGES.md, under VERIFIED_HEADING. When the author moves it
 * into .kiro/steering/design-system.md, point VERIFIED_SOURCE back there; the check is the same.
 */
const VERIFIED_SOURCE = 'docs/SPEC_CHANGES.md';
const VERIFIED_HEADING = '### Verified contrast, brand v2 (proposed for design-system.md)';
const VERIFIED_DOC = readFileSync(join(ROOT, VERIFIED_SOURCE), 'utf8');
const VERIFIED_TABLE = ((): string => {
  const start = VERIFIED_DOC.indexOf(VERIFIED_HEADING);
  if (start < 0) return '';
  const rest = VERIFIED_DOC.slice(start + VERIFIED_HEADING.length);
  const next = rest.search(/^#/m);
  return next < 0 ? rest : rest.slice(0, next);
})();

// --- Reading tokens.css (so a changed hex value is caught) ---

function readCustomProperties(css: string): Map<string, string> {
  const props = new Map<string, string>();
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const match of withoutComments.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    const [, name, value] = match;
    if (name !== undefined && value !== undefined) props.set(name, value.trim());
  }
  return props;
}

const PROPS = readCustomProperties(TOKENS_CSS);

/** Follows var(--x) chains down to a hex value. Throws on a token that is missing. */
function resolveHex(name: string): string {
  let current = name;
  for (let hops = 0; hops < 10; hops += 1) {
    const value = PROPS.get(current);
    if (value === undefined) throw new Error(`tokens.css does not declare ${current}`);
    const reference = /^var\((--[\w-]+)\)$/.exec(value);
    if (reference?.[1] !== undefined) {
      current = reference[1];
      continue;
    }
    if (!/^#[0-9a-f]{6}$/i.test(value)) {
      throw new Error(`${name} resolves to "${value}", expected a 6 digit hex color`);
    }
    return value;
  }
  throw new Error(`${name}: var() chain is too long or circular`);
}

// --- WCAG 2.x contrast ---

function channel(byte: number): number {
  const c = byte / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Euclidean distance in OKLab (Björn Ottosson's matrices), from sRGB hex. */
function oklabDistance(a: string, b: string): number {
  const lab = (hex: string): [number, number, number] => {
    const [r, g, bl] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16))) as [
      number,
      number,
      number,
    ];
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

// --- The pair list: "Contrast pairs" in .kiro/steering/design-system.md, by semantic name ---

const SURFACES = ['--surface-page', '--surface-panel', '--surface-raised'] as const;
const IMPACTS = [
  '--impact-critical',
  '--impact-serious',
  '--impact-moderate',
  '--impact-minor',
] as const;

interface Pair {
  foreground: string;
  background: string;
  minimum: 4.5 | 3;
  kind: 'text' | 'ui';
}

function pairs(
  foregrounds: readonly string[],
  backgrounds: readonly string[],
  minimum: 4.5 | 3,
  kind: 'text' | 'ui',
): Pair[] {
  return foregrounds.flatMap((foreground) =>
    backgrounds.map((background) => ({ foreground, background, minimum, kind })),
  );
}

const TEXT_ON_SURFACES = [
  '--text-primary',
  '--text-secondary',
  '--text-muted',
  '--link',
  '--highlight',
  ...IMPACTS,
];
const UI_ON_SURFACES = ['--border-control', '--focus-ring', ...IMPACTS];

const PAIRS: Pair[] = [
  ...pairs(TEXT_ON_SURFACES, SURFACES, 4.5, 'text'),
  ...pairs(['--action-fg'], ['--action-bg', '--action-bg-hover', ...IMPACTS], 4.5, 'text'),
  ...pairs(UI_ON_SURFACES, SURFACES, 3, 'ui'),
];

/**
 * Considered and exempt: a decorative hairline is never the only boundary of a control, and the
 * two decorative lights (design pass) are never text, an edge or a signal. They are only mixed
 * into panel backgrounds at --light-max or less; tests/ui/light.test.ts proves every text and UI
 * pair above still passes on them.
 */
const EXEMPT = ['--border-decor', '--light-ghost', '--light-candle'];

describe('design tokens', () => {
  it('Property 10: The palette meets contrast', () => {
    const failures: string[] = [];
    for (const pair of PAIRS) {
      const ratio = contrast(resolveHex(pair.foreground), resolveHex(pair.background));
      if (ratio < pair.minimum) {
        failures.push(
          `${pair.foreground} on ${pair.background}: ${ratio.toFixed(2)} < ${String(pair.minimum)} (${pair.kind})`,
        );
      }
    }
    expect(failures).toEqual([]);
    // 9 text tokens on 3 surfaces, --action-fg on 6 fills, 6 UI tokens on 3 surfaces.
    expect(PAIRS).toHaveLength(9 * 3 + 6 + 6 * 3);
  });

  it('covers every semantic color role, or lists it as exempt (adding a token needs its pairs)', () => {
    const colorRoles = [...PROPS.keys()].filter((name) => {
      if (!/^--(surface|text|border|action|link|highlight|focus-ring|impact|light)/.test(name)) {
        return false;
      }
      try {
        resolveHex(name);
        return true;
      } catch {
        return false;
      }
    });
    const covered = new Set<string>([
      ...PAIRS.flatMap((p) => [p.foreground, p.background]),
      ...EXEMPT,
    ]);
    expect(colorRoles.filter((name) => !covered.has(name))).toEqual([]);
    // The exempt token must really be a hairline: it fails 3:1 on every surface.
    for (const surface of SURFACES) {
      expect(contrast(resolveHex('--border-decor'), resolveHex(surface))).toBeLessThan(3);
    }
  });

  it('keeps the newly added pairs: muted text, control border, accent-hover, line', () => {
    const has = (fg: string, bg: string): boolean =>
      PAIRS.some((p) => p.foreground === fg && p.background === bg);
    for (const surface of SURFACES) {
      expect(has('--text-muted', surface)).toBe(true);
      expect(has('--border-control', surface)).toBe(true);
    }
    expect(has('--action-fg', '--action-bg-hover')).toBe(true);
    expect(EXEMPT).toContain('--border-decor');
  });

  it('matches the verified table (brand v2, docs/SPEC_CHANGES.md) within rounding', () => {
    expect(VERIFIED_TABLE, `${VERIFIED_HEADING} in ${VERIFIED_SOURCE}`).not.toBe('');
    const columns = ['--bg-0', '--bg-1', '--bg-2'] as const;
    const rows = [
      ...VERIFIED_TABLE.matchAll(
        /^\| ([a-z0-9-]+)(?: \*)?(?: \([^)]*\))? \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \|$/gm,
      ),
    ];
    expect(rows.length).toBeGreaterThanOrEqual(13);
    for (const row of rows) {
      const [, name, ...values] = row;
      if (name === undefined) continue;
      values.forEach((documented, index) => {
        const column = columns[index];
        if (column === undefined) return;
        const actual = contrast(resolveHex(`--${name}`), resolveHex(column));
        expect(Math.abs(actual - Number(documented)), `${name} on ${column}`).toBeLessThanOrEqual(
          0.011,
        );
      });
    }
  });

  it('keeps the action and link orange apart from every impact color (brand v2)', () => {
    // Impact is never color alone (size, border style and a text label carry it), but the
    // orange must not read as one of the impact colors either. Distance in OKLab, where about
    // 0.02 is a just-noticeable difference; 0.08 asks for four times that. Measured on
    // 2026-12-03: the closest pair is --action-bg-hover on --impact-critical, 0.098.
    const failures: string[] = [];
    for (const accent of ['--action-bg', '--action-bg-hover', '--link']) {
      for (const impact of IMPACTS) {
        const distance = oklabDistance(resolveHex(accent), resolveHex(impact));
        if (distance < 0.08) failures.push(`${accent} vs ${impact}: ${distance.toFixed(3)}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('declares the font tokens with system fallbacks (R5.5)', () => {
    for (const token of ['--font-display', '--font-ui', '--font-mono']) {
      const value = PROPS.get(token) ?? '';
      expect(value, token).toMatch(/,\s*[^,]+$/); // at least one fallback after the web font
      expect(value, token).toMatch(/serif|sans-serif|monospace/);
      expect(value, token).not.toMatch(/https?:|url\(/);
    }
  });

  it('sets color-scheme: dark in the base styles', () => {
    const base = readFileSync(join(ROOT, 'src/ui/styles/base.css'), 'utf8');
    expect(base).toMatch(/color-scheme:\s*dark/);
  });
});

describe('component styles use semantic tokens only', () => {
  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((entry) => {
      const full = join(dir, entry);
      return statSync(full).isDirectory() ? walk(full) : [full];
    });
  }
  const files = walk(join(ROOT, 'src/ui')).filter(
    (f) => /\.(css|tsx?)$/.test(f) && !f.endsWith('tokens.css'),
  );
  const PRIMITIVE = /var\(\s*--(?:bg-\d|fg-\d|accent(?:-2|-hover)?|line(?:-strong)?|focus)\s*[,)]/;

  it('finds the style files it is meant to check', () => {
    expect(files.some((f) => f.endsWith('base.css'))).toBe(true);
  });

  for (const file of files) {
    const name = file.slice(ROOT.length);
    it(`${name}: no raw hex, no primitive token, no !important, no outline: none`, () => {
      const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      // Hex in CSS anywhere; in TSX only as a quoted color literal (so "#main" links are fine).
      const hex = file.endsWith('.css') ? /#[0-9a-fA-F]{3,8}\b/ : /['"`]#[0-9a-fA-F]{3,8}['"`]/;
      expect(text).not.toMatch(hex);
      expect(text).not.toMatch(PRIMITIVE);
      expect(text).not.toMatch(/!important/);
      if (file.endsWith('.css')) expect(text).not.toMatch(/outline\s*:\s*(none|0)\b/);
    });
  }
});
