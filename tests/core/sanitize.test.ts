// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { MAX_INPUT_BYTES } from '../../src/core/constants';
import { validateInput } from '../../src/core/sanitize';

describe('validateInput', () => {
  it('accepts ordinary pasted text and returns it unchanged', () => {
    const text = '<p>hello</p>';
    expect(validateInput({ text })).toEqual({ ok: true, value: text });
  });

  it.each(['', ' ', '\n\t  \r\n', '\u00a0\u2003'])(
    'rejects empty or whitespace-only text %j',
    (text) => {
      const result = validateInput({ text });
      expect(result).toMatchObject({ ok: false, error: { code: 'EMPTY' } });
    },
  );

  it('accepts exactly MAX_INPUT_BYTES bytes and rejects one byte more', () => {
    const atLimit = 'a'.repeat(MAX_INPUT_BYTES);
    expect(validateInput({ text: atLimit }).ok).toBe(true);
    const over = validateInput({ text: atLimit + 'a' });
    expect(over).toEqual({
      ok: false,
      error: { code: 'TOO_LARGE', message: 'This page is 513 KB; the limit is 512 KB.' },
    });
  });

  it('measures bytes, not characters', () => {
    // 'é' is 2 bytes in UTF-8, so this is 512 KB + 2 bytes while holding fewer than 512 K characters.
    const text = 'é'.repeat(MAX_INPUT_BYTES / 2 + 1);
    expect(text.length).toBeLessThan(MAX_INPUT_BYTES);
    expect(validateInput({ text })).toMatchObject({ ok: false, error: { code: 'TOO_LARGE' } });
  });

  it.each(['page.html', 'page.htm', 'PAGE.HTML', 'My Page.Htm', 'a.b.html'])(
    'accepts the file name %s',
    (fileName) => {
      expect(validateInput({ text: '<p>x</p>', fileName }).ok).toBe(true);
    },
  );

  it.each(['page.txt', 'page', 'page.html.txt', 'html', 'page.xhtml', ''])(
    'rejects the file name %j',
    (fileName) => {
      expect(validateInput({ text: '<p>x</p>', fileName })).toEqual({
        ok: false,
        error: { code: 'NOT_HTML_FILE', message: 'Upload an .html or .htm file.' },
      });
    },
  );

  it('names the file-type reason before the other reasons', () => {
    expect(validateInput({ text: '', fileName: 'notes.txt' })).toMatchObject({
      ok: false,
      error: { code: 'NOT_HTML_FILE' },
    });
  });

  it('accepts pasted text that has no file name', () => {
    expect(validateInput({ text: '<p>x</p>' }).ok).toBe(true);
  });
});
