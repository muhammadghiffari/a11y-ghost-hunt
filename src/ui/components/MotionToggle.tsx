import { Check, Wind } from 'lucide-react';
import { ICON_PROPS } from '../iconProps';

export interface MotionToggleProps {
  reduced: boolean;
  /** The operating system already asks for reduced motion, so the button cannot turn it off. */
  lockedBySystem: boolean;
  onToggle: () => void;
}

export function MotionToggle(props: MotionToggleProps) {
  return (
    <>
      <button
        type="button"
        className="button motion-toggle"
        aria-pressed={props.reduced}
        aria-disabled={props.lockedBySystem ? true : undefined}
        aria-describedby={props.lockedBySystem ? 'motion-locked' : undefined}
        onClick={props.onToggle}
      >
        <Wind {...ICON_PROPS} className="motion-toggle__icon" />
        <span>Reduce motion</span>
        {/* Shape cue for the pressed state: an empty box, or a box with a check. */}
        <span className="motion-toggle__box" aria-hidden="true">
          {props.reduced && <Check {...ICON_PROPS} size={16} strokeWidth={2} />}
        </span>
      </button>
      {props.lockedBySystem && (
        <span id="motion-locked" className="visually-hidden">
          Your system already asks for reduced motion.
        </span>
      )}
    </>
  );
}
