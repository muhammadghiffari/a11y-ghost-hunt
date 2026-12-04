import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor, type Rgb } from '../../src/core/color';

// Validates: Requirements 12.3, 12.6 (spec 06): the glass header and the lantern keep the page
// readable over anything that passes under them. axe measures one point of a gradient at best,
// and nothing under a backdrop blur, so the worst cases are proven from the CSS, like
// styles.test.ts does for the hero's scrim:
// - the header's glass is --surface-page at alpha a over the brightest possible backdrop, white
//   (a blur only averages what is under it, and saturate() never makes white brighter);
// - the lantern light is painted inside the two paintings, under their scrims and before any
//   text, so it never changes a text pair: what is proven is where it lies.

const ROOT = new URL('../../', import.meta.url).pathname;
const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');
const LANDING = strip(readFileSync(join(ROOT, 'src/landing/landing.css'), 'utf8'));
const TOKENS = strip(readFileSync(join(ROOT, 'src/ui/styles/tokens.css'), 'utf8'));
const WHITE: Rgb = { r: 255, g: 255, b: 255 };

function declared(name: string, css = TOKENS): string {
  const value = new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(css)?.[1]?.trim();
  if (value === undefined) throw new Error(`no ${name}`);
  return value;
}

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

/** `--name: color-mix(in srgb, var(--surface) N%, transparent)` in landing.css. */
function mixOf(name: string): { surface: string; alpha: number } {
  const m = new RegExp(
    `${name}:\\s*color-mix\\(\\s*in srgb\\s*,\\s*var\\((--[\\w-]+)\\)\\s+(\\d+)%\\s*,\\s*transparent\\s*\\)`,
  ).exec(LANDING);
  if (m?.[1] === undefined || m[2] === undefined) throw new Error(`landing.css: no ${name}`);
  return { surface: m[1], alpha: Number(m[2]) / 100 };
}

/** Every rule body for a selector, inside media and supports blocks too. */
function rules(selector: string): string[] {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...LANDING.matchAll(new RegExp(`(?:^|[}\\s,])${escaped}\\s*\\{([^}]*)\\}`, 'gm'))].map(
    (m) => (m[1] ?? '').replace(/\s+/g, ' '),
  );
}

const TEXT = ['--text-primary', '--text-secondary', '--text-muted', '--link', '--highlight'];
const UI = ['--border-control', '--focus-ring', '--action-bg'];

const glass = mixOf('--lp-header-glass');
const headerWorst = over(token(glass.surface), glass.alpha, WHITE);

describe('the glass header', () => {
  it('is --surface-page at 90% or more, and keeps text at 4.5:1 and edges at 3:1 over white', () => {
    expect(glass.surface).toBe('--surface-page');
    expect(glass.alpha).toBeGreaterThanOrEqual(0.9);
    for (const name of TEXT) {
      expect(contrastRatio(token(name), headerWorst), name).toBeGreaterThanOrEqual(4.5);
    }
    for (const name of UI) {
      expect(contrastRatio(token(name), headerWorst), name).toBeGreaterThanOrEqual(3);
    }
    // Recorded (docs/SPEC_CHANGES.md): the nav links and the control edges at 92%.
    expect(Number(contrastRatio(token('--text-secondary'), headerWorst).toFixed(2))).toBe(8.99);
    expect(Number(contrastRatio(token('--border-control'), headerWorst).toFixed(2))).toBe(3.18);
  });

  it('is sticky and blurred only from 1024 px, and solid where backdrop-filter is missing', () => {
    const sticky = rules('.lp-header').find((r) => r.includes('position: sticky'));
    expect(sticky).toBeDefined();
    expect(sticky).toContain('background: var(--lp-header-glass)');
    expect(sticky).toMatch(/backdrop-filter: blur\(\d+px\)/);
    const block = LANDING.slice(LANDING.indexOf('position: sticky') - 400);
    expect(
      block.indexOf('@media (min-width: 1024px) and (min-height: 480px)'),
    ).toBeGreaterThanOrEqual(0);
    expect(LANDING).toMatch(
      /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)\s*\{\s*\.lp-header\s*\{\s*background: var\(--surface-page\);/,
    );
    // Anything scrolled to under the bar stays clear of it; the bar itself has no margin, so
    // focusing its own buttons never scrolls the page.
    expect(LANDING).toMatch(
      /\.lp-main,\s*\.lp-main \*,\s*\.lp-footer \*\s*\{\s*scroll-margin-top: calc\(4\.75rem \+ var\(--space-4\)\);/,
    );
    expect(LANDING).not.toMatch(/scroll-padding/);
    // The skip link (base.css, z-index 10) stays above the bar.
    expect(sticky).toMatch(/z-index: [0-9];/);
  });
});

describe('the lantern light of the opt-in Effects', () => {
  const read = (file: string): string =>
    readFileSync(join(ROOT, 'src/landing/components', file), 'utf8');
  const HERO = read('LandingHero.tsx');
  const YARD = read('GraveyardIllustration.tsx');

  it('is one --light-candle layer, the only light landing.css paints from the tokens', () => {
    const lantern = rules('.lp-lantern').join(' ');
    expect(lantern).toMatch(
      /color-mix\(\s*in oklab,\s*var\(--light-candle\) \d+%,\s*transparent\s*\)/,
    );
    expect(lantern).toContain('pointer-events: none');
    // The one other use is the jack-o'-lantern glyph's own fill, an opaque colour, not a light.
    const layers = [
      ...LANDING.matchAll(
        /color-mix\(\s*in oklab,\s*var\(--light-(?:candle|ghost)\)[^)]*transparent/g,
      ),
    ];
    expect(layers).toHaveLength(1);
    // The fixed layer over the page holds no light at all.
    for (const body of [...rules('.lp-fx'), ...rules('.lp-fx__spirit'), ...rules('.lp-fx__ring')]) {
      expect(body).not.toMatch(/--light-/);
    }
  });

  it('lies inside the paintings, under their scrims, so no text and no control edge is on it', () => {
    // The hero: after the image, before the veil (the copy's scrim); the scene is aria-hidden.
    const image = HERO.indexOf('className="lp-hero__image"');
    const light = HERO.indexOf('className="lp-lantern"');
    const veil = HERO.indexOf('className="lp-hero__veil"');
    expect(image).toBeGreaterThan(0);
    expect(light).toBeGreaterThan(image);
    expect(veil).toBeGreaterThan(light);
    expect(HERO).toMatch(/<div className="lp-hero__scene" aria-hidden="true">/);
    // The illustrated graveyard: after the sky, before the trees, the graves and their names.
    const sky = YARD.indexOf('className="lp-yard__sky"');
    const yardLight = YARD.indexOf('className="lp-lantern"');
    const graves = YARD.indexOf('className="lp-yard__graves"');
    expect(yardLight).toBeGreaterThan(sky);
    expect(graves).toBeGreaterThan(yardLight);
    expect(YARD).toMatch(/<div className="lp-yard" aria-hidden="true">/);
    // Neither painting lets the light out: both clip.
    expect(rules('.lp-hero__scene').join(' ')).toContain('overflow: clip');
    expect(LANDING).toMatch(/\.lp-graveyard__stage\s*\{[^}]*overflow: clip/);
  });

  it('the fixed layer is aria-hidden in the markup and never takes the pointer', () => {
    expect(rules('.lp-fx').join(' ')).toContain('pointer-events: none');
    expect(read('EffectsLayer.tsx')).toMatch(/className="lp-fx" aria-hidden="true"/);
  });
});

describe('the opt-in rules in landing.css', () => {
  it('smooth scrolling and the stronger hover lifts exist only under Effects and motion', () => {
    const smooth = [...LANDING.matchAll(/([^{}]+)\{[^{}]*scroll-behavior:\s*smooth/g)].map((m) =>
      (m[1] ?? '').trim(),
    );
    expect(smooth).toEqual(["html:not([data-motion='reduced'])[data-effects='on']"]);
    const block = LANDING.slice(LANDING.indexOf('@media (prefers-reduced-motion: no-preference)'));
    expect(block).toContain('scroll-behavior: smooth');
    for (const m of LANDING.matchAll(/^\s*([^{}\n]*\[data-effects='on'\][^{]*)\{/gm)) {
      expect(m[1]).toContain("html:not([data-motion='reduced'])[data-effects='on']");
    }
  });
});
