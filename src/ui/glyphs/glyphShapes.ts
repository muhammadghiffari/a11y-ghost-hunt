import type { Species } from '../../core/types';
import { GHOST } from './ghostPath';

/**
 * The species glyphs as plain data (design-system.md, "Species glyphs"): one list of shapes per
 * species in a 32 by 32 viewBox, the shared ghost silhouette plus one cue each. No React and no
 * DOM, so the web app's sprite (GlyphSprite.tsx) and the extension's Overlay (spec 07
 * content/overlay.ts) draw the same glyph from the same numbers, and a marker on the page looks
 * like its Ledger row. Every shape is drawn in one color: the sprite uses `currentColor`, the
 * Overlay its chip text color.
 */

/** The glyphs' viewBox: 32 by 32 units. */
export const GLYPH_VIEWBOX = '0 0 32 32';

/** The stroke of every line, in viewBox units, unless the shape says otherwise. */
export const GLYPH_STROKE_WIDTH = 1.75;

/**
 * One shape of a glyph.
 * - `line`: a path stroked with round caps and joins, not filled.
 * - `solid`: a path filled, not stroked.
 * - `dot`: a filled circle.
 * - `box`: a rectangle with round corners, stroked like a line.
 * - `cut`: shapes that are hidden wherever `d`, filled and stroked `width` units wide, would be;
 *   the sprite draws it as a mask, the Overlay as a patch in its background color drawn over them.
 */
export type GlyphShape =
  | { kind: 'line'; d: string; strokeWidth?: number; dash?: string }
  | { kind: 'solid'; d: string }
  | { kind: 'dot'; cx: number; cy: number; r: number }
  | { kind: 'box'; x: number; y: number; width: number; height: number; rx: number }
  | { kind: 'cut'; d: string; width: number; shapes: readonly GlyphShape[] };

function line(d: string, options: { strokeWidth?: number; dash?: string } = {}): GlyphShape {
  return { kind: 'line', d, ...options };
}

/** The two eyes; the defaults are the shared silhouette's. */
function eyes(y = 13, left = 12.75, right = 19.25, r = 1.6): GlyphShape[] {
  return [
    { kind: 'dot', cx: left, cy: y, r },
    { kind: 'dot', cx: right, cy: y, r },
  ];
}

/** The shared ghost silhouette with its eyes. */
const GHOST_BODY: readonly GlyphShape[] = [line(GHOST), ...eyes()];

/** Doppelganger: the front ghost of the pair; the one behind is cut away where they overlap. */
export const DOPPELGANGER_FRONT =
  'M10.5 9.5C6.4 9.5 3 12.6 3 16.9V29L5.5 27L8 29L10.5 27L13 29L15.5 27L18 29V16.9C18 12.6 14.6 9.5 10.5 9.5Z';
const DOPPELGANGER_BEHIND =
  'M21.5 3C17.4 3 14 6.1 14 10.4V22.5L16.5 20.5L19 22.5L21.5 20.5L24 22.5L26.5 20.5L29 22.5V10.4C29 6.1 25.6 3 21.5 3Z';

export const GLYPH_SHAPES: Readonly<Record<Species, readonly GlyphShape[]>> = {
  // A dotted, dissolving hem under a solid head.
  Faded: [
    line('M7.5 19V12.4C7.5 7.4 11 3.5 16 3.5S24.5 7.4 24.5 12.4V19'),
    line('M7.5 19V27.5L10.33 25.25L13.17 27.5L16 25.25L18.83 27.5L21.67 25.25L24.5 27.5V19', {
      dash: '0 3',
    }),
    { kind: 'dot', cx: 12, cy: 30.5, r: 0.75 },
    { kind: 'dot', cx: 20, cy: 30.5, r: 0.75 },
    ...eyes(),
  ],
  // A blank name tag, hung from a cord, on the body.
  Nameless: [
    ...GHOST_BODY,
    line('M12.5 19L16 16.5L19.5 19', { strokeWidth: 1.25 }),
    { kind: 'box', x: 11, y: 19, width: 10, height: 4.75, rx: 1.2 },
  ],
  // A compass needle, its north half filled.
  Lost: [
    ...GHOST_BODY,
    line('M20 16.5L17.3 21.8L12 24.5L14.7 19.2Z'),
    { kind: 'solid', d: 'M20 16.5L17.3 21.8L14.7 19.2Z' },
  ],
  // Sparks scattered around the ghost.
  Poltergeist: [
    ...GHOST_BODY,
    line('M3.5 4.5V9M1.25 6.75H5.75'),
    line('M28.5 2.5V7M26.25 4.75H30.75'),
    line('M28.5 15.5V18.5M27 17H30'),
    line('M3.5 16.5V19.5M2 18H5'),
  ],
  // A small ghost with two horns.
  Imp: [
    line(
      'M16 10C12.2 10 9.5 13 9.5 16.8V27.5L11.67 25.75L13.83 27.5L16 25.75L18.17 27.5L20.33 25.75L22.5 27.5V16.8C22.5 13 19.8 10 16 10Z',
    ),
    line('M10.6 13.2C9.4 11.4 9 9.2 9.6 6.6C10.9 8.3 12.2 9.6 13.8 10.5'),
    line('M21.4 13.2C22.6 11.4 23 9.2 22.4 6.6C21.1 8.3 19.8 9.6 18.2 10.5'),
    ...eyes(17.5, 13.6, 18.4, 1.3),
  ],
  // A hexagon outline on the body.
  Hex: [...GHOST_BODY, line('M16 16.2L19.29 18.1V21.9L16 23.8L12.71 21.9V18.1Z')],
  // A speech bubble with a question mark beside a smaller ghost.
  Babel: [
    line(
      'M10 10C6.6 10 3 12.9 3 17.2V28.5L5.33 26.6L7.67 28.5L10 26.6L12.33 28.5L14.67 26.6L17 28.5V17.2C17 12.9 13.4 10 10 10Z',
    ),
    ...eyes(17.5, 7.6, 12.4, 1.4),
    line(
      'M20 2.5H27.5A2.5 2.5 0 0 1 30 5V10A2.5 2.5 0 0 1 27.5 12.5H22.5L18 15.5L19.5 12.5H20A2.5 2.5 0 0 1 17.5 10V5A2.5 2.5 0 0 1 20 2.5Z',
    ),
    line('M22.35 6A1.4 1.4 0 1 1 24.6 7.1L23.75 8.3', { strokeWidth: 1.5 }),
    { kind: 'dot', cx: 23.75, cy: 10.3, r: 0.7 },
  ],
  // Two overlapped ghosts.
  Doppelganger: [
    {
      kind: 'cut',
      d: DOPPELGANGER_FRONT,
      width: 4,
      shapes: [line(DOPPELGANGER_BEHIND), ...eyes(10.5, 19.2, 23.8, 1.35)],
    },
    line(DOPPELGANGER_FRONT),
    ...eyes(17, 8.2, 12.8, 1.35),
  ],
  // Two links of a chain on the body.
  Shackle: [
    ...GHOST_BODY,
    { kind: 'box', x: 9.75, y: 17, width: 7.5, height: 4.2, rx: 2.1 },
    { kind: 'box', x: 14.75, y: 19.4, width: 7.5, height: 4.2, rx: 2.1 },
  ],
  // A plain wisp: the head tapers into a flame-like tail, no hem.
  Wisp: [
    line(
      'M16 3.5C11 3.5 7.5 7.4 7.5 12.4C7.5 17.2 10.6 19.6 12.3 22.4C13.6 24.6 13.3 27 11.5 29.5C16.6 28.6 20.8 25.4 22.6 21.2C24 18 24.5 15.4 24.5 12.4C24.5 7.4 21 3.5 16 3.5Z',
    ),
    ...eyes(12.5),
  ],
};
