import type { Species } from '../../core/types';

/** The sprite symbol id of a species glyph, for example `glyph-faded`. */
export function glyphId(species: Species): string {
  return `glyph-${species.toLowerCase()}`;
}
