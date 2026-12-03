import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor, type Rgb } from '../../src/core/color';
import { CUTOUTS, HERO_ART, PANORAMA_ART } from '../../src/landing/art';

// Spec 06 R7.2 (the design system's rules on the landing page) and the text-over-image rule of
// round 2: text never sits on a painting without a scrim of at least 85% --surface-page, and the
// worst case it allows (the scrim over pure white) keeps the text at 4.5:1. Panels over art
// (--lp-glass) are held to the same worst case.

const ROOT = new URL('../../', import.meta.url).pathname;
const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');
const LANDING = strip(readFileSync(join(ROOT, 'src/landing/landing.css'), 'utf8'));
const TOKENS = strip(readFileSync(join(ROOT, 'src/ui/styles/tokens.css'), 'utf8'));
const INDEX = readFileSync(join(ROOT, 'index.html'), 'utf8');

function token(name: string): Rgb {
  let current = name;
  for (let hops = 0; hops < 10; hops += 1) {
    const value = new RegExp(`${current}\\s*:\\s*([^;]+);`).exec(TOKENS)?.[1]?.trim();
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

const WHITE: Rgb = { r: 255, g: 255, b: 255 };
function over(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  const mix = (a: number, b: number): number => Math.round(alpha * a + (1 - alpha) * b);
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b) };
}

/** `--name: color-mix(in srgb, var(--surface)) N%, transparent)` -> surface and alpha. */
function mixOf(name: string): { surface: string; alpha: number } {
  const m = new RegExp(
    `${name}:\\s*color-mix\\(\\s*in srgb\\s*,\\s*var\\((--[\\w-]+)\\)\\s+(\\d+)%\\s*,\\s*transparent\\s*\\)`,
  ).exec(LANDING);
  if (m?.[1] === undefined || m[2] === undefined) throw new Error(`landing.css: no ${name}`);
  return { surface: m[1], alpha: Number(m[2]) / 100 };
}

/** The body of the first rule whose selector is exactly `selector` (inside media queries too). */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(LANDING)?.[1] ?? '';
}

describe('landing.css uses the design system only', () => {
  it('has no raw hex, no primitive token, no !important and no outline: none', () => {
    expect(LANDING).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(LANDING).not.toMatch(
      /var\(\s*--(?:bg-\d|fg-\d|accent(?:-2|-hover)?|line(?:-strong)?|focus|ghost-light|candle-light)\s*[,)]/,
    );
    expect(LANDING).not.toMatch(/!important/);
    expect(LANDING).not.toMatch(/outline\s*:\s*(none|0)\b/);
  });

  it('loads no image itself: the art is <img> elements from public/art, same origin', () => {
    expect(LANDING).not.toMatch(/url\(/);
    const art = new Set(readdirSync(join(ROOT, 'public/art')));
    const files = [
      ...HERO_ART.widths.map((w) => w.file),
      ...PANORAMA_ART.widths.map((w) => w.file),
      ...Object.values(CUTOUTS).map((c) => c.file),
    ];
    for (const file of files) {
      expect(file).toMatch(/^[a-z-]+\.webp$/);
      expect(art.has(file), file).toBe(true);
    }
    const loaded = [...INDEX.matchAll(/(?:src|srcset)="([^"]+)"/g)].flatMap((m) =>
      (m[1] ?? '').split(',').map((part) => part.trim().split(/\s+/)[0] ?? ''),
    );
    for (const url of loaded.filter((u) => u.endsWith('.webp'))) {
      expect(url).toMatch(/^\/art\/[a-z-]+\.webp$/);
    }
  });

  it('animates only transform and opacity, and only under no-preference and without the toggle', () => {
    const keyframes = [...LANDING.matchAll(/@keyframes[^{]+\{([\s\S]*?)\}\s*\}/g)];
    expect(keyframes.length).toBeGreaterThan(0);
    for (const [, body] of keyframes) {
      const props = [...(body ?? '').matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      for (const prop of props) expect(['opacity', 'transform']).toContain(prop);
    }
    const transitions = [...LANDING.matchAll(/transition:\s*([^;]+);/g)].map((m) => m[1] ?? '');
    for (const value of transitions) {
      for (const part of value.split(',')) {
        expect(['opacity', 'transform']).toContain(part.trim().split(/\s+/)[0]);
      }
    }
    // Every animation and the reveal's hidden state live in the reduced-motion-aware block.
    const block = LANDING.slice(LANDING.indexOf('@media (prefers-reduced-motion: no-preference)'));
    const outside = LANDING.slice(
      0,
      LANDING.indexOf('@media (prefers-reduced-motion: no-preference)'),
    );
    expect(outside).not.toMatch(/animation\s*:/);
    expect(outside).not.toMatch(/data-reveal='waiting'/);
    for (const selector of block.matchAll(/^\s*(html[^{]+)\{/gm)) {
      expect(selector[1]).toContain("html:not([data-motion='reduced'])");
    }
  });

  it('every ambient animation is a slow swell: at least 800 ms per cycle, never a flash', () => {
    const animations = [...LANDING.matchAll(/animation:\s*[\w-]+\s+(\d+(?:\.\d+)?)(ms|s)\b/g)];
    expect(animations.length).toBeGreaterThan(0);
    for (const [, value, unit] of animations) {
      const ms = Number(value) * (unit === 's' ? 1000 : 1);
      expect(ms).toBeGreaterThanOrEqual(800);
    }
  });
});

describe('text over the paintings', () => {
  const scrim = mixOf('--lp-scrim');
  const glass = mixOf('--lp-glass');
  const ground = (mix: { surface: string; alpha: number }): Rgb =>
    over(token(mix.surface), mix.alpha, WHITE);

  it('declares the scrim at 85% or more of --surface-page, and the glass at 88% or more', () => {
    expect(scrim.surface).toBe('--surface-page');
    expect(scrim.alpha).toBeGreaterThanOrEqual(0.85);
    expect(glass.alpha).toBeGreaterThanOrEqual(0.88);
  });

  it('from 1024 px the hero scrim is solid over the copy column, top to bottom', () => {
    const rules = (selector: string): string[] =>
      [
        ...LANDING.matchAll(new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'g')),
      ].map((m) => (m[1] ?? '').replace(/\s+/g, ' '));
    // The copy's column and the scrim's solid part end at the same place.
    expect(LANDING).toMatch(/--lp-copy-width:\s*min\(40rem,\s*46%\)/);
    expect(LANDING).toMatch(/--lp-copy-end:\s*calc\(var\(--lp-start\) \+ var\(--lp-copy-width\)\)/);
    expect(rules('.lp-hero__copy').some((r) => /width: var\(--lp-copy-width\)/.test(r))).toBe(true);
    // A horizontal band, so it is solid at every height of the hero, whatever the copy's height.
    expect(
      rules('.lp-hero__veil').some((r) =>
        r.includes(
          'linear-gradient( to right, var(--lp-scrim) 0 var(--lp-copy-end), transparent calc(var(--lp-copy-end) + 12rem) )',
        ),
      ),
    ).toBe(true);
    // The veil is above the painting: a later sibling in the same scene.
    expect(INDEX.indexOf('lp-hero__veil')).toBeGreaterThan(INDEX.indexOf('lp-hero__image'));
  });

  it('keeps the hero text at 4.5:1 and the button edges at 3:1 on the worst case', () => {
    const worst = ground(scrim);
    for (const name of ['--text-primary', '--text-secondary', '--highlight']) {
      expect(contrastRatio(token(name), worst), name).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(token('--action-bg'), worst)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(token('--focus-ring'), worst)).toBeGreaterThanOrEqual(3);
    // Recorded (brand v2): --text-primary 13.46, --text-secondary 8.01 at 88%.
    expect(Number(contrastRatio(token('--text-primary'), worst).toFixed(2))).toBe(13.46);
    expect(Number(contrastRatio(token('--text-secondary'), worst).toFixed(2))).toBe(8.01);
  });

  it('keeps text on glass panels and cards at 4.5:1 even over white', () => {
    const worst = ground(glass);
    for (const name of [
      '--text-primary',
      '--text-secondary',
      '--text-muted',
      '--link',
      '--highlight',
    ]) {
      expect(contrastRatio(token(name), worst), name).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(token('--border-control'), worst)).toBeGreaterThanOrEqual(3);
  });

  it('puts the hero cards and the grave names on glass or the scrim', () => {
    expect(rule('.lp-trial-card')).toMatch(/background:\s*var\(--lp-glass\)/);
    expect(rule('.lp-grave__name')).toMatch(/background:\s*var\(--lp-scrim\)/);
  });
});
