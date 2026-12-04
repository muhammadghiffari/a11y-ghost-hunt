import { useCallback, useMemo, useState } from 'react';
import { SPECIES } from '../../core/constants';
import type { Species } from '../../core/types';
import { GlyphSprite } from '../../ui/glyphs/GlyphSprite';
import { Atmosphere } from '../../ui/components/Atmosphere';
import { SkipLink } from '../../ui/components/SkipLink';
import { useMotionPreference } from '../../ui/state/useMotionPreference';
import { EXTENSION_COPY, extensionStatus, type ExtensionStatus } from '../extension';
import { speciesExamples } from '../speciesExamples';
import { useEffectsAndSound } from '../state/useEffectsAndSound';
import { EffectsLayer } from './EffectsLayer';
import { EffectsPrompt } from './EffectsPrompt';
import { GhostsSection } from './GhostsSection';
import { GraveyardSection } from './GraveyardSection';
import { HauntSection } from './HauntSection';
import { InstallSection } from './InstallSection';
import { LandingFooter } from './LandingFooter';
import { LandingHeader } from './LandingHeader';
import { LandingHero } from './LandingHero';
import { SourceSection } from './SourceSection';
import { spiritButtonId } from './SpiritList';
import { TrialsSection } from './TrialsSection';

export interface LandingAppProps {
  /** Defaults to the one constant; tests render both states. */
  status?: ExtensionStatus;
}

/**
 * The landing page (spec 06), rebuilt in round 2 from the owner's reference: hero, the graveyard
 * of spirits, the ghosts, the three trials, a recorded haunt, the extension and the source, one
 * continuous night from top to bottom. The selected spirit is shared by the graveyard and the
 * cast of ghosts, which can send a visitor to any spirit's card.
 *
 * The opt-in Effects and ambient sound (spec 06 R12) are off until the visitor turns them on:
 * the first-visit question sits between the header and main, and the Effects' own layer is
 * mounted only while they run (never while motion is reduced).
 */
export function LandingApp(props: LandingAppProps) {
  const motion = useMotionPreference();
  const fx = useEffectsAndSound(motion);
  const copy = EXTENSION_COPY[props.status ?? extensionStatus];
  // The recipes run once, on load, with the browser's own DOMParser (speciesExamples.ts).
  const examples = useMemo(() => speciesExamples(new DOMParser()), []);
  const [selected, setSelected] = useState<Species>(SPECIES[0]);
  const show = useCallback((species: Species) => {
    setSelected(species);
    // After React has rendered the choice, move focus to that spirit's button, which also
    // brings the graveyard into view (no smooth scroll, so reduced motion needs no exception).
    window.requestAnimationFrame(() => {
      document.getElementById(spiritButtonId(species))?.focus();
    });
  }, []);

  return (
    <div className="lp">
      <SkipLink />
      <GlyphSprite />
      <Atmosphere />
      <LandingHeader motion={motion} fx={fx} />
      {fx.asking && <EffectsPrompt fx={fx} />}
      <main id="main" className="lp-main" tabIndex={-1}>
        <LandingHero copy={copy} lantern={fx.effects} />
        <GraveyardSection
          examples={examples}
          selected={selected}
          onSelect={setSelected}
          reducedMotion={motion.reduced}
          effects={fx.effects}
        />
        <GhostsSection examples={examples} onShow={show} />
        <TrialsSection />
        <HauntSection />
        <InstallSection copy={copy} />
        <SourceSection copy={copy} />
      </main>
      <LandingFooter />
      {fx.effects && <EffectsLayer />}
    </div>
  );
}
