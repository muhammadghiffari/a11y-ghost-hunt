import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_MARKERS } from '../../../src/core/constants';
import type { Ghost } from '../../../src/core/types';
import { overlayModel, shownMarker } from '../../../src/extension/content/overlayModel';
import { applyFilters, NO_FILTERS } from '../../../src/ui/state/filters';
import { hasPagePosition, layoutMarkers } from '../../../src/ui/state/markers';
import { ledgerFilters, markerGhostList, scenarioGhost } from '../../arbitraries';

function ghost(id: string, impact: Ghost['impact'], rect: Ghost['rect']): Ghost {
  return { ...scenarioGhost('image-alt', [`#${id}`]), impact, rect };
}

const PAGE = { width: 1366, height: 4000 };
const a = ghost('a', 'critical', { x: 100, y: 200, width: 50, height: 20 });
const b = ghost('b', 'minor', { x: 400, y: 3000, width: 10, height: 10 });
const head = ghost('meta', 'serious', { x: 0, y: 0, width: 0, height: 0 });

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
        expect(model).toEqual({ ...layout, selectedId: model.selectedId });

        // In ghost order, one marker per filtered ghost with a page position, up to the cap.
        const positioned = shown.filter((g) => hasPagePosition(g));
        expect(model.markers.length).toBe(Math.min(MAX_MARKERS, positioned.length));
        model.markers.forEach((marker, i) => expect(marker.ghostId).toBe(positioned[i]?.id));
        expect(model.hiddenByCap).toBe(positioned.length - model.markers.length);
        expect(model.unpositioned).toBe(shown.length - positioned.length);

        const hasMarker = model.markers.some((m) => m.ghostId === selectedId);
        expect(model.selectedId).toBe(selectedId !== null && hasMarker ? selectedId : null);
      }),
    );
  });
});
