import { GlyphSprite } from '../../ui/glyphs/GlyphSprite';
import { Atmosphere } from '../../ui/components/Atmosphere';
import { SkipLink } from '../../ui/components/SkipLink';
import { useMotionPreference } from '../../ui/state/useMotionPreference';
import { EXTENSION_COPY, extensionStatus, type ExtensionStatus } from '../extension';
import { GhostsSection } from './GhostsSection';
import { HauntSection } from './HauntSection';
import { InstallSection } from './InstallSection';
import { LandingFooter } from './LandingFooter';
import { LandingHeader } from './LandingHeader';
import { LandingHero } from './LandingHero';
import { SourceSection } from './SourceSection';
import { TrialsSection } from './TrialsSection';

export interface LandingAppProps {
  /** Defaults to the one constant; tests render both states. */
  status?: ExtensionStatus;
}

/** The landing page (spec 06), extension-first, one continuous night from hero to footer. */
export function LandingApp(props: LandingAppProps) {
  const motion = useMotionPreference();
  const copy = EXTENSION_COPY[props.status ?? extensionStatus];
  return (
    <div className="lp">
      <SkipLink />
      <GlyphSprite />
      <Atmosphere />
      <LandingHeader motion={motion} />
      <main id="main" className="lp-main" tabIndex={-1}>
        <LandingHero copy={copy} />
        <HauntSection copy={copy} />
        <GhostsSection />
        <TrialsSection />
        <InstallSection copy={copy} />
        <SourceSection copy={copy} />
      </main>
      <LandingFooter />
    </div>
  );
}
