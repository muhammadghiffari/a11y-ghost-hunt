import { LANG_CODE_PATTERN } from '../core/constants';
import type { Result } from '../core/types';
import type { InputSpec, UserInput } from './types';

const BLANK: Record<InputSpec['kind'], string> = {
  alt: "Alternative text can't be empty. Pick 'Decorative image' if it carries no meaning.",
  lang: "The language code can't be empty. Enter one such as en, fr or pt-BR.",
  title: "The page title can't be empty. Enter a few words that name the page.",
  label: "The name can't be empty. Enter the words a screen reader should say for this control.",
};

const BAD_LANG =
  'Enter a language code such as en, fr or pt-BR: 2 or 3 letters, then optional parts of 2 to 8 letters or digits, each after a hyphen.';

/** Length in characters as people count them (code points, so an emoji is one). */
function characters(text: string): number {
  return [...text].length;
}

/**
 * The exact value to write for an assisted recipe, or the message to show beside the field
 * (R3.2 to R3.4). Text is trimmed and otherwise kept as typed; it is never generated,
 * translated or rewritten. Only "Decorative image" yields an empty value.
 */
export function validateInput(spec: InputSpec, input: UserInput): Result<string, string> {
  if ('decorative' in input) {
    return spec.allowDecorative
      ? { ok: true, value: '' }
      : { ok: false, error: 'Only an image can be marked decorative.' };
  }
  const value = input.text.trim();
  if (value === '') return { ok: false, error: BLANK[spec.kind] };
  const length = characters(value);
  if (length > spec.maxLength) {
    return {
      ok: false,
      error: `Use at most ${String(spec.maxLength)} characters; this has ${String(length)}.`,
    };
  }
  if (spec.kind === 'lang' && !LANG_CODE_PATTERN.test(value)) return { ok: false, error: BAD_LANG };
  return { ok: true, value };
}
