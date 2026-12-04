import { Check, type LucideIcon } from 'lucide-react';
import { ICON_PROPS } from '../../ui/iconProps';

export interface EffectsSwitchProps {
  id: string;
  icon: LucideIcon;
  label: string;
  pressed: boolean;
  /** Shown and announced under the switch: what it does, or why it cannot be turned on. */
  help: string;
  /** The switch cannot be turned on now (reduced motion, or no Web Audio); the help says why. */
  unavailable: boolean;
  onToggle: () => void;
}

/**
 * One switch of the Effects and sound panel: a toggle button with aria-pressed and the same
 * shape cue as the Reduce motion button (an empty box, or a box with a check), so the state is
 * never shown by color alone, and a short guide line tied to it with aria-describedby.
 */
export function EffectsSwitch(props: EffectsSwitchProps) {
  const Icon = props.icon;
  const helpId = `${props.id}-help`;
  return (
    <div className="lp-fx-switch">
      <button
        id={props.id}
        type="button"
        className="button lp-fx-switch__button"
        aria-pressed={props.pressed}
        aria-disabled={props.unavailable ? true : undefined}
        aria-describedby={helpId}
        onClick={() => {
          if (!props.unavailable) props.onToggle();
        }}
      >
        <Icon {...ICON_PROPS} />
        <span className="lp-fx-switch__label">{props.label}</span>
        <span className="motion-toggle__box" aria-hidden="true">
          {props.pressed && <Check {...ICON_PROPS} size={16} strokeWidth={2} />}
        </span>
      </button>
      <p id={helpId} className="lp-fx-switch__help">
        {props.help}
      </p>
    </div>
  );
}
