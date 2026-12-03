import { useEffect, useRef, useState } from 'react';
import type { Species } from '../../core/types';
import type { SpeciesExample } from '../speciesExamples';
import { criterionText } from '../wcagNames';
import { GraveyardIllustration } from './GraveyardIllustration';
import { SectionHead } from './SectionHead';
import { SpiritCard } from './SpiritCard';
import { SpiritList } from './SpiritList';

export interface GraveyardSectionProps {
  examples: readonly SpeciesExample[];
  selected: Species;
  onSelect: (species: Species) => void;
}

const CARD_ID = 'spirit-card';

/**
 * Section 2, the reference's "sanctuary": ten spirits, one per species, each over its grave. The
 * stage shows the graveyard; beside it, the ten buttons choose a spirit and the card says what
 * it is. A polite status line repeats each choice, so a screen reader hears what the card shows.
 */
export function GraveyardSection(props: GraveyardSectionProps) {
  const example = props.examples.find((e) => e.species === props.selected) ?? props.examples[0];
  const [announcement, setAnnouncement] = useState('');
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (example !== undefined) {
      setAnnouncement(`${example.species}: ${criterionText(example.criterion)}.`);
    }
  }, [example]);

  return (
    <section id="graveyard" className="lp-section lp-graveyard" aria-labelledby="graveyard-title">
      <SectionHead id="graveyard-title" eyebrow="The graveyard" title="Walk among the spirits">
        <p className="lp-lead">
          Ten spirits haunt this graveyard, one for each species of ghost. Choose one to read its
          card: the WCAG criterion, what is wrong, and the fix.
        </p>
        <p>
          The Banished snippets are not written by hand: this page runs the tool’s own recipes on
          the Haunted snippets as it loads. Where there is no recipe, the card shows the Ledger’s
          guidance.
        </p>
      </SectionHead>
      <div className="lp-graveyard__layout">
        <div className="lp-graveyard__stage">
          <GraveyardIllustration selected={props.selected} />
        </div>
        <div className="lp-graveyard__pick">
          <SpiritList selected={props.selected} cardId={CARD_ID} onSelect={props.onSelect} />
          <p className="visually-hidden" role="status">
            {announcement}
          </p>
        </div>
        {example !== undefined && <SpiritCard id={CARD_ID} example={example} />}
      </div>
    </section>
  );
}
