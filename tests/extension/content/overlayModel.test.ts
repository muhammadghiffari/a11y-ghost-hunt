import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_MARKERS } from '../../../src/core/constants';
import type { Ghost } from '../../../src/core/types';
import { OVERLAY_MARKER_GAP_PX } from '../../../src/extension/constants';
import {
  markerOuterSize,
  overlayModel,
  shownMarker,
  spreadMarkers,
  type PageSize,
} from '../../../src/extension/content/overlayModel';
import { applyFilters, NO_FILTERS } from '../../../src/ui/state/filters';
import { hasPagePosition, layoutMarkers, type Marker } from '../../../src/ui/state/markers';
import { crowdedGhostList, ledgerFilters, markerGhostList, scenarioGhost } from '../../arbitraries';
import { numRuns } from '../../numRuns';

function ghost(id: string, impact: Ghost['impact'], rect: Ghost['rect']): Ghost {
  return { ...scenarioGhost('image-alt', [`#${id}`]), impact, rect };
}

const PAGE = { width: 1366, height: 4000 };
const a = ghost('a', 'critical', { x: 100, y: 200, width: 50, height: 20 });
const b = ghost('b', 'minor', { x: 400, y: 3000, width: 10, height: 10 });
const head = ghost('meta', 'serious', { x: 0, y: 0, width: 0, height: 0 });
const A_RECT = { x: 20, y: 20, width: 20, height: 20 };

describe('overlayModel (07-R3.3, R3.8)', () => {
  it('draws a marker per positioned ghost, on the page at scale 1', () => {
    const model = overlayModel([a, b, head], NO_FILTERS, PAGE, null);
    expect(model.markers.map((m) => [m.ghostId, m.x, m.y])).toEqual([
      [a.id, 125, 210],
      [b.id, 405, 3005],
    ]);
    expect(model).toMatchObject({ hiddenByCap: 0, unpositioned: 1, selectedId: null });
  });

  it('applies the Ledger filters to the markers, and drops a selection that lost its marker', () => {
    const model = overlayModel([a, b], { impact: 'minor', species: 'all' }, PAGE, a.id);
    expect(model.markers.map((m) => m.ghostId)).toEqual([b.id]);
    expect(model.selectedId).toBeNull();
    expect(overlayModel([a, b], NO_FILTERS, PAGE, a.id).selectedId).toBe(a.id);
    expect(overlayModel([a, head], NO_FILTERS, PAGE, head.id).selectedId).toBeNull();
  });
});

describe('shownMarker: what "Show on page" drew (07-R3.8, R4.5)', () => {
  // MAX_MARKERS + 2 positioned ghosts, 80 px apart, then one without a position.
  const many = Array.from({ length: MAX_MARKERS + 2 }, (_, i) =>
    ghost(`g${String(i).padStart(3, '0')}`, 'critical', {
      x: 20 + (i % 10) * 80,
      y: 20 + Math.floor(i / 10) * 80,
      width: 40,
      height: 40,
    }),
  );
  const all = [...many, head];
  const model = overlayModel(all, NO_FILTERS, PAGE, null);
  const at = (i: number): string => many[i]?.id ?? 'none';

  it('drawn for a ghost with a marker, capped past the cap, none without a position', () => {
    expect(model.markers).toHaveLength(MAX_MARKERS);
    expect(shownMarker(all, NO_FILTERS, model.markers, at(0))).toBe('drawn');
    expect(shownMarker(all, NO_FILTERS, model.markers, at(MAX_MARKERS - 1))).toBe('drawn');
    expect(shownMarker(all, NO_FILTERS, model.markers, at(MAX_MARKERS))).toBe('capped');
    expect(shownMarker(all, NO_FILTERS, model.markers, at(MAX_MARKERS + 1))).toBe('capped');
    expect(shownMarker(all, NO_FILTERS, model.markers, head.id)).toBe('none');
    expect(shownMarker(all, NO_FILTERS, model.markers, 'image-alt::#nowhere')).toBe('none');
  });

  it('none for a ghost the filters hide; a filter that makes room gives a capped ghost its marker', () => {
    const minor = ghost('small', 'minor', { x: 900, y: 900, width: 10, height: 10 });
    const ghosts = [...many, minor];
    const capped = overlayModel(ghosts, NO_FILTERS, PAGE, null);
    expect(shownMarker(ghosts, NO_FILTERS, capped.markers, minor.id)).toBe('capped');
    const onlyCritical = { impact: 'critical', species: 'all' } as const;
    const critical = overlayModel(ghosts, onlyCritical, PAGE, null);
    expect(shownMarker(ghosts, onlyCritical, critical.markers, minor.id)).toBe('none');
    const onlyMinor = { impact: 'minor', species: 'all' } as const;
    const room = overlayModel(ghosts, onlyMinor, PAGE, null);
    expect(shownMarker(ghosts, onlyMinor, room.markers, minor.id)).toBe('drawn');
  });

  it('none when nothing is drawn', () => {
    expect(shownMarker([], NO_FILTERS, [], at(0))).toBe('none');
  });
});

/** Scroll sizes of real pages: wider and much taller than a Stage, fractional ones included. */
const pageSize = fc.record({
  width: fc.oneof(
    { weight: 3, arbitrary: fc.integer({ min: 320, max: 4000 }) },
    { weight: 1, arbitrary: fc.double({ min: 1, max: 4000, noNaN: true }) },
  ),
  height: fc.oneof(
    { weight: 3, arbitrary: fc.integer({ min: 200, max: 40_000 }) },
    { weight: 1, arbitrary: fc.double({ min: 1, max: 40_000, noNaN: true }) },
  ),
});

/** A marker's ringed box, as overlay.ts draws it around the marker's center. */
function boxOf(m: Marker) {
  const half = markerOuterSize(m) / 2;
  return { left: m.x - half, top: m.y - half, right: m.x + half, bottom: m.y + half };
}

/** The space between two ringed boxes: negative when they overlap, 0 when they touch. */
function spaceBetween(a: Marker, b: Marker): number {
  const p = boxOf(a);
  const q = boxOf(b);
  return Math.max(q.left - p.right, p.left - q.right, q.top - p.bottom, p.top - q.bottom);
}

/** Whether a box of this size fits inside the page at all (else the Overlay only clamps it). */
function fits(m: Marker, page: PageSize): boolean {
  const outer = markerOuterSize(m);
  return (
    Math.floor(page.width - outer / 2) >= Math.ceil(outer / 2) &&
    Math.floor(page.height - outer / 2) >= Math.ceil(outer / 2)
  );
}

/**
 * "The page is big enough" (design.md, Property 17): for each marker, the whole-pixel centers
 * that keep its box inside the page outnumber the centers that the markers before it can block.
 * Marker j blocks an open square of side w = (outer_i + outer_j) / 2 * 2 + 2 * gap around itself,
 * which holds at most (w - 1)^2 whole-pixel centers.
 */
function hasRoom(markers: readonly Marker[], page: PageSize): boolean {
  return markers.every((m, i) => {
    if (!fits(m, page)) return false;
    const outer = markerOuterSize(m);
    const columns = Math.floor(page.width - outer / 2) - Math.ceil(outer / 2) + 1;
    const rows = Math.floor(page.height - outer / 2) - Math.ceil(outer / 2) + 1;
    const blocked = markers
      .slice(0, i)
      .reduce(
        (sum, o) => sum + (outer + markerOuterSize(o) + 2 * OVERLAY_MARKER_GAP_PX - 1) ** 2,
        0,
      );
    return blocked < columns * rows;
  });
}

/** The crowded runs place up to 60 markers that all want one spot; slow under a loaded CI. */
const PROPERTY_TIMEOUT_MS = 120_000;

/** Big pages: wide and tall enough that MAX_MARKERS markers on one spot always have room. */
const bigPage = fc.record({
  width: fc.oneof(
    fc.integer({ min: 1000, max: 4000 }),
    fc.double({ min: 1000, max: 4000, noNaN: true }),
  ),
  height: fc.oneof(
    fc.integer({ min: 1000, max: 40_000 }),
    fc.double({ min: 1000, max: 40_000, noNaN: true }),
  ),
});

describe('spreadMarkers: the two cases of the owner (07-R15.2)', () => {
  const wide = { width: 1280, height: 900 };

  it('six small links 16 px apart in a column get six markers that do not overlap', () => {
    const links = Array.from({ length: 6 }, (_, i) =>
      ghost(`link-${String(i)}`, 'serious', { x: 200, y: 120 + 16 * i, width: 40, height: 16 }),
    );
    const before = layoutMarkers(links, {
      scale: 1,
      stageWidth: wide.width,
      stageHeight: wide.height,
    });
    const after = overlayModel(links, NO_FILTERS, wide, null).markers;
    const pairs = (list: readonly Marker[]) =>
      list.flatMap((m, i) => list.slice(i + 1).filter((o) => spaceBetween(m, o) < 0)).length;
    // Centers 16 and 32 px apart overlap 44 px boxes: 5 + 4 pairs in spec 04's layout.
    expect(pairs(before.markers)).toBe(9);
    expect(pairs(after)).toBe(0);
    expect(after[0]).toEqual(before.markers[0]); // the first keeps its spot
    for (const [i, m] of after.entries()) {
      for (const o of after.slice(i + 1))
        expect(spaceBetween(m, o)).toBeGreaterThanOrEqual(OVERLAY_MARKER_GAP_PX);
    }
  });

  it('five 10 px dots 16 px apart in a row, two ghosts each, get ten markers that do not overlap', () => {
    const dots = Array.from({ length: 5 }, (_, i) => [
      ghost(`dot-${String(i)}`, 'critical', { x: 600 + 16 * i, y: 200, width: 10, height: 10 }),
      {
        ...ghost(`dot-${String(i)}`, 'serious', { x: 600 + 16 * i, y: 200, width: 10, height: 10 }),
        id: `target-size::#dot-${String(i)}`,
      },
    ]).flat();
    const after = overlayModel(dots, NO_FILTERS, wide, null).markers;
    expect(after).toHaveLength(10);
    for (const [i, m] of after.entries()) {
      for (const o of after.slice(i + 1))
        expect(spaceBetween(m, o)).toBeGreaterThanOrEqual(OVERLAY_MARKER_GAP_PX);
    }
  });

  it('keeps the markers where they are when they have no room, and when they do not touch', () => {
    const tiny = { width: 60, height: 60 };
    const two = [ghost('p', 'critical', A_RECT), ghost('q', 'critical', A_RECT)];
    const layout = layoutMarkers(two, {
      scale: 1,
      stageWidth: tiny.width,
      stageHeight: tiny.height,
    });
    // Two 48 px boxes cannot both fit apart in 60 px: each keeps its spot, moved inside the page.
    const inside = (v: number) => Math.min(36, Math.max(24, v));
    expect(spreadMarkers(layout.markers, tiny)).toEqual(
      layout.markers.map((m) => ({ ...m, x: inside(m.x), y: inside(m.y) })),
    );
    const apart = [
      ghost('p', 'critical', A_RECT),
      ghost('q', 'minor', { x: 400, y: 400, width: 10, height: 10 }),
    ];
    const apartLayout = layoutMarkers(apart, { scale: 1, stageWidth: 1000, stageHeight: 1000 });
    expect(spreadMarkers(apartLayout.markers, { width: 1000, height: 1000 })).toEqual(
      apartLayout.markers,
    );
  });
});

describe('overlayModel: properties', () => {
  it('Property 5: Markers follow layoutMarkers and the filters', () => {
    // Feature: 07-browser-extension, Property 5
    // Validates: Requirements 3.3, 3.8, 4.4
    const scenario = markerGhostList.chain((ghosts) =>
      fc.record({
        ghosts: fc.constant(ghosts),
        filters: ledgerFilters,
        page: pageSize,
        selectedId: fc.oneof(
          fc.constant(null),
          fc.string({ maxLength: 12 }),
          ...(ghosts.length > 0 ? [fc.constantFrom(...ghosts.map((g) => g.id))] : []),
        ),
      }),
    );
    fc.assert(
      fc.property(scenario, ({ ghosts, filters, page, selectedId }) => {
        const model = overlayModel(ghosts, filters, page, selectedId);
        const shown = applyFilters(ghosts, filters);
        const layout = layoutMarkers(shown, {
          scale: 1,
          stageWidth: page.width,
          stageHeight: page.height,
        });
        // layoutMarkers' markers, spread where they would overlap (Property 17).
        expect(model).toEqual({
          ...layout,
          markers: spreadMarkers(layout.markers, page),
          selectedId: model.selectedId,
        });
        // Only the centers can differ from layoutMarkers'.
        expect(model.markers.map((m) => ({ ...m, x: 0, y: 0 }))).toEqual(
          layout.markers.map((m) => ({ ...m, x: 0, y: 0 })),
        );

        // In ghost order, one marker per filtered ghost with a page position, up to the cap.
        const positioned = shown.filter((g) => hasPagePosition(g));
        expect(model.markers.length).toBe(Math.min(MAX_MARKERS, positioned.length));
        model.markers.forEach((marker, i) => expect(marker.ghostId).toBe(positioned[i]?.id));
        expect(model.hiddenByCap).toBe(positioned.length - model.markers.length);
        expect(model.unpositioned).toBe(shown.length - positioned.length);

        const hasMarker = model.markers.some((m) => m.ghostId === selectedId);
        expect(model.selectedId).toBe(selectedId !== null && hasMarker ? selectedId : null);
      }),
      { numRuns: numRuns(200) },
    );
  });

  /** Checks Property 17 for one layout and page; returns whether the page had room. */
  function checkSpread(markers: readonly Marker[], page: PageSize): boolean {
    const spread = spreadMarkers(markers, page);
    // Deterministic: the same markers, as new objects, give the same places.
    expect(spreadMarkers(structuredClone(markers), { ...page })).toEqual(spread);
    expect(spread.map((m) => m.ghostId)).toEqual(markers.map((m) => m.ghostId));
    for (const [i, m] of spread.entries()) {
      const before = markers[i] as Marker;
      expect(Number.isInteger(m.x) && Number.isInteger(m.y)).toBe(true);
      if (fits(m, page)) {
        // Inside the page, rings included.
        const b = boxOf(m);
        expect(b.left).toBeGreaterThanOrEqual(0);
        expect(b.top).toBeGreaterThanOrEqual(0);
        expect(b.right).toBeLessThanOrEqual(page.width);
        expect(b.bottom).toBeLessThanOrEqual(page.height);
      } else {
        expect(m).toEqual(before);
      }
    }
    const room = hasRoom(markers, page);
    if (room) {
      spread.forEach((m, i) => {
        for (const o of spread.slice(i + 1)) {
          expect(spaceBetween(m, o)).toBeGreaterThanOrEqual(OVERLAY_MARKER_GAP_PX);
        }
      });
    }
    return room;
  }

  it(
    'Property 17: Markers do not overlap when the page has room',
    () => {
      // Feature: 07-browser-extension, Property 17
      // Validates: Requirements 15.2, 15.3, 15.4
      let withRoom = 0;
      fc.assert(
        fc.property(markerGhostList, fc.oneof(pageSize, bigPage), (ghosts, page) => {
          const { markers } = layoutMarkers(ghosts, {
            scale: 1,
            stageWidth: page.width,
            stageHeight: page.height,
          });
          if (checkSpread(markers, page)) withRoom += 1;
          // A second audit of the same page: equal ghosts in new objects, the same markers.
          expect(overlayModel(structuredClone(ghosts), NO_FILTERS, { ...page }, null)).toEqual(
            overlayModel(ghosts, NO_FILTERS, page, null),
          );
        }),
        { numRuns: numRuns(200) },
      );
      // The no-overlap clause was really exercised, not skipped for want of room.
      expect(withRoom).toBeGreaterThan(0);
    },
    PROPERTY_TIMEOUT_MS,
  );

  it(
    'Property 17, crowded: 60 to 120 ghosts on one spot of a big page never overlap',
    () => {
      // Feature: 07-browser-extension, Property 17
      // Validates: Requirements 15.2, 15.3
      fc.assert(
        fc.property(crowdedGhostList, bigPage, (ghosts, page) => {
          const { markers } = layoutMarkers(ghosts, {
            scale: 1,
            stageWidth: page.width,
            stageHeight: page.height,
          });
          expect(checkSpread(markers, page)).toBe(true);
        }),
        { numRuns: numRuns(100) },
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});
