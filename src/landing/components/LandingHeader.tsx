import { GhostMark } from '../../ui/components/GhostMark';
import { MotionToggle } from '../../ui/components/MotionToggle';

export interface LandingHeaderProps {
  motion: { reduced: boolean; lockedBySystem: boolean; toggle: () => void };
}

/**
 * The wordmark with the shared ghost mark (aria-hidden beside the name, spec 06 R7.3) and the
 * shared Reduce motion toggle, which is also the pause control for the fog and the ghost.
 */
export function LandingHeader(props: LandingHeaderProps) {
  return (
    <header className="lp-header">
      <p className="wordmark lp-header__wordmark">
        <GhostMark />
        <span>A11y Ghost Hunt</span>
      </p>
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
