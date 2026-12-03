import { SPECIES } from '../../core/constants';
import type { Species } from '../../core/types';
import { Glyph } from '../../ui/glyphs/Glyph';

export interface SpiritListProps {
  selected: Species;
  /** The id of the card the buttons fill (aria-controls). */
  cardId: string;
  onSelect: (species: Species) => void;
}

/** The id of a spirit's button, so other sections can move focus to it. */
export function spiritButtonId(species: Species): string {
  return `spirit-${species.toLowerCase()}`;
}

/**
 * The ten spirits as real buttons, in SPECIES order. Everything the 3D view lets a pointer do
 * (select a spirit) these do for every input; the selected one is aria-current, with a solid
 * lit edge and a check-shaped notch, so the state is never color alone.
 */
export function SpiritList(props: SpiritListProps) {
  return (
    <ul className="lp-spirits" aria-label="The ten spirits">
      {SPECIES.map((species) => {
        const current = species === props.selected;
        return (
          <li key={species}>
            <button
              id={spiritButtonId(species)}
              type="button"
              className="lp-spirits__button"
              aria-current={current ? 'true' : undefined}
              aria-controls={props.cardId}
              onClick={() => {
                props.onSelect(species);
              }}
            >
              <Glyph species={species} className="lp-spirits__glyph" />
              <span>{species}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
