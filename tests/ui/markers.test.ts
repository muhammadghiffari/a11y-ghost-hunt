import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_MARKERS, STAGE_MIN_SIZE } from '../../src/core/constants';
import type { Ghost, Rect } from '../../src/core/types';
import {
  MARKER_STYLE,
  hasPagePosition,
  layoutMarkers,
  markerLabel,
  markerNoticeText,
  type LayoutOptions,
} from '../../src/ui/state/markers';
import {
  crowdedGhostList,
  ghostArb,
  markerGhostList,
  pagelessGhost,
  stageScale,
  stageSize,
} from '../arbitraries';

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

/**
 * The oracle for "has a spot on the page" (R2.7), written out here rather than calling
 * `hasPagePosition`, so the properties check the rule and not the code against itself: a rect
 * with an area, on any element but the root.
 */
function placeable(g: Pick<Ghost, 'rect' | 'target'>): boolean {
  const onRoot = g.target.length === 1 && g.target[0] === 'html';
  return g.rect !== null && g.rect.width > 0 && g.rect.height > 0 && !onRoot;
}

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

  it('gives no marker to a rect without area or to the root element (R2.7)', () => {
    const cases: Array<[string, Rect, string[]]> = [
      ['0 by 0 (an element in <head>)', { x: 0, y: 0, width: 0, height: 0 }, ['meta']],
      ['zero width', { x: 40, y: 120, width: 0, height: 18 }, ['a']],
      ['zero height', { x: 40, y: 120, width: 300, height: 0 }, ['p']],
      ['negative width', { x: 40, y: 120, width: -5, height: 18 }, ['p']],
      ['NaN height', { x: 40, y: 120, width: 300, height: Number.NaN }, ['p']],
      ['the whole page (<html>)', { x: 0, y: 0, width: 1280, height: 911 }, ['html']],
    ];
    for (const [name, rect, target] of cases) {
      expect(hasPagePosition({ rect, target }), name).toBe(false);
      const layout = layoutMarkers([ghost(rect, { target })], STAGE);
      expect(layout.markers, name).toHaveLength(0);
      expect(layout.unpositioned, name).toBe(1);
    }
    // A 1 by 1 rect is a position, and so is an element whose selector only starts with html.
    expect(hasPagePosition({ rect: { x: 0, y: 0, width: 1, height: 1 }, target: ['p'] })).toBe(
      true,
    );
    expect(
      hasPagePosition({
        rect: { x: 0, y: 0, width: 50, height: 20 },
        target: ['html > body > p:nth-child(2)'],
      }),
    ).toBe(true);
    // A root target inside a frame is that frame's element, not this page's root.
    expect(
      hasPagePosition({ rect: { x: 0, y: 0, width: 50, height: 20 }, target: ['iframe', 'html'] }),
    ).toBe(true);
  });

  it('draws only the skipped heading of the Séance Blog, as the runner measures it', () => {
    // Rects measured in the audited frame at 1280 px on 2026-12-03, rounded to whole px
    // (docs/SPEC_CHANGES.md). Before, the viewport meta was clamped into the top-left corner and
    // the two root ghosts sat on the page center.
    const blog = [
      ghost({ x: 0, y: 0, width: 1280, height: 911 }, { id: 'title', target: ['html'] }),
      ghost({ x: 0, y: 0, width: 1280, height: 911 }, { id: 'lang', target: ['html'] }),
      ghost({ x: 280, y: 284, width: 720, height: 31 }, { id: 'heading', target: ['h4'] }),
      ghost({ x: 0, y: 0, width: 0, height: 0 }, { id: 'viewport', target: ['meta'] }),
    ];
    const layout = layoutMarkers(blog, STAGE);
    expect(layout.markers.map((m) => [m.ghostId, m.x, m.y])).toEqual([['heading', 640, 300]]);
    expect(layout.unpositioned).toBe(3);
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
    // 1 by 1, not 0 by 0: a rect without area has no position (R2.7), so it would draw nothing.
    const list = Array.from({ length: 60 }, (_, i) =>
      ghost({ x: 0, y: 0, width: 1, height: 1 }, { id: `g${String(i)}`, impact: 'critical' }),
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
    // Also checks R2.7 (proposed for design.md in docs/SPEC_CHANGES.md): only ghosts with a spot
    // on the page are drawn. A marker clamped into a corner for an element in <head>, or put on
    // the page center for <html>, would point at nothing.
    fc.assert(
      fc.property(markerGhostList, options, (ghosts, { size, scale }) => {
        const { markers } = layoutMarkers(ghosts, {
          scale,
          stageWidth: size.width,
          stageHeight: size.height,
        });
        const drawable = new Set(ghosts.filter(placeable).map((g) => g.id));
        for (const m of markers) {
          expect(drawable.has(m.ghostId)).toBe(true);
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
        // Fields the layout does not read, changed and listed in another key order. The target is
        // read only to tell the root element (`['html']`) apart, which reversing cannot change.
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
    // "Unpositioned" is every ghost without a spot on the page: no rect, a rect without area
    // (elements in <head>) or the root element (docs/SPEC_CHANGES.md, design pass).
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
        expect(layout.unpositioned).toBe(ghosts.filter((g) => !placeable(g)).length);
        const positioned = ghosts.filter(placeable);
        expect(layout.markers.map((m) => m.ghostId)).toEqual(
          positioned.slice(0, layout.markers.length).map((g) => g.id),
        );
        expect(layout.markers.map((m) => m.impact)).toEqual(
          positioned.slice(0, layout.markers.length).map((g) => g.impact),
        );
      }),
    );
  });

  it('a list of only pageless ghosts draws nothing and counts all of them', () => {
    fc.assert(
      fc.property(
        fc.array(pagelessGhost, { maxLength: 30 }),
        options,
        (ghosts, { size, scale }) => {
          const layout = layoutMarkers(ghosts, {
            scale,
            stageWidth: size.width,
            stageHeight: size.height,
          });
          expect(layout).toEqual({ markers: [], hiddenByCap: 0, unpositioned: ghosts.length });
        },
      ),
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
