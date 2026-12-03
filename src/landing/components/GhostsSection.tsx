import type { Species } from '../../core/types';
import { CUTOUTS, artUrl } from '../art';
import type { SpeciesExample } from '../speciesExamples';
import { CastMember } from './CastMember';
import { SectionHead } from './SectionHead';

export interface GhostsSectionProps {
  examples: readonly SpeciesExample[];
  onShow: (species: Species) => void;
}

/**
 * Section 3, the reference's "haunting cast": every species with its criterion, its defect and
 * how it is fixed. The sculpted figures beside the title are decorative (the busts and the
 * walker from the owner's reference; none stands for a disability) and never sit under text.
 */
export function GhostsSection(props: GhostsSectionProps) {
  const withRecipe = props.examples.filter((e) => e.fix.kind === 'recipe');
  const manual = props.examples.filter((e) => e.fix.kind === 'manual');
  const figures = [CUTOUTS.bustGaunt, CUTOUTS.walker, CUTOUTS.bustHowling];
  return (
    <section id="ghosts" className="lp-section lp-ghosts" aria-labelledby="ghosts-title">
      <div className="lp-ghosts__top">
        <SectionHead id="ghosts-title" eyebrow="The haunting cast" title="The ghosts">
          <p className="lp-lead">
            Each ghost is one problem axe-core found on one element. Its species says what kind of
            problem it is. {String(withRecipe.length)} species have a fix the tool can apply; the
            other {String(manual.length)} need a person, and the Ledger explains how.
          </p>
        </SectionHead>
        <div className="lp-ghosts__figures" aria-hidden="true">
          {figures.map((figure) => (
            <img
              key={figure.file}
              className="lp-ghosts__figure"
              src={artUrl(figure.file)}
              width={figure.width}
              height={figure.height}
              alt=""
              loading="lazy"
              decoding="async"
            />
          ))}
        </div>
      </div>
      <ul className="lp-cast">
        {props.examples.map((example) => (
          <CastMember key={example.species} example={example} onShow={props.onShow} />
        ))}
      </ul>
    </section>
  );
}
