import { MARKER_GOLDEN_ANGLE, MARKER_SPIRAL_STEPS, MAX_MARKERS } from '../../core/constants';
import type { Ghost, Impact, Species } from '../../core/types';
import { impactName } from './ledgerText';

export type MarkerBorderStyle = 'solid' | 'dashed' | 'dotted';

/** How a marker encodes impact without color: its size, border width and border style (R2.2). */
export interface MarkerStyle {
  size: number;
  borderPx: number;
  borderStyle: MarkerBorderStyle;
}

export interface Marker extends MarkerStyle {
  ghostId: string;
  /** Center, in whole CSS px, inside the Stage. */
  x: number;
  y: number;
  impact: Impact;
  species: Species;
  /** "Faded: color-contrast (Serious)": species, rule id and impact as text (R2.5). */
  label: string;
}

export interface MarkerLayout {
  markers: Marker[];
  /** Ghosts with a position that were not drawn because the cap was reached (R2.4). */
  hiddenByCap: number;
  /** Ghosts with `rect === null`, which are never drawn (R2.7). */
  unpositioned: number;
}

export interface LayoutOptions {
  /** Stage px per page px. */
  scale: number;
  stageWidth: number;
  stageHeight: number;
  /** Defaults to MAX_MARKERS. */
  max?: number;
}

/** design-system.md, "Impact encoding on ghost markers". */
export const MARKER_STYLE: Readonly<Record<Impact, Readonly<MarkerStyle>>> = {
  critical: { size: 40, borderPx: 3, borderStyle: 'solid' },
  serious: { size: 36, borderPx: 2, borderStyle: 'solid' },
  moderate: { size: 32, borderPx: 2, borderStyle: 'dashed' },
  minor: { size: 28, borderPx: 1, borderStyle: 'dotted' },
};

/** The marker's text, also used by the Ledger, so the two always say the same thing. */
export function markerLabel(ghost: Pick<Ghost, 'species' | 'ruleId' | 'impact'>): string {
  return `${ghost.species}: ${ghost.ruleId} (${impactName(ghost.impact)})`;
}

/** "Showing 60 of 75 ghosts on the page. The Ledger lists all of them." (R2.4) */
export function markerNoticeText(shown: number, total: number): string {
  return `Showing ${String(shown)} of ${String(total)} ghosts on the page. The Ledger lists all of them.`;
}

/** Rounds, then clamps to [low, high]. NaN goes to `low`, so the result is always a whole number. */
function clampWhole(value: number, low: number, high: number): number {
  if (Number.isNaN(value)) return low;
  return Math.min(high, Math.max(low, Math.round(value)));
}

function capOf(max: number | undefined): number {
  if (max === undefined || !Number.isFinite(max)) return MAX_MARKERS;
  return Math.max(0, Math.floor(max));
}

/**
 * Places one marker per positioned ghost, in ghost order (spec 04 design, "layoutMarkers
 * algorithm"): the center of the ghost's rect times `scale`, rounded, clamped so the whole marker
 * is inside the Stage, then moved along a golden-angle spiral while an earlier marker has the same
 * center. Pure: the output depends only on the inputs.
 */
export function layoutMarkers(
  ghosts: ReadonlyArray<Pick<Ghost, 'id' | 'impact' | 'species' | 'ruleId' | 'rect'>>,
  options: LayoutOptions,
): MarkerLayout {
  const cap = capOf(options.max);
  const markers: Marker[] = [];
  const taken = new Set<string>();
  let hiddenByCap = 0;
  let unpositioned = 0;

  for (const ghost of ghosts) {
    const rect = ghost.rect;
    if (rect === null) {
      unpositioned += 1;
      continue;
    }
    if (markers.length >= cap) {
      hiddenByCap += 1;
      continue;
    }
    const style = MARKER_STYLE[ghost.impact];
    const half = style.size / 2;
    // Whole-pixel bounds, so a clamped center is a whole number even on a fractional Stage.
    const xLow = Math.ceil(half);
    const yLow = Math.ceil(half);
    const xHigh = Math.max(xLow, Math.floor(options.stageWidth - half));
    const yHigh = Math.max(yLow, Math.floor(options.stageHeight - half));

    const baseX = clampWhole((rect.x + rect.width / 2) * options.scale, xLow, xHigh);
    const baseY = clampWhole((rect.y + rect.height / 2) * options.scale, yLow, yHigh);
    let x = baseX;
    let y = baseY;
    for (let k = 1; taken.has(`${String(x)},${String(y)}`) && k <= MARKER_SPIRAL_STEPS; k += 1) {
      const radius = half * Math.sqrt(k);
      const angle = k * MARKER_GOLDEN_ANGLE;
      x = clampWhole(baseX + Math.round(radius * Math.cos(angle)), xLow, xHigh);
      y = clampWhole(baseY + Math.round(radius * Math.sin(angle)), yLow, yHigh);
    }
    taken.add(`${String(x)},${String(y)}`);
    markers.push({
      ghostId: ghost.id,
      x,
      y,
      size: style.size,
      borderPx: style.borderPx,
      borderStyle: style.borderStyle,
      impact: ghost.impact,
      species: ghost.species,
      label: markerLabel(ghost),
    });
  }
  return { markers, hiddenByCap, unpositioned };
}
