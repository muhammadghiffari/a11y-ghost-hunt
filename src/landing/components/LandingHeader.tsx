import { GhostMark } from '../../ui/components/GhostMark';
import { MotionToggle } from '../../ui/components/MotionToggle';
import type { EffectsAndSound } from '../state/useEffectsAndSound';
import { EffectsMenu } from './EffectsMenu';
import { LandingNav } from './LandingNav';

export interface LandingHeaderProps {
  motion: { reduced: boolean; lockedBySystem: boolean; toggle: () => void };
  fx: EffectsAndSound;
}

/**
 * The wordmark with the shared ghost mark (aria-hidden beside the name, spec 06 R7.3), the links
 * to the sections, the shared Reduce motion toggle, which also stops the fog, the hero's light
 * and the 3D graveyard, and the Effects button (spec 06 R12), whose panel turns the opt-in
 * Effects and the ambient sound on and off. The same markup is static in index.html, and the
 * tools' place is reserved there, so nothing moves when the script adds the two buttons.
 * From 1024 px the header stays at the top as a glass bar (landing.css).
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
        <EffectsMenu fx={props.fx} />
      </div>
    </header>
  );
}
