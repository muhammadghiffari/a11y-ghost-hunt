import { contrastRatio, type Rgb } from '../core/color';
import { CONTRAST_LIGHTNESS_STEP } from '../core/constants';
import type { Result } from '../core/types';

/** Hue in degrees [0, 360), saturation and lightness in 0..100. */
export interface Hsl {
  h: number;
  s: number;
  l: number;
}

const LIGHTNESS_MAX = 100;

/** sRGB to HSL. Grays have hue 0 and saturation 0. */
export function rgbToHsl(c: Rgb): Hsl {
  const r = c.r / 255;
  const g = c.g / 255;
  const b = c.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * LIGHTNESS_MAX };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s: s * 100, l: l * LIGHTNESS_MAX };
}

function toByte(unit: number): number {
  return Math.min(255, Math.max(0, Math.round(unit * 255)));
}

/** HSL (as `rgbToHsl` returns it) to 8-bit sRGB, each channel rounded. */
export function hslToRgb(h: number, s: number, l: number): Rgb {
  const sat = Math.min(1, Math.max(0, s / 100));
  const light = Math.min(1, Math.max(0, l / LIGHTNESS_MAX));
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number): number => {
    const k = (n + h / 30) % 12;
    return light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return { r: toByte(f(0)), g: toByte(f(8)), b: toByte(f(4)) };
}

/**
 * The foreground to write for a `color-contrast` fix (R2.1). A color that already meets the
 * target is returned unchanged. Otherwise every lightness 0, 0.5, ..., 100 with the hue and
 * saturation of `fg` is turned into an 8-bit color, the ones whose contrast against `bg` meets
 * the target are kept, and the one closest to the current lightness wins (ties: the lower
 * lightness). Brute force on purpose (design.md): 201 checks, measured on the final 8-bit color.
 */
export function fixForeground(fg: Rgb, bg: Rgb, target: number): Result<Rgb, 'UNREACHABLE'> {
  if (contrastRatio(fg, bg) >= target) return { ok: true, value: fg };
  const { h, s, l } = rgbToHsl(fg);
  let best: { color: Rgb; distance: number } | null = null;
  const steps = Math.round(LIGHTNESS_MAX / CONTRAST_LIGHTNESS_STEP);
  for (let i = 0; i <= steps; i += 1) {
    const lightness = i * CONTRAST_LIGHTNESS_STEP;
    const candidate = hslToRgb(h, s, lightness);
    if (contrastRatio(candidate, bg) < target) continue;
    const distance = Math.abs(lightness - l);
    // Ascending lightness, so keeping only strictly closer candidates breaks ties low.
    if (best === null || distance < best.distance) best = { color: candidate, distance };
  }
  return best === null ? { ok: false, error: 'UNREACHABLE' } : { ok: true, value: best.color };
}
