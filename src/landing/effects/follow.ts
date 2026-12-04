/**
 * The arithmetic of the opt-in Effects (spec 06 Requirement 12), kept pure so it is tested in
 * Node: easing toward a target, the depth of each parallax layer, and the limit on click rings.
 * The DOM side is runtime.ts.
 */

/** Moves `from` toward `to`: about 63% of the way per `tau` seconds, whatever the frame rate. */
export function approach(from: number, to: number, dt: number, tau: number): number {
  if (!(tau > 0) || !(dt > 0)) return to;
  return from + (to - from) * (1 - Math.exp(-dt / tau));
}

/** The layers that move with depth. The names are the values of `data-parallax`. */
export type ParallaxKind = 'hero-image' | 'hero-glow' | 'hero-card' | 'yard-sky' | 'yard-near';

export interface Depth {
  /** Pixels of vertical travel from one end of the section's pass through the viewport to the other, half each way. */
  scroll: number;
  /** Pixels of travel with the pointer at the edge of the viewport, each axis. */
  pointerX: number;
  pointerY: number;
  /** The layer is drawn this much larger, so its travel never shows its edge. */
  scale: number;
}

/**
 * Small on purpose: no layer travels more than 32 px, and no text moves with the scroll (the trial
 * cards move with the pointer only, a few pixels).
 */
export const DEPTHS: Readonly<Record<ParallaxKind, Depth>> = {
  'hero-image': { scroll: 32, pointerX: 12, pointerY: 8, scale: 1.08 },
  'hero-glow': { scroll: 24, pointerX: -18, pointerY: -10, scale: 1 },
  'hero-card': { scroll: 0, pointerX: 5, pointerY: 4, scale: 1 },
  'yard-sky': { scroll: 20, pointerX: 8, pointerY: 4, scale: 1.06 },
  'yard-near': { scroll: -16, pointerX: 14, pointerY: 6, scale: 1 },
};

export const MAX_TRAVEL_PX = 32;

export function isParallaxKind(value: string | undefined): value is ParallaxKind {
  return value !== undefined && Object.hasOwn(DEPTHS, value);
}

const clamp = (v: number, limit: number): number =>
  Number.isFinite(v) ? Math.max(-limit, Math.min(limit, v)) : 0;

export interface Offset {
  x: number;
  y: number;
}

/**
 * Where a layer sits, in pixels from its place in the layout.
 * - `pass`: how far its section has moved through the viewport, -1 as it enters at the bottom,
 *   1 as it leaves at the top (0 when scroll parallax is off).
 * - `pointer`: the pointer over the viewport, each axis -1 to 1 (0, 0 when there is none).
 * - `factor`: a per-element multiplier (the three trial cards sit at three depths).
 * - `box`: the layer's size, so a scaled layer never travels past the room its scale leaves.
 */
export function parallaxOffset(
  kind: ParallaxKind,
  pass: number,
  pointer: Offset,
  factor: number,
  box: { width: number; height: number },
): Offset {
  const d = DEPTHS[kind];
  const f = Number.isFinite(factor) ? Math.max(0, Math.min(2, factor)) : 1;
  const roomX = d.scale > 1 ? ((d.scale - 1) / 2) * box.width : MAX_TRAVEL_PX;
  const roomY = d.scale > 1 ? ((d.scale - 1) / 2) * box.height : MAX_TRAVEL_PX;
  const p = clamp(pass, 1);
  const x = d.pointerX * clamp(pointer.x, 1) * f;
  const y = ((d.scroll * p) / 2 + d.pointerY * clamp(pointer.y, 1)) * f;
  return {
    x: clamp(x, Math.min(roomX, MAX_TRAVEL_PX)),
    y: clamp(y, Math.min(roomY, MAX_TRAVEL_PX)),
  };
}

/** How far a box has passed through the viewport: -1 entering at the bottom, 1 leaving at the top. */
export function passOf(top: number, height: number, viewportHeight: number): number {
  const span = viewportHeight + height;
  if (!(span > 0)) return 0;
  const t = (viewportHeight - top) / span;
  return clamp(t * 2 - 1, 1);
}

/**
 * A click ring at most every RING_GAP_MS: never more than three a second, however fast the
 * clicks (WCAG 2.3.1 allows three flashes a second; a ring is far smaller than a flash anyway).
 */
export const RING_GAP_MS = 340;

export function ringAllowed(now: number, lastRing: number): boolean {
  return now - lastRing >= RING_GAP_MS;
}

/** The spirits hover above and beside the pointer, each a little further behind the one before. */
export const SPIRIT_TRAIL: readonly { dx: number; dy: number; tau: number }[] = [
  { dx: -26, dy: -30, tau: 0.12 },
  { dx: 24, dy: -46, tau: 0.2 },
  { dx: -6, dy: -66, tau: 0.3 },
];

/** The lantern's own lag behind the pointer, in seconds (time constant). */
export const LANTERN_TAU = 0.09;
/** Layers ease toward their place with this time constant. */
export const LAYER_TAU = 0.14;
/** The spirits fade out after the pointer has rested this long. */
export const SPIRIT_IDLE_MS = 1400;
