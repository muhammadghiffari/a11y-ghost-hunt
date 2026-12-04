import type { Ghost } from '../../core/types';
import { applyFilters, type Filters } from '../../ui/state/filters';
import { hasPagePosition, layoutMarkers, type Marker } from '../../ui/state/markers';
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

/**
 * The markers for the ghosts that pass the Ledger's filters, placed by spec 04's layoutMarkers
 * at scale 1 on the page itself: `page` is the document's scroll size (the root element's
 * `scrollWidth` and `scrollHeight`), and each ghost's rect is page-relative (07-R3.3, R4.4).
 */
export function overlayModel(
  ghosts: readonly Ghost[],
  filters: Filters,
  page: { width: number; height: number },
  selectedId: string | null,
): OverlayModel {
  const layout = layoutMarkers(applyFilters(ghosts, filters), {
    scale: 1,
    stageWidth: page.width,
    stageHeight: page.height,
  });
  const selected =
    selectedId !== null && layout.markers.some((m) => m.ghostId === selectedId) ? selectedId : null;
  return { ...layout, selectedId: selected };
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
