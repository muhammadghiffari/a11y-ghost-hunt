import type { ReactElement } from 'react';
import { SPECIES } from '../../core/constants';
import type { Species } from '../../core/types';
import { GHOST } from './ghostPath';
import { glyphId } from './glyphId';
import { GLYPH_SHAPES, GLYPH_STROKE_WIDTH, GLYPH_VIEWBOX, type GlyphShape } from './glyphShapes';

/**
 * The species glyphs as one inline SVG sprite (design-system.md, "Species glyphs"; spec 04
 * task 6.1): a 32 by 32 viewBox, one `<symbol>` per species, the shared ghost silhouette plus one
 * cue each. Original drawings, stroked in `currentColor` so they follow the text color and forced
 * colors. Not part of the Lucide icon family. Rendered once by the app; `Glyph` points at it.
 * The shapes are plain data in glyphShapes.ts, which the extension's Overlay draws too (spec 07).
 */

const LINE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: GLYPH_STROKE_WIDTH,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/**
 * The shared silhouette lives in ghostPath.ts, a plain module the extension's Overlay imports
 * without React (spec 07 task 3.4). Re-exported here for the modules that still import it from
 * this file.
 */
export { GHOST };

/** The mask a species' `cut` shapes use, for example `glyph-doppelganger-cut`. */
function cutId(species: Species): string {
  return `${glyphId(species)}-cut`;
}

function cutOf(species: Species): Extract<GlyphShape, { kind: 'cut' }> | undefined {
  return GLYPH_SHAPES[species].find(
    (shape): shape is Extract<GlyphShape, { kind: 'cut' }> => shape.kind === 'cut',
  );
}

function shapeElement(shape: GlyphShape, key: number, species: Species): ReactElement {
  switch (shape.kind) {
    case 'line':
      return (
        <path
          key={key}
          d={shape.d}
          {...LINE}
          {...(shape.strokeWidth === undefined ? {} : { strokeWidth: shape.strokeWidth })}
          {...(shape.dash === undefined ? {} : { strokeDasharray: shape.dash })}
        />
      );
    case 'solid':
      return <path key={key} d={shape.d} fill="currentColor" />;
    case 'dot':
      return <circle key={key} cx={shape.cx} cy={shape.cy} r={shape.r} fill="currentColor" />;
    case 'box':
      return (
        <rect
          key={key}
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          rx={shape.rx}
          {...LINE}
        />
      );
    case 'cut':
      return (
        <g key={key} mask={`url(#${cutId(species)})`}>
          {shape.shapes.map((inner, i) => shapeElement(inner, i, species))}
        </g>
      );
  }
}

export function GlyphSprite() {
  return (
    <svg className="glyph-sprite" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {SPECIES.map((species) => {
          const cut = cutOf(species);
          if (cut === undefined) return null;
          return (
            // Hides the shapes behind wherever the cut path (and a gap around it) is.
            <mask
              key={species}
              id={cutId(species)}
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              width="32"
              height="32"
            >
              <rect width="32" height="32" fill="white" />
              <path
                d={cut.d}
                fill="black"
                stroke="black"
                strokeWidth={cut.width}
                strokeLinejoin="round"
              />
            </mask>
          );
        })}
      </defs>
      {SPECIES.map((species) => (
        <symbol key={species} id={glyphId(species)} viewBox={GLYPH_VIEWBOX}>
          {GLYPH_SHAPES[species].map((shape, i) => shapeElement(shape, i, species))}
        </symbol>
      ))}
    </svg>
  );
}
