import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_MARKERS } from '../../../src/core/constants';
import type { Ghost } from '../../../src/core/types';
import { overlayModel } from '../../../src/extension/content/overlayModel';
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
