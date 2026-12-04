// Spec 07 task 3.4: the Overlay's impact colors and font stack equal their tokens in tokens.css,
// the same check Property 6 makes for the ring and chip colors (tests/extension/constants.test.ts).
// The Overlay cannot read tokens.css inside its closed shadow root, so it holds copies; this test
// fails as soon as a token and its copy drift apart.
// Validates: Requirements 3.3, 3.10, 8.5 (spec 07)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor, type Rgb } from '../../../src/core/color';
import { IMPACTS } from '../../../src/core/constants';
import { OVERLAY_RING_COLORS } from '../../../src/extension/constants';
import {
  OVERLAY_FONT_STACK,
  OVERLAY_IMPACT_COLORS,
} from '../../../src/extension/content/overlayColors';

const ROOT = new URL('../../../', import.meta.url).pathname;
const TOKENS_CSS = readFileSync(join(ROOT, 'src/ui/styles/tokens.css'), 'utf8');

/** Custom properties of tokens.css, comments removed. */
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

/** A font list as its family names, quotes and spacing removed. */
function families(stack: string): string[] {
  return stack.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, ''));
}

function color(hex: string): Rgb {
  const parsed = parseColor(hex);
  if (!parsed.ok) throw new Error(`not a color: ${hex}`);
  return parsed.value;
}

describe('Overlay colors and font against tokens.css', () => {
  it('has one color per impact, equal to its --impact-* token', () => {
    expect(Object.keys(OVERLAY_IMPACT_COLORS).sort()).toEqual([...IMPACTS].sort());
    for (const impact of IMPACTS) {
      expect(OVERLAY_IMPACT_COLORS[impact].toLowerCase(), impact).toBe(
        tokenValue(`--impact-${impact}`).toLowerCase(),
      );
    }
  });

  it('keeps every impact border at 3:1 or more against the dark ring it sits on', () => {
    // The impact border is drawn between the dark ring and the dark fill (overlay.ts), so this is
    // the contrast it has whatever the page behind it (design-system.md: UI boundaries >= 3).
    for (const impact of IMPACTS) {
      const ratio = contrastRatio(
        color(OVERLAY_IMPACT_COLORS[impact]),
        color(OVERLAY_RING_COLORS[1]),
      );
      expect(ratio, impact).toBeGreaterThanOrEqual(3);
    }
  });

  it('uses the system stack of --font-ui, without the web font (07-R3.10)', () => {
    const ui = families(tokenValue('--font-ui'));
    const overlay = families(OVERLAY_FONT_STACK);
    expect(ui[0]).toBe('Geist Variable'); // the web font, which the Overlay never loads
    expect(overlay).toEqual(ui.slice(1));
  });
});
