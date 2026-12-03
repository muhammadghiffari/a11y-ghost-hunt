import { AltTrial } from './AltTrial';
import { ContrastTrial } from './ContrastTrial';
import { SectionHead } from './SectionHead';
import { TabTrial } from './TabTrial';

/** Section 4: three small exercises that run the tool's own code in the visitor's browser. */
export function TrialsSection() {
  return (
    <section id="trials" className="lp-section" aria-labelledby="trials-title">
      <SectionHead id="trials-title" title="Three trials">
        <p className="lp-lead">
          Three small exercises with the code the tool runs: its alt-text recipe, the tab order and
          its tabindex recipe, and its contrast math. Everything works with the keyboard alone.
        </p>
      </SectionHead>
      <div className="lp-trials">
        <AltTrial />
        <TabTrial />
        <ContrastTrial />
      </div>
    </section>
  );
}
