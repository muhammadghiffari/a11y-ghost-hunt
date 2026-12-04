import { Sparkles, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ICON_PROPS } from '../../ui/iconProps';
import { EFFECTS_COPY, EFFECTS_TOGGLE_ID, SOUND_COPY } from '../effects/preference';
import type { EffectsAndSound } from '../state/useEffectsAndSound';
import { EffectsSwitch } from './EffectsSwitch';

export interface EffectsMenuProps {
  fx: EffectsAndSound;
}

const PANEL_ID = 'lp-fx-panel';

/**
 * The header's Effects button (spec 06 Requirement 12): a disclosure that opens a small panel
 * with the two switches, Effects and Ambient sound, each with its guide line. The panel is not a
 * modal and traps nothing: Escape closes it (focus returns to the button when it was inside), so
 * does a press outside it or on the button again. Opening it also closes the first-visit
 * question, which asks the same two things.
 */
export function EffectsMenu({ fx }: EffectsMenuProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const inside = wrap.current?.contains(document.activeElement) ?? false;
      setOpen(false);
      if (inside) button.current?.focus();
    };
    const onDown = (e: PointerEvent): void => {
      if (e.target instanceof Node && (wrap.current?.contains(e.target) ?? false)) return;
      setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  return (
    <div ref={wrap} className="lp-fx-menu">
      <button
        ref={button}
        id={EFFECTS_TOGGLE_ID}
        type="button"
        className="button lp-fx-toggle"
        aria-expanded={open}
        aria-controls={open ? PANEL_ID : undefined}
        onClick={() => {
          if (!open && fx.asking) fx.dismiss();
          setOpen((o) => !o);
        }}
      >
        <Sparkles {...ICON_PROPS} />
        <span className="lp-fx-toggle__label">{EFFECTS_COPY.label}</span>
        <span className="visually-hidden"> and sound</span>
      </button>
      {open && (
        <div id={PANEL_ID} className="lp-fx-panel" role="group" aria-labelledby="lp-fx-panel-title">
          <p id="lp-fx-panel-title" className="lp-fx-panel__title">
            Effects and sound
          </p>
          <p className="lp-fx-panel__lead">Both stay off until you turn them on.</p>
          <EffectsSwitch
            id="lp-fx-effects"
            icon={Sparkles}
            label={EFFECTS_COPY.label}
            pressed={fx.effects}
            unavailable={fx.block !== null}
            help={fx.block !== null ? EFFECTS_COPY.blocked[fx.block] : EFFECTS_COPY.help}
            onToggle={() => {
              fx.setEffects(!fx.effects);
            }}
          />
          <EffectsSwitch
            id="lp-fx-sound"
            icon={Volume2}
            label={SOUND_COPY.label}
            pressed={fx.sound}
            unavailable={fx.soundUnavailable}
            help={fx.soundUnavailable ? SOUND_COPY.unavailable : SOUND_COPY.help}
            onToggle={() => {
              fx.setSound(!fx.sound);
            }}
          />
        </div>
      )}
    </div>
  );
}
