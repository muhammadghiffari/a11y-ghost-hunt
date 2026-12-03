import { ghostId } from '../../core/ghosts';
import type { Ghost } from '../../core/types';
import { RECIPE_TABLE } from '../../exorcism/plan';
import { imgAlt } from '../../exorcism/recipes/imgAlt';
import type { UserInput } from '../../exorcism/types';
import { validateInput } from '../../exorcism/validate';

/** The image of the trial, as the page would have it: no text alternative at all. */
export const ALT_TRIAL_IMAGE = '<img src="sourdough.webp" width="200" height="120">';

/** What the picture shows, for everyone who cannot see it (the trial asks you to describe it). */
export const ALT_TRIAL_PICTURE =
  'The picture shows a round, warm orange loaf of bread with three curved cuts across the top, on a dark board.';

export interface AltTrialResult {
  /** The <img> as the alt-text recipe leaves it, serialized (shown as text). */
  html: string;
  /** True once the recipe wrote an alt attribute: the image-alt ghost has nothing left to haunt. */
  banished: boolean;
  /** The validator's message when the text cannot be used, or null. */
  error: string | null;
}

const GHOST: Ghost = {
  id: ghostId('image-alt', ['img']),
  ruleId: 'image-alt',
  impact: 'critical',
  species: 'Nameless',
  wcag: ['1.1.1'],
  target: ['img'],
  html: ALT_TRIAL_IMAGE,
  rect: null,
  help: 'Images must have alternative text',
  helpUrl: '',
  summary: '',
};

/**
 * Trial (a): the visitor's answer goes through the tool's own alt-text recipe (spec 03 R3), so
 * the same validator decides, and the recipe writes only the visitor's text. An empty answer is
 * not an error yet, only a haunted image.
 */
export function runAltTrial(input: UserInput, parser: DOMParser): AltTrialResult {
  const doc = parser.parseFromString(
    `<!doctype html><html lang="en"><head></head><body>${ALT_TRIAL_IMAGE}</body></html>`,
    'text/html',
  );
  const img = doc.querySelector('img');
  if (img === null) return { html: ALT_TRIAL_IMAGE, banished: false, error: null };
  const changes = imgAlt.apply(img, { doc, ghost: GHOST, input });
  if (changes.length > 0) return { html: img.outerHTML, banished: true, error: null };
  const spec = RECIPE_TABLE.get('image-alt')?.input;
  const checked = spec === undefined ? null : validateInput(spec, input);
  const empty = 'text' in input && input.text.trim() === '';
  return {
    html: img.outerHTML,
    banished: false,
    error: empty || checked === null || checked.ok ? null : checked.error,
  };
}
