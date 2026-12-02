import type { Result } from './types';

/** A color with integer channels 0 to 255. */
export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const HEX_SHORT = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i;
const HEX_LONG = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;
const RGB_FUNCTION = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i;
const CHANNEL_MAX = 255;

function channels(r: number, g: number, b: number): Result<Rgb, 'UNPARSEABLE'> {
  if ([r, g, b].some((c) => !Number.isInteger(c) || c < 0 || c > CHANNEL_MAX)) {
    return { ok: false, error: 'UNPARSEABLE' };
  }
  return { ok: true, value: { r, g, b } };
}

/**
 * `#rgb`, `#rrggbb` or `rgb(r, g, b)` with integer channels and optional spaces (spec 02 R9.1).
 * Anything else is an error value; it never throws (R9.3).
 */
export function parseColor(s: string): Result<Rgb, 'UNPARSEABLE'> {
  const text = s.trim();
  const short = HEX_SHORT.exec(text);
  if (short !== null) {
    const [r, g, b] = short.slice(1).map((h) => parseInt(h + h, 16));
    return channels(r ?? NaN, g ?? NaN, b ?? NaN);
  }
  const long = HEX_LONG.exec(text) ?? RGB_FUNCTION.exec(text);
  if (long !== null) {
    const radix = text.startsWith('#') ? 16 : 10;
    const [r, g, b] = long.slice(1).map((part) => parseInt(part, radix));
    return channels(r ?? NaN, g ?? NaN, b ?? NaN);
  }
  return { ok: false, error: 'UNPARSEABLE' };
}

/** Lowercase `#rrggbb`. */
export function toHex(c: Rgb): string {
  return `#${[c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** The sRGB transfer function, inverted (WCAG 2.x; the threshold axe-core uses). */
function linearize(channel: number): number {
  const c = channel / CHANNEL_MAX;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance, 0 for black and 1 for white (R9.2). */
export function relativeLuminance(c: Rgb): number {
  return 0.2126 * linearize(c.r) + 0.7152 * linearize(c.g) + 0.0722 * linearize(c.b);
}

/** `(L1 + 0.05) / (L2 + 0.05)` with L1 the lighter: symmetric, 1 to 21 (R9.2). */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
