import { IMPACT_WEIGHTS, LEVEL_BANDS, LEVEL_SCALE } from './constants';
import type { Ghost, LevelLabel } from './types';

const FIRST_BAND = LEVEL_BANDS[0];
const LAST_BAND = LEVEL_BANDS[LEVEL_BANDS.length - 1] ?? FIRST_BAND;
const LEVEL_MIN = FIRST_BAND.min;
const LEVEL_MAX = LAST_BAND.max;

/** A whole number from 0 to 100. NaN counts as 0. */
function toLevel(value: number): number {
  if (Number.isNaN(value)) return LEVEL_MIN;
  return Math.min(LEVEL_MAX, Math.max(LEVEL_MIN, Math.round(value)));
}

/**
 * `round(100 * (1 - 0.5 ^ (W / 20)))`, where W is the sum of the impact weights (R4.1).
 * 0 exactly when there are no ghosts, never above 100, and adding a ghost never lowers it
 * (R4.2). Shadows are not ghosts and are never passed in.
 */
export function hauntingLevel(ghosts: ReadonlyArray<Pick<Ghost, 'impact'>>): number {
  const weight = ghosts.reduce((sum, ghost) => sum + IMPACT_WEIGHTS[ghost.impact], 0);
  return toLevel(LEVEL_MAX * (1 - 0.5 ** (weight / LEVEL_SCALE)));
}

/** The band a level falls in (R4.3). Out-of-range input is clamped to 0 to 100 first. */
export function levelLabel(level: number): LevelLabel {
  const n = toLevel(level);
  return (LEVEL_BANDS.find((band) => n >= band.min && n <= band.max) ?? LAST_BAND).label;
}

/** Number, label and sentence together, for example "Haunting level 62 of 100: Haunted" (R4.3). */
export function levelSentence(level: number): string {
  const n = toLevel(level);
  return `Haunting level ${String(n)} of ${String(LEVEL_MAX)}: ${levelLabel(n)}`;
}
