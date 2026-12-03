import { useMemo } from 'react';
import { speciesExamples } from '../speciesExamples';
import { SectionHead } from './SectionHead';
import { SpeciesCard } from './SpeciesCard';

/** Section 3: every species with a real before and after. The recipes run here, on load. */
export function GhostsSection() {
  const examples = useMemo(() => speciesExamples(new DOMParser()), []);
  const withRecipe = examples.filter((e) => e.fix.kind === 'recipe');
  const manual = examples.filter((e) => e.fix.kind === 'manual');
  return (
    <section id="ghosts" className="lp-section" aria-labelledby="ghosts-title">
      <SectionHead id="ghosts-title" title="The ghosts">
        <p className="lp-lead">
          Each ghost is one problem axe-core found on one element. Its species says what kind of
          problem it is. {String(withRecipe.length)} species have a fix the tool can apply; the
          other {String(manual.length)} need a person, and the Ledger explains how.
        </p>
        <p>
          The Banished snippets below are not written by hand: this page runs the tool’s own recipes
          on the Haunted snippets as it loads.
        </p>
      </SectionHead>
      <ul className="lp-species-list lp-species-list--fixable">
        {withRecipe.map((example) => (
          <SpeciesCard key={example.species} example={example} />
        ))}
      </ul>
      <ul className="lp-species-list lp-species-list--manual">
        {manual.map((example) => (
          <SpeciesCard key={example.species} example={example} />
        ))}
      </ul>
    </section>
  );
}
