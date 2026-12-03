import type { Species } from '../../core/types';
import { Glyph } from '../../ui/glyphs/Glyph';
import type { SpeciesExample } from '../speciesExamples';
import { criterionText } from '../wcagNames';

export interface CastMemberProps {
  example: SpeciesExample;
  onShow: (species: Species) => void;
}

/** How a species is fixed, in two or three words. */
function fixText(example: SpeciesExample): string {
  if (example.fix.kind === 'manual') return 'Needs a person';
  return example.fix.mode === 'auto' ? 'Automatic recipe' : 'Assisted recipe';
}

/**
 * One species in the cast: glyph, name, criterion, the defect and how it is fixed. "Show in the
 * graveyard" selects it there and moves focus to its button; the species is part of the
 * button's name after the visible words, so speech input can say what is on screen.
 */
export function CastMember({ example, onShow }: CastMemberProps) {
  return (
    <li className="lp-cast__member">
      <Glyph species={example.species} className="lp-cast__glyph" />
      <h3 className="lp-cast__name">{example.species}</h3>
      <p className="lp-cast__wcag">{criterionText(example.criterion)}</p>
      <p className="lp-cast__defect">{example.defect}</p>
      <p className="lp-cast__fix">{fixText(example)}</p>
      <button
        type="button"
        className="button lp-cast__show"
        onClick={() => {
          onShow(example.species);
        }}
      >
        Show in the graveyard<span className="visually-hidden">: {example.species}</span>
      </button>
    </li>
  );
}
