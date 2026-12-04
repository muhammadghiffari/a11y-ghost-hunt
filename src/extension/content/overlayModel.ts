import type { Ghost } from '../../core/types';
import { applyFilters, type Filters } from '../../ui/state/filters';
import { hasPagePosition, layoutMarkers, type Marker } from '../../ui/state/markers';
import { OVERLAY_MARKER_GAP_PX, OVERLAY_RING_PX } from '../constants';
import type { ShownMarker } from '../messages';

// What the Overlay draws, as data (07 design.md, "overlayModel.ts"). Pure: no chrome.*, no DOM.
// overlay.ts (another task) turns it into boxes in the closed shadow root.

export interface OverlayModel {
  markers: Marker[];
  /** Positioned ghosts past MAX_MARKERS, for spec 04's "Showing 60 of N" notice (07-R3.8). */
  hiddenByCap: number;
  /** Ghosts without a position on the page; their Ledger rows say so (07-R3.8). */
  unpositioned: number;
  /** The selected ghost, only while it has a marker; its chip is drawn (07-R3.6). */
  selectedId: string | null;
}

export interface PageSize {
  width: number;
  height: number;
}

/** A marker's ringed box on the page: its impact size plus both rings on each side (07-R3.4). */
export function markerOuterSize(marker: Pick<Marker, 'size'>): number {
  return marker.size + 4 * OVERLAY_RING_PX;
}

/** The whole-pixel centers at which a box of `outer` px lies inside the page, on one axis. */
function centerRange(outer: number, length: number): { low: number; high: number } {
  return { low: Math.ceil(outer / 2), high: Math.floor(length - outer / 2) };
}

const clampTo = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

interface Spot {
  x: number;
  y: number;
  /** The squared distance from the wanted spot. */
  d: number;
}

/** Nearer, or as near and higher up, or as high and further left. */
const nearer = (a: Spot, b: Spot): boolean =>
  a.d < b.d || (a.d === b.d && (a.y < b.y || (a.y === b.y && a.x < b.x)));

interface Placed {
  x: number;
  y: number;
  outer: number;
}

/**
 * Spreads markers whose ringed boxes would overlap (07-R15.2, Property 17). In marker order, each
 * marker keeps its spot (layoutMarkers' center, moved inside the page if its rings reach past an
 * edge) when its box, with OVERLAY_MARKER_GAP_PX around it, overlaps no marker placed before it.
 * Otherwise it goes to the free spot nearest to that spot, ties going to the smaller y, then the
 * smaller x. Pure and deterministic, so the same audit gives the same places.
 *
 * Why the nearest free spot is always found when there is one: a spot is a whole-pixel center
 * inside the page's range for this box; the spots an earlier marker blocks form an open square
 * around it. The nearest free spot is the wanted spot itself or lies on the edge of a blocked
 * square or of the range, so it is the wanted spot moved onto one of those edge lines, or a
 * crossing of two of them. Every one of those is tried. All lines are whole numbers (sizes are
 * even), so the candidates are whole pixels. When no spot is free (a page too small for its
 * markers), or the box is larger than the page, the marker keeps its spot.
 */
export function spreadMarkers(markers: readonly Marker[], page: PageSize): Marker[] {
  const placed: Placed[] = [];
  return markers.map((marker) => {
    const outer = markerOuterSize(marker);
    const xs = centerRange(outer, page.width);
    const ys = centerRange(outer, page.height);
    if (xs.high < xs.low || ys.high < ys.low) {
      placed.push({ x: marker.x, y: marker.y, outer });
      return marker;
    }
    const want = { x: clampTo(marker.x, xs.low, xs.high), y: clampTo(marker.y, ys.low, ys.high) };
    const reach = (other: Placed): number => (outer + other.outer) / 2 + OVERLAY_MARKER_GAP_PX;
    const free = (x: number, y: number): boolean =>
      placed.every((p) => {
        const r = reach(p);
        return Math.abs(x - p.x) >= r || Math.abs(y - p.y) >= r;
      });
    let spot = want;
    if (!free(want.x, want.y)) {
      const columns = [xs.low, xs.high, ...placed.flatMap((p) => [p.x - reach(p), p.x + reach(p)])];
      const rows = [ys.low, ys.high, ...placed.flatMap((p) => [p.y - reach(p), p.y + reach(p)])];
      const xsIn = [...new Set(columns.filter((x) => x >= xs.low && x <= xs.high))];
      const ysIn = [...new Set(rows.filter((y) => y >= ys.low && y <= ys.high))];
      // The nearest free candidate, ties to the smaller y, then the smaller x.
      let best: Spot | null = null;
      const consider = (x: number, y: number): void => {
        const d = (x - want.x) ** 2 + (y - want.y) ** 2;
        if (best !== null && !nearer({ x, y, d }, best)) return;
        if (free(x, y)) best = { x, y, d };
      };
      // First the wanted spot moved onto each line, which gives a bound; then only the crossings
      // of lines within that distance can be nearer.
      for (const x of xsIn) consider(x, want.y);
      for (const y of ysIn) consider(want.x, y);
      const bound = (best as Spot | null)?.d ?? Infinity;
      const near = (v: number, w: number): boolean => (v - w) ** 2 <= bound;
      const columnsNear = xsIn.filter((x) => near(x, want.x));
      const rowsNear = ysIn.filter((y) => near(y, want.y));
      for (const x of columnsNear) for (const y of rowsNear) consider(x, y);
      const found = best as Spot | null;
      if (found !== null) spot = { x: found.x, y: found.y };
    }
    placed.push({ x: spot.x, y: spot.y, outer });
    return spot.x === marker.x && spot.y === marker.y
      ? marker
      : { ...marker, x: spot.x, y: spot.y };
  });
}

/**
 * The markers for the ghosts that pass the Ledger's filters: placed by spec 04's layoutMarkers
 * at scale 1 on the page itself, then spread so no two overlap where the page has room
 * (07-R3.3, R4.4, R15.2). `page` is the document's scroll size (the root element's
 * `scrollWidth` and `scrollHeight`), and each ghost's rect is page-relative.
 */
export function overlayModel(
  ghosts: readonly Ghost[],
  filters: Filters,
  page: PageSize,
  selectedId: string | null,
): OverlayModel {
  const layout = layoutMarkers(applyFilters(ghosts, filters), {
    scale: 1,
    stageWidth: page.width,
    stageHeight: page.height,
  });
  const markers = spreadMarkers(layout.markers, page);
  const selected =
    selectedId !== null && markers.some((m) => m.ghostId === selectedId) ? selectedId : null;
  return { ...layout, markers, selectedId: selected };
}

/**
 * What "Show on page" drew for `ghostId`, given the ghosts, filters and markers of the drawing
 * on the page (07-R4.5, R3.8): `drawn` when it has a marker; `capped` when it passes the filters
 * and has a page position but no marker, which only the MAX_MARKERS cap does (layoutMarkers
 * draws every positioned ghost until the cap); `none` otherwise.
 */
export function shownMarker(
  ghosts: readonly Ghost[],
  filters: Filters,
  markers: readonly Pick<Marker, 'ghostId'>[],
  ghostId: string,
): ShownMarker {
  if (markers.some((m) => m.ghostId === ghostId)) return 'drawn';
  const ghost = applyFilters(ghosts, filters).find((g) => g.id === ghostId);
  return ghost !== undefined && hasPagePosition(ghost) ? 'capped' : 'none';
}
