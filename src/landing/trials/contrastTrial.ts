import { contrastRatio, parseColor, toHex, type Rgb } from '../../core/color';
import { extractWcag } from '../../core/wcag';
import { fixForeground, hslToRgb, rgbToHsl } from '../../exorcism/contrast';

/**
 * Trial (c): a slider moves the lightness of a line of text on the Cursed Bakery's cream page.
 * The ratio is the tool's own WCAG 2.x contrast ratio (src/core/color), the criterion comes from
 * axe-core's rule tags through src/core/wcag, and "Exorcise" asks the tool's contrast fix
 * (src/exorcism/contrast) for the nearest passing lightness.
 */
export const TRIAL_BACKGROUND = '#fbf6ee';
/** The hue and saturation of the demo's faint note; only the lightness moves. */
export const TRIAL_HUE = 32;
export const TRIAL_SATURATION = 22;
/** Where the slider starts: readable (5.38:1), so the page starts without a contrast problem. */
export const TRIAL_START_LIGHTNESS = 38;
export const TRIAL_STEP = 0.5;
/** WCAG 1.4.3 for normal text, as axe-core reports it for this text (expectedContrastRatio). */
export const TRIAL_TARGET = 4.5;
/** axe-core tags the color-contrast rule with these; extractWcag turns them into "1.4.3". */
export const CONTRAST_RULE_TAGS = ['cat.color', 'wcag2aa', 'wcag143'] as const;

export interface ContrastReading {
  lightness: number;
  color: string;
  ratio: number;
  /** Rounded down to two decimals, so the text never shows 4.50 for a failing 4.497. */
  shown: string;
  passes: boolean;
}

function background(): Rgb {
  const parsed = parseColor(TRIAL_BACKGROUND);
  return parsed.ok ? parsed.value : { r: 255, g: 255, b: 255 };
}

export function criterion(): string {
  return extractWcag(CONTRAST_RULE_TAGS).join(', ');
}

export function readContrast(lightness: number): ContrastReading {
  const color = hslToRgb(TRIAL_HUE, TRIAL_SATURATION, lightness);
  const ratio = contrastRatio(color, background());
  return {
    lightness,
    color: toHex(color),
    ratio,
    shown: (Math.floor(ratio * 100) / 100).toFixed(2),
    passes: ratio >= TRIAL_TARGET,
  };
}

/**
 * The lightness the contrast fix picks for the current color, snapped onto the slider's 0.5
 * steps (the fix scans in the same steps, CONTRAST_LIGHTNESS_STEP). Null when unreachable.
 */
export function exorcisedLightness(lightness: number): number | null {
  if (readContrast(lightness).passes) return lightness;
  const current = hslToRgb(TRIAL_HUE, TRIAL_SATURATION, lightness);
  const fixed = fixForeground(current, background(), TRIAL_TARGET);
  if (!fixed.ok) return null;
  const hsl = rgbToHsl(fixed.value);
  // The fixed color is an 8-bit rounding of an HSL color, so its lightness may sit off a step
  // of this slider (near white, the 8-bit color even loses its hue and comes back as a gray). Take that step, or the next ones away from the original until one
  // passes; then come back toward the original while it still passes, so the slider lands on
  // its own nearest readable step on the side the fix chose.
  const snapped = Math.round(hsl.l / TRIAL_STEP) * TRIAL_STEP;
  const away = lightness > snapped ? -1 : 1;
  const inRange = (l: number): boolean => l >= 0 && l <= 100;
  let found: number | null = null;
  for (let k = 0; k <= 100 / TRIAL_STEP && found === null; k += 1) {
    const candidate = snapped + away * k * TRIAL_STEP;
    if (inRange(candidate) && readContrast(candidate).passes) found = candidate;
  }
  if (found === null) return null;
  for (;;) {
    const closer: number = found - away * TRIAL_STEP;
    const between = away < 0 ? closer < lightness : closer > lightness;
    if (!between || !inRange(closer) || !readContrast(closer).passes) return found;
    found = closer;
  }
}
