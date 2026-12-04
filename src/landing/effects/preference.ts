/**
 * The landing page's opt-in Effects and ambient Sound (spec 06 Requirement 12). Both are off until
 * the visitor turns them on. Each answer is kept in localStorage, read and written inside
 * try/catch, so a browser that refuses storage still works for the visit and simply asks again
 * next time. Pure functions only; the hook is src/landing/state/useEffectsAndSound.ts.
 */

export type Choice = 'on' | 'off';

export const EFFECTS_KEY = 'ghost-hunt-effects';
export const SOUND_KEY = 'ghost-hunt-sound';

export function readChoice(key: string): Choice | null {
  try {
    const value = window.localStorage.getItem(key);
    return value === 'on' || value === 'off' ? value : null;
  } catch {
    return null;
  }
}

export function writeChoice(key: string, choice: Choice): void {
  try {
    window.localStorage.setItem(key, choice);
  } catch {
    // ignore: the choice still applies for this visit
  }
}

/** Why the Effects are off even if the visitor turned them on: reduced motion always wins. */
export type EffectsBlock = 'system' | 'toggle' | null;

export function effectsBlock(motion: { reduced: boolean; lockedBySystem: boolean }): EffectsBlock {
  if (motion.lockedBySystem) return 'system';
  return motion.reduced ? 'toggle' : null;
}

/** The Effects run only when the visitor chose them and nothing asks for reduced motion. */
export function effectsActive(choice: Choice | null, block: EffectsBlock): boolean {
  return choice === 'on' && block === null;
}

/**
 * The first-visit question is open while one of its questions can still be answered: Effects
 * when they were never answered and motion is not reduced (then the question only explains
 * why they stay off), Sound when it was never answered.
 */
export function asksOnArrival(
  effects: Choice | null,
  sound: Choice | null,
  block: EffectsBlock,
): boolean {
  return (effects === null && block === null) || sound === null;
}

export const EFFECTS_COPY = {
  question: 'Turn on effects?',
  short: 'Light and small spirits follow your pointer.',
  help: 'A lantern light and a few small spirits follow your pointer, the scenery shifts with depth as you scroll, and links to a section glide there.',
  turnOn: 'Turn on effects',
  label: 'Effects',
  blocked: {
    system: 'Effects stay off because your system asks for reduced motion.',
    toggle: 'Effects stay off while Reduce motion is on.',
  },
} as const;

export const SOUND_COPY = {
  question: 'Turn on ambient sound?',
  short: 'A quiet wind, made by your browser.',
  help: 'A quiet wind, made by your browser from noise, with no recordings. It plays only after you turn it on and pauses while this tab is hidden.',
  turnOn: 'Turn on sound',
  label: 'Ambient sound',
  unavailable: 'This browser has no Web Audio, so there is no sound to turn on.',
} as const;

export const NOT_NOW = 'Not now';

/** The header button that opens the Effects and sound panel; focus returns to it. */
export const EFFECTS_TOGGLE_ID = 'lp-fx-toggle';
