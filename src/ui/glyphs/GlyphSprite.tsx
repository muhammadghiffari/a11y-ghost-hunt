import type { ReactElement } from 'react';
import { SPECIES } from '../../core/constants';
import type { Species } from '../../core/types';
import { glyphId } from './glyphId';

/**
 * The species glyphs as one inline SVG sprite (design-system.md, "Species glyphs"; spec 04
 * task 6.1): a 32 by 32 viewBox, one `<symbol>` per species, the shared ghost silhouette plus one
 * cue each. Original drawings, stroked in `currentColor` so they follow the text color and forced
 * colors. Not part of the Lucide icon family. Rendered once by the app; `Glyph` points at it.
 */

const LINE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/**
 * The shared silhouette: a domed head and a hem of three scallops, 17 units wide. Exported so the
 * extension's Overlay draws the same ghost (spec 07 task 3.4).
 */
export const GHOST =
  'M16 3.5C11 3.5 7.5 7.4 7.5 12.4V27.5L10.33 25.25L13.17 27.5L16 25.25L18.83 27.5L21.67 25.25L24.5 27.5V12.4C24.5 7.4 21 3.5 16 3.5Z';

function Eyes(props: { y?: number; left?: number; right?: number; r?: number }) {
  const { y = 13, left = 12.75, right = 19.25, r = 1.6 } = props;
  return (
    <>
      <circle cx={left} cy={y} r={r} fill="currentColor" />
      <circle cx={right} cy={y} r={r} fill="currentColor" />
    </>
  );
}

function Ghost() {
  return (
    <>
      <path d={GHOST} {...LINE} />
      <Eyes />
    </>
  );
}

/** Doppelganger: the front ghost of the pair; the one behind is cut away where they overlap. */
const FRONT =
  'M10.5 9.5C6.4 9.5 3 12.6 3 16.9V29L5.5 27L8 29L10.5 27L13 29L15.5 27L18 29V16.9C18 12.6 14.6 9.5 10.5 9.5Z';
const BEHIND =
  'M21.5 3C17.4 3 14 6.1 14 10.4V22.5L16.5 20.5L19 22.5L21.5 20.5L24 22.5L26.5 20.5L29 22.5V10.4C29 6.1 25.6 3 21.5 3Z';
const DOPPELGANGER_CUT = 'glyph-doppelganger-cut';

const SYMBOLS: Record<Species, ReactElement> = {
  // A dotted, dissolving hem under a solid head.
  Faded: (
    <>
      <path d="M7.5 19V12.4C7.5 7.4 11 3.5 16 3.5S24.5 7.4 24.5 12.4V19" {...LINE} />
      <path
        d="M7.5 19V27.5L10.33 25.25L13.17 27.5L16 25.25L18.83 27.5L21.67 25.25L24.5 27.5V19"
        {...LINE}
        strokeDasharray="0 3"
      />
      <circle cx="12" cy="30.5" r="0.75" fill="currentColor" />
      <circle cx="20" cy="30.5" r="0.75" fill="currentColor" />
      <Eyes />
    </>
  ),
  // A blank name tag, hung from a cord, on the body.
  Nameless: (
    <>
      <Ghost />
      <path d="M12.5 19L16 16.5L19.5 19" {...LINE} strokeWidth={1.25} />
      <rect x="11" y="19" width="10" height="4.75" rx="1.2" {...LINE} />
    </>
  ),
  // A compass needle, its north half filled.
  Lost: (
    <>
      <Ghost />
      <path d="M20 16.5L17.3 21.8L12 24.5L14.7 19.2Z" {...LINE} />
      <path d="M20 16.5L17.3 21.8L14.7 19.2Z" fill="currentColor" />
    </>
  ),
  // Sparks scattered around the ghost.
  Poltergeist: (
    <>
      <Ghost />
      <path d="M3.5 4.5V9M1.25 6.75H5.75" {...LINE} />
      <path d="M28.5 2.5V7M26.25 4.75H30.75" {...LINE} />
      <path d="M28.5 15.5V18.5M27 17H30" {...LINE} />
      <path d="M3.5 16.5V19.5M2 18H5" {...LINE} />
    </>
  ),
  // A small ghost with two horns.
  Imp: (
    <>
      <path
        d="M16 10C12.2 10 9.5 13 9.5 16.8V27.5L11.67 25.75L13.83 27.5L16 25.75L18.17 27.5L20.33 25.75L22.5 27.5V16.8C22.5 13 19.8 10 16 10Z"
        {...LINE}
      />
      <path d="M10.6 13.2C9.4 11.4 9 9.2 9.6 6.6C10.9 8.3 12.2 9.6 13.8 10.5" {...LINE} />
      <path d="M21.4 13.2C22.6 11.4 23 9.2 22.4 6.6C21.1 8.3 19.8 9.6 18.2 10.5" {...LINE} />
      <Eyes y={17.5} left={13.6} right={18.4} r={1.3} />
    </>
  ),
  // A hexagon outline on the body.
  Hex: (
    <>
      <Ghost />
      <path d="M16 16.2L19.29 18.1V21.9L16 23.8L12.71 21.9V18.1Z" {...LINE} />
    </>
  ),
  // A speech bubble with a question mark beside a smaller ghost.
  Babel: (
    <>
      <path
        d="M10 10C6.6 10 3 12.9 3 17.2V28.5L5.33 26.6L7.67 28.5L10 26.6L12.33 28.5L14.67 26.6L17 28.5V17.2C17 12.9 13.4 10 10 10Z"
        {...LINE}
      />
      <Eyes y={17.5} left={7.6} right={12.4} r={1.4} />
      <path
        d="M20 2.5H27.5A2.5 2.5 0 0 1 30 5V10A2.5 2.5 0 0 1 27.5 12.5H22.5L18 15.5L19.5 12.5H20A2.5 2.5 0 0 1 17.5 10V5A2.5 2.5 0 0 1 20 2.5Z"
        {...LINE}
      />
      <path d="M22.35 6A1.4 1.4 0 1 1 24.6 7.1L23.75 8.3" {...LINE} strokeWidth={1.5} />
      <circle cx="23.75" cy="10.3" r="0.7" fill="currentColor" />
    </>
  ),
  // Two overlapped ghosts.
  Doppelganger: (
    <>
      <g mask={`url(#${DOPPELGANGER_CUT})`}>
        <path d={BEHIND} {...LINE} />
        <Eyes y={10.5} left={19.2} right={23.8} r={1.35} />
      </g>
      <path d={FRONT} {...LINE} />
      <Eyes y={17} left={8.2} right={12.8} r={1.35} />
    </>
  ),
  // Two links of a chain on the body.
  Shackle: (
    <>
      <Ghost />
      <rect x="9.75" y="17" width="7.5" height="4.2" rx="2.1" {...LINE} />
      <rect x="14.75" y="19.4" width="7.5" height="4.2" rx="2.1" {...LINE} />
    </>
  ),
  // A plain wisp: the head tapers into a flame-like tail, no hem.
  Wisp: (
    <>
      <path
        d="M16 3.5C11 3.5 7.5 7.4 7.5 12.4C7.5 17.2 10.6 19.6 12.3 22.4C13.6 24.6 13.3 27 11.5 29.5C16.6 28.6 20.8 25.4 22.6 21.2C24 18 24.5 15.4 24.5 12.4C24.5 7.4 21 3.5 16 3.5Z"
        {...LINE}
      />
      <Eyes y={12.5} />
    </>
  ),
};

export function GlyphSprite() {
  return (
    <svg className="glyph-sprite" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {/* Hides the ghost behind wherever the front ghost (and a gap around it) is. */}
        <mask id={DOPPELGANGER_CUT} maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32">
          <rect width="32" height="32" fill="white" />
          <path d={FRONT} fill="black" stroke="black" strokeWidth={4} strokeLinejoin="round" />
        </mask>
      </defs>
      {SPECIES.map((species) => (
        <symbol key={species} id={glyphId(species)} viewBox="0 0 32 32">
          {SYMBOLS[species]}
        </symbol>
      ))}
    </svg>
  );
}
