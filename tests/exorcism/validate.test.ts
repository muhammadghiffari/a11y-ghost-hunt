import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ASSISTED_TEXT_MAX, LANG_CODE_PATTERN } from '../../src/core/constants';
import type { InputSpec } from '../../src/exorcism/types';
import { validateInput } from '../../src/exorcism/validate';

const spec = (kind: InputSpec['kind'], allowDecorative = false): InputSpec => ({
  kind,
  label: kind,
  maxLength: ASSISTED_TEXT_MAX,
  allowDecorative,
});
const ALT = spec('alt', true);
const LANG = spec('lang');
const TEXT_KINDS = [ALT, spec('title'), spec('label'), LANG] as const;

const whitespace = fc
  .array(fc.constantFrom(' ', '\t', '\n', '\r', '\u00a0', '\u2003', '\ufeff'), { maxLength: 4 })
  .map((parts) => parts.join(''));
const anyText = fc.oneof(
  fc.string({ unit: 'grapheme', maxLength: 40 }),
  fc.string({ unit: 'grapheme-ascii', minLength: 190, maxLength: 220 }),
  fc.constantFrom(
    '',
    ' ',
    '👻'.repeat(ASSISTED_TEXT_MAX),
    '👻'.repeat(ASSISTED_TEXT_MAX + 1),
    'a|b`c',
  ),
);

describe('validateInput (R3.2 to R3.4)', () => {
  it('keeps the text exactly as typed, minus surrounding whitespace', () => {
    expect(validateInput(ALT, { text: '  A loaf of  sourdough \n' })).toEqual({
      ok: true,
      value: 'A loaf of  sourdough',
    });
  });

  it('rejects blank alt text with the message that offers "Decorative image"', () => {
    expect(validateInput(ALT, { text: ' \n\t ' })).toEqual({
      ok: false,
      error: "Alternative text can't be empty. Pick 'Decorative image' if it carries no meaning.",
    });
  });

  it('writes an empty alt only for "Decorative image", and only where it is offered', () => {
    expect(validateInput(ALT, { decorative: true })).toEqual({ ok: true, value: '' });
    expect(validateInput(spec('label'), { decorative: true }).ok).toBe(false);
  });

  it('counts characters, not UTF-16 units, against the 200 limit', () => {
    expect(validateInput(ALT, { text: '👻'.repeat(ASSISTED_TEXT_MAX) }).ok).toBe(true);
    expect(validateInput(ALT, { text: '👻'.repeat(ASSISTED_TEXT_MAX + 1) })).toEqual({
      ok: false,
      error: 'Use at most 200 characters; this has 201.',
    });
  });

  it.each(['en', 'EN', 'pt-BR', 'zh-Hant-TW', 'de-1996', 'sgn-BE-FR'])(
    'accepts the language code %j',
    (code) => {
      expect(validateInput(LANG, { text: ` ${code} ` })).toEqual({ ok: true, value: code });
    },
  );

  it.each(['e', 'english', 'en_US', 'en-', 'en-a', '12', 'en-abcdefghi', 'en US'])(
    'rejects the language code %j with a specific message',
    (code) => {
      const out = validateInput(LANG, { text: code });
      expect(out.ok).toBe(false);
      if (!out.ok) expect(out.error).toContain('language code such as en, fr or pt-BR');
    },
  );
});

describe('validateInput: properties', () => {
  it('Property 8: Blank input is rejected, valid input is written verbatim', () => {
    // Feature: 03-exorcism, Property 8
    // Validates: Requirements 3.2, 3.3
    fc.assert(
      fc.property(
        fc.constantFrom(...TEXT_KINDS),
        whitespace,
        anyText,
        whitespace,
        (kind, a, s, b) => {
          const typed = a + s + b;
          const out = validateInput(kind, { text: typed });
          if (typed.trim() === '') {
            expect(out.ok).toBe(false);
            return;
          }
          // Text kinds within the limit are accepted as typed; any accepted value is the trim.
          const fits = [...typed.trim()].length <= ASSISTED_TEXT_MAX;
          if (kind.kind !== 'lang' && fits) {
            expect(out).toEqual({ ok: true, value: typed.trim() });
          }
          if (out.ok) expect(out.value).toBe(typed.trim());
        },
      ),
    );
  });

  it('Property 9: Language and length validation', () => {
    // Feature: 03-exorcism, Property 9
    // Validates: Requirements 3.4
    const langLike = fc.oneof(
      fc.stringMatching(LANG_CODE_PATTERN, { size: 'small' }),
      fc.string({ unit: 'grapheme-ascii', maxLength: 12 }),
      fc.constantFrom('en-', '-en', 'e', 'en--us', 'en-US-', 'eng-x', 'é'),
    );
    fc.assert(
      fc.property(langLike, whitespace, (code, pad) => {
        const out = validateInput(LANG, { text: pad + code + pad });
        const trimmed = (pad + code + pad).trim();
        const expected =
          LANG_CODE_PATTERN.test(trimmed) && [...trimmed].length <= ASSISTED_TEXT_MAX;
        expect(out.ok).toBe(expected);
      }),
    );
    fc.assert(
      fc.property(fc.constantFrom(...TEXT_KINDS), anyText, (kind, text) => {
        const out = validateInput(kind, { text });
        if ([...text.trim()].length > ASSISTED_TEXT_MAX) expect(out.ok).toBe(false);
      }),
    );
  });
});
