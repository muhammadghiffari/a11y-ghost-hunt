import type { CSSProperties } from 'react';
import { SPECIES } from '../../core/constants';
import type { Species } from '../../core/types';
import { Glyph } from '../../ui/glyphs/Glyph';
import { CUTOUTS, PANORAMA_ART, artUrl, srcSet } from '../art';

export interface GraveyardIllustrationProps {
  selected: Species;
}

/**
 * The graveyard without WebGL: the same ten graves as the 3D view, painted in two rows under the
 * panorama, each with its spirit's glyph and name, the selected one lit. It carries the same
 * information as the 3D view, and both are decorative next to the list of ten buttons, which
 * is what assistive technology reads. Every image is lazy and sized, so nothing shifts.
 */
export function GraveyardIllustration({ selected }: GraveyardIllustrationProps) {
  const stone = CUTOUTS.tombstone;
  return (
    <div className="lp-yard" aria-hidden="true">
      <img
        className="lp-yard__sky"
        src={artUrl(PANORAMA_ART.fallback)}
        srcSet={srcSet(PANORAMA_ART.widths)}
        sizes="(min-width: 1024px) 60vw, 100vw"
        width={PANORAMA_ART.width}
        height={PANORAMA_ART.height}
        alt=""
        loading="lazy"
        decoding="async"
      />
      <img
        className="lp-yard__tree lp-yard__tree--left"
        src={artUrl(CUTOUTS.tree.file)}
        width={CUTOUTS.tree.width}
        height={CUTOUTS.tree.height}
        alt=""
        loading="lazy"
        decoding="async"
      />
      <img
        className="lp-yard__tree lp-yard__tree--right"
        src={artUrl(CUTOUTS.tree.file)}
        width={CUTOUTS.tree.width}
        height={CUTOUTS.tree.height}
        alt=""
        loading="lazy"
        decoding="async"
      />
      <span className="lp-yard__mist" />
      <ol className="lp-yard__graves">
        {SPECIES.map((species, index) => (
          <li
            key={species}
            className={species === selected ? 'lp-grave lp-grave--selected' : 'lp-grave'}
            style={{ '--grave': index } as CSSProperties}
          >
            <span className="lp-grave__spirit">
              <Glyph species={species} />
            </span>
            <img
              className="lp-grave__stone"
              src={artUrl(stone.file)}
              width={stone.width}
              height={stone.height}
              alt=""
              loading="lazy"
              decoding="async"
            />
            <span className="lp-grave__name">{species}</span>
          </li>
        ))}
      </ol>
      <img
        className="lp-yard__lantern"
        src={artUrl(CUTOUTS.pumpkin.file)}
        width={CUTOUTS.pumpkin.width}
        height={CUTOUTS.pumpkin.height}
        alt=""
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}
