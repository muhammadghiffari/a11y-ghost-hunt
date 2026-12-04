import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MotionPreference } from '../../ui/state/useMotionPreference';
import type { Ambient } from '../effects/ambient';
import {
  EFFECTS_KEY,
  SOUND_KEY,
  asksOnArrival,
  effectsActive,
  effectsBlock,
  readChoice,
  writeChoice,
  type Choice,
  type EffectsBlock,
} from '../effects/preference';

export interface EffectsAndSound {
  /** The stored answers; null means never answered. */
  effectsChoice: Choice | null;
  soundChoice: Choice | null;
  /** The Effects run now: chosen, and motion is not reduced. */
  effects: boolean;
  /** Why the Effects are held off, if they are. */
  block: EffectsBlock;
  /** The ambient sound plays now. It never starts without a press in this visit. */
  sound: boolean;
  /** The browser has no Web Audio. */
  soundUnavailable: boolean;
  /** The first-visit question is open. */
  asking: boolean;
  setEffects: (on: boolean) => void;
  setSound: (on: boolean) => void;
  /** Closes the question; a question left unanswered counts as "Not now". */
  dismiss: () => void;
}

type AudioContextClass = typeof AudioContext;

function audioContextClass(): AudioContextClass | null {
  if (typeof window === 'undefined') return null;
  // Typed as optional: jsdom and some older browsers have neither (Safari before 14.1 has only
  // the prefixed one).
  const w = window as { AudioContext?: AudioContextClass; webkitAudioContext?: AudioContextClass };
  return typeof w.AudioContext === 'function'
    ? w.AudioContext
    : typeof w.webkitAudioContext === 'function'
      ? w.webkitAudioContext
      : null;
}

/**
 * The page's opt-in Effects and ambient Sound (spec 06 Requirement 12). The Effects choice is
 * written to `html[data-effects]` ('on' only while they run), which landing.css keys on next to
 * `html[data-motion]`. Reduced motion, from the system or the Reduce motion button, holds the
 * Effects off whatever was chosen.
 *
 * Sound: the AudioContext is created inside the visitor's press (setSound(true)), the mix is
 * loaded after it, and it fades out and suspends while the tab is hidden. After a reload the
 * stored answer only keeps the question from coming back: the sound waits for a new press.
 */
export function useEffectsAndSound(motion: MotionPreference): EffectsAndSound {
  const [effectsChoice, setEffectsChoice] = useState<Choice | null>(() => readChoice(EFFECTS_KEY));
  const [soundChoice, setSoundChoice] = useState<Choice | null>(() => readChoice(SOUND_KEY));
  const [dismissed, setDismissed] = useState(false);
  const [sound, setSoundOn] = useState(false);
  const [soundUnavailable] = useState(() => audioContextClass() === null);
  const block = effectsBlock(motion);
  const effects = effectsActive(effectsChoice, block);
  const asking = !dismissed && asksOnArrival(effectsChoice, soundChoice, block);

  useLayoutEffect(() => {
    document.documentElement.dataset['effects'] = effects ? 'on' : 'off';
  }, [effects]);

  const setEffects = useCallback((on: boolean) => {
    const next: Choice = on ? 'on' : 'off';
    setEffectsChoice(next);
    writeChoice(EFFECTS_KEY, next);
  }, []);

  // The playing mix, and the context it plays into.
  const ambient = useRef<Ambient | null>(null);
  const context = useRef<AudioContext | null>(null);

  const stopSound = useCallback(() => {
    if (ambient.current !== null) ambient.current.stop();
    else void context.current?.close();
    ambient.current = null;
    context.current = null;
  }, []);

  const setSound = useCallback(
    (on: boolean) => {
      const next: Choice = on ? 'on' : 'off';
      setSoundChoice(next);
      writeChoice(SOUND_KEY, next);
      if (!on) {
        stopSound();
        setSoundOn(false);
        return;
      }
      const Context = audioContextClass();
      if (Context === null || context.current !== null) return;
      let ctx: AudioContext;
      try {
        ctx = new Context();
      } catch {
        return;
      }
      context.current = ctx;
      // Inside the press, so the browser lets it run.
      void ctx.resume();
      setSoundOn(true);
      import('../effects/ambient').then(
        ({ startAmbient }) => {
          if (context.current !== ctx) {
            void ctx.close();
            return;
          }
          ambient.current = startAmbient(ctx);
          if (document.visibilityState === 'hidden') ambient.current.pause();
        },
        () => {
          // The mix did not load: say so by switching the button back off.
          if (context.current === ctx) {
            void ctx.close();
            context.current = null;
            setSoundOn(false);
          }
        },
      );
    },
    [stopSound],
  );

  // Pause while the tab is hidden; play on when it is visible again.
  useEffect(() => {
    if (!sound) return;
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') ambient.current?.pause();
      else ambient.current?.resume();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [sound]);

  // Leaving the page stops the sound.
  useEffect(() => stopSound, [stopSound]);

  const dismiss = useCallback(() => {
    setDismissed(true);
    if (effectsChoice === null && block === null) {
      setEffectsChoice('off');
      writeChoice(EFFECTS_KEY, 'off');
    }
    if (soundChoice === null) {
      setSoundChoice('off');
      writeChoice(SOUND_KEY, 'off');
    }
  }, [effectsChoice, soundChoice, block]);

  return {
    effectsChoice,
    soundChoice,
    effects,
    block,
    sound,
    soundUnavailable,
    asking,
    setEffects,
    setSound,
    dismiss,
  };
}
