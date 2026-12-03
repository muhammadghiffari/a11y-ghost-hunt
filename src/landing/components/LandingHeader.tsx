import { GhostMark } from '../../ui/components/GhostMark';
import { MotionToggle } from '../../ui/components/MotionToggle';
import { LandingNav } from './LandingNav';

export interface LandingHeaderProps {
  motion: { reduced: boolean; lockedBySystem: boolean; toggle: () => void };
}

/**
 * The wordmark with the shared ghost mark (aria-hidden beside the name, spec 06 R7.3), the links
 * to the sections, and the shared Reduce motion toggle, which also stops the fog, the hero's
 * light and the 3D graveyard. The same markup is static in index.html, so nothing moves when
 * the script adds the toggle into its reserved place.
 */
export function LandingHeader(props: LandingHeaderProps) {
  return (
    <header className="lp-header">
      <p className="wordmark lp-header__wordmark">
        <GhostMark />
        <span>A11y Ghost Hunt</span>
      </p>
      <LandingNav />
      <div className="lp-header__tools">
        <MotionToggle
          reduced={props.motion.reduced}
          lockedBySystem={props.motion.lockedBySystem}
          onToggle={props.motion.toggle}
        />
      </div>
    </header>
  );
}
