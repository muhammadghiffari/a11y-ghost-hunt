/**
 * Slow light for the graveyard (round 2 of PR #16, required difference 1). The reference's storm
 * flashed the whole screen; this one only swells. Every light level here is a number from 0 to 1
 * that never changes faster than a full swing per SWELL_MIN_MS, so nothing in the scene can
 * flash (WCAG 2.3.1) or jump in brightness. Pure and tested (tests/landing/graveyard).
 */

/** A full swing of any light level takes at least this long. */
export const SWELL_MIN_MS = 800;
/** The steepest change any level here may make, in levels per second (1 / 0.8 s). */
export const MAX_LIGHT_RATE = 1000 / SWELL_MIN_MS;

/** Moonlight breaking through the clouds: rise, hold and fade, in seconds. */
export const CLOUD_SWELL = { rise: 2.4, hold: 1.2, fall: 4 } as const;
/** Seconds between two cloud swells, at least and at most. */
export const CLOUD_GAP = { min: 26, max: 46 } as const;
/** One breath of the lantern in the middle, in seconds. */
export const LANTERN_PERIOD = 4.8;
/** One breath of a spirit's glow, in seconds. */
export const SPIRIT_GLOW_PERIOD = 6;
/** How long a spirit takes to light up when it is selected, or to dim when it is not. */
export const SELECTION_FADE = 1.2;

/** 0 to 1 with zero slope at both ends; the steepest slope is 1.5 at x = 0.5. */
export function smoothstep(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

/** One swell that starts at `start` (seconds): up over `rise`, held, down over `fall`. */
export function swell(
  t: number,
  start: number,
  shape: { rise: number; hold: number; fall: number } = CLOUD_SWELL,
): number {
  const u = t - start;
  if (u <= 0) return 0;
  if (u < shape.rise) return smoothstep(u / shape.rise);
  if (u < shape.rise + shape.hold) return 1;
  return 1 - smoothstep((u - shape.rise - shape.hold) / shape.fall);
}

/** mulberry32: a small seeded generator, so the storm is the same on every visit and in tests. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The start times of the cloud swells up to `until` seconds, the first after one gap. */
export function stormSchedule(seed: number, until: number): number[] {
  const random = seededRandom(seed);
  const starts: number[] = [];
  let at = 0;
  for (;;) {
    at += CLOUD_GAP.min + (CLOUD_GAP.max - CLOUD_GAP.min) * random();
    if (at > until) return starts;
    starts.push(at);
  }
}

/** The moonlight at time t: the swell in progress, if any (swells never overlap). */
export function cloudLight(t: number, schedule: readonly number[]): number {
  let level = 0;
  for (const start of schedule) {
    if (start > t) break;
    level = Math.max(level, swell(t, start));
  }
  return level;
}

/** The lantern's breath at time t, 0 to 1. */
export function lanternLevel(t: number): number {
  return 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / LANTERN_PERIOD);
}

/** A spirit's glow at time t, 0 to 1, offset by its phase so they do not breathe together. */
export function spiritGlow(t: number, phase: number): number {
  return 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / SPIRIT_GLOW_PERIOD + phase);
}

/**
 * Moves a selection level toward its target (1 selected, 0 not) after `dt` seconds, at the pace
 * of a smoothstep over SELECTION_FADE but never faster than MAX_LIGHT_RATE.
 */
export function approach(level: number, target: number, dt: number): number {
  const step = Math.min(MAX_LIGHT_RATE, 1 / SELECTION_FADE) * Math.max(0, dt);
  if (level < target) return Math.min(target, level + step);
  return Math.max(target, level - step);
}
