import { Sparkles, Volume2, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { ICON_PROPS } from '../../ui/iconProps';
import { EFFECTS_COPY, EFFECTS_TOGGLE_ID, NOT_NOW, SOUND_COPY } from '../effects/preference';
import type { EffectsAndSound } from '../state/useEffectsAndSound';

export interface EffectsPromptProps {
  fx: EffectsAndSound;
}

/**
 * The first-visit question (spec 06 Requirement 12): "Turn on effects?" and "Turn on ambient
 * sound?", each with "Not now". It is not a modal: it sits under the header at the top of the
 * page, takes no focus when it appears, scrolls away with the page and traps nothing; Tab reaches
 * it after the header. Escape closes it from anywhere (what is unanswered counts as "Not now").
 * When motion is reduced it says why the Effects stay off instead of offering them.
 */
export function EffectsPrompt({ fx }: EffectsPromptProps) {
  const root = useRef<HTMLElement>(null);

  /** After an answer removes its row, focus goes on to what is left, or to the header button. */
  const keepFocus = (): void => {
    if (!(root.current?.contains(document.activeElement) ?? false)) return;
    window.requestAnimationFrame(() => {
      const next =
        root.current?.querySelector<HTMLButtonElement>('button') ??
        document.getElementById(EFFECTS_TOGGLE_ID);
      next?.focus();
    });
  };

  const { dismiss } = fx;
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const inside = root.current?.contains(document.activeElement) ?? false;
      dismiss();
      if (inside) document.getElementById(EFFECTS_TOGGLE_ID)?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [dismiss]);

  const row = (
    id: string,
    icon: LucideIcon,
    question: string,
    help: string,
    actions: ReactNode,
  ): ReactNode => {
    const Icon = icon;
    return (
      <div className="lp-fx-ask__row" role="group" aria-labelledby={id}>
        <Icon {...ICON_PROPS} className="lp-fx-ask__icon" />
        <p id={id} className="lp-fx-ask__question">
          <strong>{question}</strong> <span className="lp-fx-ask__help">{help}</span>
        </p>
        <div className="lp-fx-ask__actions">{actions}</div>
      </div>
    );
  };

  const answer = (set: (on: boolean) => void, on: boolean) => () => {
    keepFocus();
    set(on);
  };

  return (
    <aside ref={root} className="lp-fx-ask" aria-label="Effects and sound">
      {fx.effectsChoice === null &&
        (fx.block !== null ? (
          <p className="lp-fx-ask__why">
            <Sparkles {...ICON_PROPS} className="lp-fx-ask__icon" />
            <span>{EFFECTS_COPY.blocked[fx.block]}</span>
          </p>
        ) : (
          row(
            'lp-fx-ask-effects',
            Sparkles,
            EFFECTS_COPY.question,
            EFFECTS_COPY.short,
            <>
              <button type="button" className="button" onClick={answer(fx.setEffects, true)}>
                {EFFECTS_COPY.turnOn}
              </button>
              <button type="button" className="button" onClick={answer(fx.setEffects, false)}>
                {NOT_NOW}
              </button>
            </>,
          )
        ))}
      {fx.soundChoice === null &&
        row(
          'lp-fx-ask-sound',
          Volume2,
          SOUND_COPY.question,
          fx.soundUnavailable ? SOUND_COPY.unavailable : SOUND_COPY.short,
          <>
            {!fx.soundUnavailable && (
              <button type="button" className="button" onClick={answer(fx.setSound, true)}>
                {SOUND_COPY.turnOn}
              </button>
            )}
            <button type="button" className="button" onClick={answer(fx.setSound, false)}>
              {NOT_NOW}
            </button>
          </>,
        )}
      <p className="lp-fx-ask__foot">
        Change these later with Effects in the header. Escape closes this.
      </p>
    </aside>
  );
}
