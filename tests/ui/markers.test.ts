import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_MARKERS, STAGE_MIN_SIZE } from '../../src/core/constants';
import type { Ghost, Rect } from '../../src/core/types';
import {
  MARKER_STYLE,
  layoutMarkers,
  markerLabel,
  markerNoticeText,
  type LayoutOptions,
} from '../../src/ui/state/markers';
import { crowdedGhostList, ghostArb, markerGhostList, stageScale, stageSize } from '../arbitraries';

let made = 0;
function ghost(rect: Rect | null, overrides: Partial<Ghost> = {}): Ghost {
  made += 1;
  return {
    id: `color-contrast::#g${String(made)}`,
    ruleId: 'color-contrast',
    impact: 'serious',
    species: 'Faded',
    wcag: ['1.4.3'],
    target: ['#g'],
    html: '<p>',
    rect,
    help: 'Elements must meet minimum color contrast ratio thresholds',
    helpUrl: 'https://example.test',
    summary: '',
    ...overrides,
  };
}

const STAGE: LayoutOptions = { scale: 1, stageWidth: 1280, stageHeight: 900 };
const options = fc.record({ size: stageSize, scale: stageScale });

describe('MARKER_STYLE and the marker text (R2.2, R2.5)', () => {
  it('encodes impact by size, border width and border style, as in design-system.md', () => {
    expect(MARKER_STYLE).toEqual({
      critical: { size: 40, borderPx: 3, borderStyle: 'solid' },
      serious: { size: 36, borderPx: 2, borderStyle: 'solid' },
      moderate: { size: 32, borderPx: 2, borderStyle: 'dashed' },
      minor: { size: 28, borderPx: 1, borderStyle: 'dotted' },
    });
  });

  it('labels a marker with species, rule id and impact as text', () => {
    expect(markerLabel({ species: 'Faded', ruleId: 'color-contrast', impact: 'serious' })).toBe(
      'Faded: color-contrast (Serious)',
    );
    const { markers } = layoutMarkers([ghost({ x: 0, y: 0, width: 10, height: 10 })], STAGE);
    expect(markers[0]?.label).toBe('Faded: color-contrast (Serious)');
  });

  it('writes the cap notice of R2.4', () => {
    expect(markerNoticeText(60, 75)).toBe(
      'Showing 60 of 75 ghosts on the page. The Ledger lists all of them.',
    );
  });
});

describe('layoutMarkers (R2.4, R2.6, R2.7)', () => {
  it('centers a marker on its rect, scaled to the Stage', () => {
    const { markers } = layoutMarkers([ghost({ x: 100, y: 200, width: 50, height: 21 })], {
      ...STAGE,
      scale: 0.5,
    });
    expect(markers[0]).toMatchObject({ x: 63, y: 105, size: 36 }); // 62.5 and 105.25, rounded
  });

  it('clamps a marker fully inside the Stage', () => {
    const outside = [
      ghost({ x: -500, y: -500, width: 1, height: 1 }, { impact: 'critical' }),
      ghost({ x: 5000, y: 5000, width: 1, height: 1 }, { impact: 'minor' }),
    ];
    const { markers } = layoutMarkers(outside, STAGE);
    expect(markers.map((m) => [m.x, m.y])).toEqual([
      [20, 20],
      [1280 - 14, 900 - 14],
    ]);
  });

  it('skips ghosts without a position and counts them (R2.7)', () => {
    const list = [ghost(null), ghost({ x: 0, y: 0, width: 4, height: 4 }), ghost(null)];
    const layout = layoutMarkers(list, STAGE);
    expect(layout.markers).toHaveLength(1);
    expect(layout.unpositioned).toBe(2);
    expect(layout.hiddenByCap).toBe(0);
  });

  it('draws at most MAX_MARKERS, in ghost order, and counts the rest (R2.4)', () => {
    const list = Array.from({ length: 75 }, (_, i) =>
      ghost(
        { x: (i % 15) * 80, y: Math.floor(i / 15) * 80, width: 20, height: 20 },
        { id: `g${String(i)}` },
      ),
    );
    const layout = layoutMarkers(list, STAGE);
    expect(layout.markers).toHaveLength(MAX_MARKERS);
    expect(layout.hiddenByCap).toBe(15);
    expect(layout.markers.map((m) => m.ghostId)).toEqual(list.slice(0, 60).map((g) => g.id));
    expect(layoutMarkers(list, { ...STAGE, max: 3 }).hiddenByCap).toBe(72);
  });

  it('spreads 60 critical ghosts on one corner of the smallest Stage to 60 distinct spots', () => {
    const list = Array.from({ length: 60 }, (_, i) =>
      ghost({ x: 0, y: 0, width: 0, height: 0 }, { id: `g${String(i)}`, impact: 'critical' }),
    );
    const { markers } = layoutMarkers(list, {
      scale: 1,
      stageWidth: STAGE_MIN_SIZE,
      stageHeight: STAGE_MIN_SIZE,
    });
    expect(markers[0]).toMatchObject({ x: 20, y: 20 });
    expect(new Set(markers.map((m) => `${String(m.x)},${String(m.y)}`)).size).toBe(60);
  });
});

describe('layoutMarkers: properties', () => {
  it('Property 1: Markers stay inside the Stage', () => {
    // Feature: 04-haunted-ui, Property 1
    // Validates: Requirements 2.1, 2.6
    fc.assert(
      fc.property(markerGhostList, options, (ghosts, { size, scale }) => {
        const { markers } = layoutMarkers(ghosts, {
          scale,
          stageWidth: size.width,
          stageHeight: size.height,
        });
        for (const m of markers) {
          expect(Number.isInteger(m.x)).toBe(true);
          expect(Number.isInteger(m.y)).toBe(true);
          expect(m.x - m.size / 2).toBeGreaterThanOrEqual(0);
          expect(m.y - m.size / 2).toBeGreaterThanOrEqual(0);
          expect(m.x + m.size / 2).toBeLessThanOrEqual(size.width);
          expect(m.y + m.size / 2).toBeLessThanOrEqual(size.height);
        }
      }),
    );
  });

  it('Property 2: Layout is deterministic', () => {
    // Feature: 04-haunted-ui, Property 2
    // Validates: Requirements 2.6
    const unrelated = fc.record({
      help: fc.string(),
      helpUrl: fc.string(),
      html: fc.string(),
      summary: fc.string(),
      wcag: fc.array(fc.string(), { maxLength: 3 }),
    });
    fc.assert(
      fc.property(markerGhostList, options, unrelated, (ghosts, { size, scale }, other) => {
        const opts = { scale, stageWidth: size.width, stageHeight: size.height };
        const first = layoutMarkers(ghosts, opts);
        expect(layoutMarkers(ghosts, opts)).toEqual(first);
        // Fields the layout does not read, changed and listed in another key order.
        const rewritten = ghosts.map(({ id, ruleId, impact, species, rect, target }) => ({
          ...other,
          target: [...target].reverse(),
          rect,
          species,
          impact,
          ruleId,
          id,
        }));
        expect(layoutMarkers(rewritten, opts)).toEqual(first);
      }),
    );
  });

  it('Property 3: No two markers share a position', () => {
    // Feature: 04-haunted-ui, Property 3
    // Validates: Requirements 2.6
    fc.assert(
      fc.property(
        fc.oneof(markerGhostList, crowdedGhostList),
        options,
        (ghosts, { size, scale }) => {
          const { markers } = layoutMarkers(ghosts, {
            scale,
            stageWidth: size.width,
            stageHeight: size.height,
          });
          const centers = new Set(markers.map((m) => `${String(m.x)},${String(m.y)}`));
          expect(centers.size).toBe(markers.length);
        },
      ),
    );
  });

  it('Property 4: The cap is honest', () => {
    // Feature: 04-haunted-ui, Property 4
    // Validates: Requirements 2.4, 2.7
    const cap = fc.option(fc.integer({ min: 0, max: 80 }), { nil: undefined });
    fc.assert(
      fc.property(markerGhostList, options, cap, (ghosts, { size, scale }, max) => {
        const opts: LayoutOptions = { scale, stageWidth: size.width, stageHeight: size.height };
        if (max !== undefined) opts.max = max;
        const layout = layoutMarkers(ghosts, opts);
        expect(layout.markers.length).toBeLessThanOrEqual(max ?? MAX_MARKERS);
        expect(layout.markers.length + layout.hiddenByCap + layout.unpositioned).toBe(
          ghosts.length,
        );
        expect(layout.unpositioned).toBe(ghosts.filter((g) => g.rect === null).length);
        const positioned = ghosts.filter((g) => g.rect !== null);
        expect(layout.markers.map((m) => m.ghostId)).toEqual(
          positioned.slice(0, layout.markers.length).map((g) => g.id),
        );
        expect(layout.markers.map((m) => m.impact)).toEqual(
          positioned.slice(0, layout.markers.length).map((g) => g.impact),
        );
      }),
    );
  });

  it('never mutates its input', () => {
    fc.assert(
      fc.property(fc.array(ghostArb, { maxLength: 20 }), (ghosts) => {
        const copy = structuredClone(ghosts);
        layoutMarkers(ghosts, STAGE);
        expect(ghosts).toEqual(copy);
      }),
    );
  });
});
