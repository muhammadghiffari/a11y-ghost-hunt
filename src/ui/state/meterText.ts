import { LEVEL_BANDS } from '../../core/constants';
import { levelLabel, levelSentence } from '../../core/level';
import type { LevelLabel } from '../../core/types';

const LEVEL_MIN = LEVEL_BANDS[0].min;
const LEVEL_MAX = LEVEL_BANDS[LEVEL_BANDS.length - 1]?.max ?? LEVEL_BANDS[0].max;

/** A whole level from 0 to 100, the way `levelSentence` reads it. NaN counts as 0. */
function wholeLevel(level: number): number {
  if (Number.isNaN(level)) return LEVEL_MIN;
  return Math.min(LEVEL_MAX, Math.max(LEVEL_MIN, Math.round(level)));
}

export interface MeterText {
  /** `aria-valuetext`: "62 out of 100, Haunted" (R4.1). */
  valueText: string;
  /** The visible sentence: `levelSentence`, "Haunting level 62 of 100: Haunted" (R4.2). */
  visible: string;
  /** The level as the digits in `visible`, so the component can set them in the mono face. */
  number: string;
  label: LevelLabel;
}

/**
 * The meter's accessible value text and its visible text, from one function, so the two can never
 * disagree (spec 04 design, "Accessibility details").
 */
export function meterText(level: number): MeterText {
  const n = wholeLevel(level);
  const label = levelLabel(n);
  return {
    valueText: `${String(n)} out of ${String(LEVEL_MAX)}, ${label}`,
    visible: levelSentence(n),
    number: String(n),
    label,
  };
}

/** The change after an Exorcism, as text beside the meter (R4.3): "62 to 31", or "No change: 62". */
export function levelChangeText(before: number, after: number): string {
  const a = wholeLevel(before);
  const b = wholeLevel(after);
  return a === b ? `No change: ${String(a)}` : `${String(a)} to ${String(b)}`;
}
