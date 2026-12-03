import type { Species } from '../../core/types';

/**
 * The graveyard's geometry, shared by the 3D scene and its controls. Pure and tested.
 *
 * Ten graves stand on a ring around the centre, one per species in SPECIES order, 36 degrees
 * apart. The camera orbits outside the ring and looks at the centre. Its yaw is in degrees: at
 * yaw 36 * i it stands behind grave i, so that spirit is the nearest one and in the middle of the
 * view, and the next species is to its right. The slider, the turn buttons and dragging all
 * change this one number.
 */

export const SPIRIT_COUNT = 10;
export const SPIRIT_STEP_DEG = 360 / SPIRIT_COUNT;
/** Arrow keys turn a third of the way to the next grave; Page Up and Page Down a whole grave. */
export const KEY_STEP_DEG = 12;

export const RING_RADIUS = 6.2;
/** Where a spirit floats above its grave (the middle of its sprite), and the stone's height. */
export const SPIRIT_HEIGHT = 2.75;
export const STONE_HEIGHT = 2.1;

/** The camera at the two ends of the scroll drift: far as the section enters, near as it leaves. */
export const CAMERA_FAR = { distance: 15.5, height: 4.6 } as const;
export const CAMERA_NEAR = { distance: 12, height: 3.1 } as const;
/** The scroll drift also swings the camera by up to this much either way (owner exception). */
export const DRIFT_YAW_DEG = 7;
export const LOOK_HEIGHT = 1.6;

export type Vec3 = readonly [number, number, number];

export interface CameraPose {
  position: Vec3;
  target: Vec3;
}

const rad = (deg: number): number => (deg * Math.PI) / 180;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (t: number): number => (Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0);

/** Any angle in degrees, as 0 <= yaw < 360. */
export function normalizeYaw(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const r = deg % 360;
  const n = r < 0 ? r + 360 : r;
  return n >= 360 ? 0 : n; // -1e-14 % 360 + 360 rounds to 360
}

/** The yaw that puts spirit `index` in front: 0, 36, ..., 324. */
export function spiritYaw(index: number): number {
  return normalizeYaw(index * SPIRIT_STEP_DEG);
}

/** The signed turn from `from` to `to` the short way round, -180 <= delta < 180. */
export function shortestTurn(from: number, to: number): number {
  return normalizeYaw(to - from + 180) - 180;
}

/** Where grave `index` stands on the ground. */
export function gravePosition(index: number): Vec3 {
  const a = rad(index * SPIRIT_STEP_DEG);
  return [RING_RADIUS * Math.sin(a), 0, RING_RADIUS * Math.cos(a)];
}

/**
 * The camera for a yaw and a scroll drift (0 when the section enters at the bottom of the
 * viewport, 1 when it leaves at the top). Outside the drift range the camera holds its end pose.
 */
export function cameraPose(yawDeg: number, drift: number): CameraPose {
  const d = clamp01(drift);
  const distance = lerp(CAMERA_FAR.distance, CAMERA_NEAR.distance, d);
  const height = lerp(CAMERA_FAR.height, CAMERA_NEAR.height, d);
  const a = rad(normalizeYaw(yawDeg) + lerp(-DRIFT_YAW_DEG, DRIFT_YAW_DEG, d));
  return {
    position: [distance * Math.sin(a), height, distance * Math.cos(a)],
    target: [0, LOOK_HEIGHT, 0],
  };
}

/**
 * The scroll drift of an element from its bounding box: 0 while its top is at or below the
 * bottom of the viewport, 1 once its bottom has passed the top, linear in between.
 */
export function driftFromRect(top: number, height: number, viewportHeight: number): number {
  const span = viewportHeight + height;
  if (!(span > 0)) return 0;
  return clamp01((viewportHeight - top) / span);
}

/** The grave nearest to a yaw, and how far the camera is turned past it (-18 to 18 degrees). */
export function nearestSpirit(yawDeg: number): { index: number; offset: number } {
  const yaw = normalizeYaw(yawDeg);
  const index = Math.round(yaw / SPIRIT_STEP_DEG) % SPIRIT_COUNT;
  return { index, offset: shortestTurn(spiritYaw(index), yaw) };
}

/** Within this many degrees of a grave, the view "faces" it. */
export const FACING_TOLERANCE_DEG = 6;

/** The slider's value text: "Facing Faded" or "Between Faded and Nameless". */
export function facingText(yawDeg: number, species: readonly Species[]): string {
  const { index, offset } = nearestSpirit(yawDeg);
  const name = (i: number): string => species[(i + SPIRIT_COUNT) % SPIRIT_COUNT] ?? '';
  if (Math.abs(offset) <= FACING_TOLERANCE_DEG) return `Facing ${name(index)}`;
  const other = offset > 0 ? index + 1 : index - 1;
  const [first, second] = offset > 0 ? [index, other] : [other, index];
  return `Between ${name(first)} and ${name(second)}`;
}

/** The yaw after a key on the view (slider keys), or null for any other key. */
export function yawAfterKey(key: string, yawDeg: number): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return normalizeYaw(yawDeg + KEY_STEP_DEG);
    case 'ArrowLeft':
    case 'ArrowDown':
      return normalizeYaw(yawDeg - KEY_STEP_DEG);
    case 'PageUp':
      return normalizeYaw(yawDeg + SPIRIT_STEP_DEG);
    case 'PageDown':
      return normalizeYaw(yawDeg - SPIRIT_STEP_DEG);
    case 'Home':
      return spiritYaw(0);
    case 'End':
      return spiritYaw(SPIRIT_COUNT - 1);
    default:
      return null;
  }
}
