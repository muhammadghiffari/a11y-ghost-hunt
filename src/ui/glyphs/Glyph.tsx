import type { Species } from '../../core/types';
import { glyphId } from './glyphId';

export interface GlyphProps {
  species: Species;
  className?: string | undefined;
}

/**
 * One species glyph from the sprite (`GlyphSprite`). Always decorative: the species name is
 * written next to it as text, so it is hidden from assistive technology.
 */
export function Glyph(props: GlyphProps) {
  const className = props.className === undefined ? 'glyph' : `glyph ${props.className}`;
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <use href={`#${glyphId(props.species)}`} />
    </svg>
  );
}
