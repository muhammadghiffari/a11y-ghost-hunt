import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor, type Rgb } from '../../src/core/color';

// Spec 06 R7.2 (the design system's rules on the landing page) and the text-over-image rule:
// the hero copy never sits on the painting without a scrim of at least 85% --surface-page, and
// the worst case it allows (the scrim over pure white) keeps the hero text at 4.5:1.

const ROOT = new URL('../../', import.meta.url).pathname;
const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');
const LANDING = strip(readFileSync(join(ROOT, 'src/landing/landing.css'), 'utf8'));
const TOKENS = strip(readFileSync(join(ROOT, 'src/ui/styles/tokens.css'), 'utf8'));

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

describe('landing.css uses the design system only', () => {
  it('has no raw hex, no primitive token, no !important and no outline: none', () => {
    expect(LANDING).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(LANDING).not.toMatch(
      /var\(\s*--(?:bg-\d|fg-\d|accent(?:-2|-hover)?|line(?:-strong)?|focus|ghost-light|candle-light)\s*[,)]/,
    );
    expect(LANDING).not.toMatch(/!important/);
    expect(LANDING).not.toMatch(/outline\s*:\s*(none|0)\b/);
  });

  it('loads art from the same origin only (public/art through Vite)', () => {
    const urls = [...LANDING.matchAll(/url\(\s*'([^']+)'\s*\)/g)].map((m) => m[1] ?? '');
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(url).toMatch(/^\/art\/[a-z-]+\.webp$/);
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
});

describe('hero copy over the night painting', () => {
  const scrim =
    /--lp-scrim:\s*color-mix\(\s*in srgb\s*,\s*var\(--surface-page\)\s+(\d+)%\s*,\s*transparent\s*\)/.exec(
      LANDING,
    );
  const alpha = Number(scrim?.[1] ?? NaN) / 100;

  it('declares the scrim at 85% or more of --surface-page', () => {
    expect(alpha).toBeGreaterThanOrEqual(0.85);
  });

  it('puts the scrim above the painting wherever the copy can sit on it (from 960 px)', () => {
    const rules = [...LANDING.matchAll(/background:([^;]*hero-night\.webp[^;]*);/g)].map(
      (m) => m[1] ?? '',
    );
    expect(rules).toHaveLength(2);
    // Below 960 px the scene is a band above the copy: no text on it, no scrim needed.
    const wide = rules.find((r) => r.includes('var(--lp-scrim)'));
    expect(wide).toBeDefined();
    const at = wide?.indexOf('var(--lp-scrim)') ?? -1;
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(wide?.indexOf('hero-night.webp') ?? 0);
    // The band below 960 px only adds --surface-page above the image, which can only darken it.
    const narrow = rules.find((r) => !r.includes('var(--lp-scrim)')) ?? '';
    const above = narrow.slice(0, narrow.indexOf('url('));
    expect([...above.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1])).toEqual(['--surface-page']);
  });

  it('keeps the hero text at 4.5:1 and the button edges at 3:1 on the worst case', () => {
    const ground = over(token('--surface-page'), alpha, WHITE);
    for (const name of ['--text-primary', '--text-secondary']) {
      expect(contrastRatio(token(name), ground), name).toBeGreaterThanOrEqual(4.5);
    }
    // The primary action's fill against the ground around it, and the focus ring.
    expect(contrastRatio(token('--action-bg'), ground)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(token('--focus-ring'), ground)).toBeGreaterThanOrEqual(3);
    // Recorded (brand v2): --text-primary 13.46, --text-secondary 8.01 at 88%.
    expect(Number(contrastRatio(token('--text-primary'), ground).toFixed(2))).toBe(13.46);
    expect(Number(contrastRatio(token('--text-secondary'), ground).toFixed(2))).toBe(8.01);
  });

  it('ends the copy where the scrim is still full (the e2e test measures it too)', () => {
    expect(LANDING).toMatch(/--lp-scrim-end:\s*55%/);
    expect(LANDING).toMatch(/width:\s*calc\(var\(--lp-scrim-end\) - var\(--lp-start\)\)/);
  });
});
