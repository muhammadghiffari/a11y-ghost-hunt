// Report file names (src/ui/state/download.ts), shared by the web app and the extension's panel.
// A name never passes FILE_NAME_MAX_BYTES (255), the file name limit of common file systems. Found
// in spec 07 task 7.4 (PR #24): a 189-character page path gave a 216-character name, and nothing
// stopped a longer path from passing 255. Short names are what they were before the cap.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { FILE_NAME_MAX_BYTES, reportFileName } from '../../src/ui/state/download';
import { pageUrl } from '../extensionArbitraries';

const bytes = (text: string): number => new TextEncoder().encode(text).length;
/** What a name made by download.ts may hold (fileBase). */
const SAFE = /^[A-Za-z0-9._-]+$/;
const EXTENSIONS = ['json', 'md'] as const;
const suffixOf = (extension: 'json' | 'md'): string => `-report.${extension}`;

describe('reportFileName', () => {
  it('keeps the names it gave before for short targets', () => {
    expect(reportFileName('cursed-bakery.html', 'json')).toBe('cursed-bakery-report.json');
    expect(reportFileName('cursed-bakery.html', 'md')).toBe('cursed-bakery-report.md');
    expect(reportFileName('http://127.0.0.1:41731/shop/cart.html', 'json')).toBe(
      'http-127.0.0.1-41731-shop-cart-report.json',
    );
    expect(reportFileName('', 'json')).toBe('page-report.json');
    expect(reportFileName('***', 'md')).toBe('page-report.md');
  });

  it('leaves the 216-byte name of a 189-character path alone and cuts a longer path to 255 bytes', () => {
    // As in panelReflowShortcut.spec.ts: a page at a path of 189 characters, ending in .html.
    const path = `/${'a'.repeat(183)}.html`;
    expect(path).toHaveLength(189);
    const name = reportFileName(`http://127.0.0.1:41731${path}`, 'json');
    expect(bytes(name)).toBe(216);
    expect(name).toBe(`http-127.0.0.1-41731-${'a'.repeat(183)}-report.json`);

    const long = reportFileName(`https://example.com/${'b'.repeat(2_000)}/cart.html`, 'json');
    expect(bytes(long)).toBe(FILE_NAME_MAX_BYTES);
    expect(long.startsWith('https-example.com-bbb')).toBe(true);
    expect(long.endsWith('b-report.json')).toBe(true);
  });

  it('does not leave a dash or a dot where the cut falls', () => {
    const suffix = suffixOf('json');
    const keep = FILE_NAME_MAX_BYTES - suffix.length;
    // The kept part would end in "-." and the name would read "...x-.-report.json".
    const target = `${'x'.repeat(keep - 2)}/.${'y'.repeat(50)}`;
    const name = reportFileName(target, 'json');
    expect(name).toBe(`${'x'.repeat(keep - 2)}${suffix}`);
    expect(bytes(name)).toBeLessThanOrEqual(FILE_NAME_MAX_BYTES);
  });
});

/** Target names of every kind: page addresses, demo and file names, junk, very long strings. */
const targetName = fc.oneof(
  pageUrl,
  fc.string(),
  fc.string({ unit: 'grapheme', maxLength: 400 }),
  fc.string({ unit: 'binary', maxLength: 400 }),
  fc.string({ minLength: 200, maxLength: 3_000 }),
  fc
    .tuple(fc.webUrl(), fc.string({ unit: 'grapheme', minLength: 100, maxLength: 1_000 }))
    .map(([url, tail]) => `${url}/${tail}`),
  fc.integer({ min: 0, max: 600 }).map((n) => `${'/.-'.repeat(n)}page.html`),
);

/** Characters download.ts keeps as they are and never strips, so the expected name is known. */
const plainChar = fc.constantFrom(
  ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_'.split(''),
);
const plainStem = fc.oneof(
  fc.string({ unit: plainChar, minLength: 1, maxLength: 300 }),
  // Around the cut: 255 - 12 = 243 for .json and 255 - 10 = 245 for .md.
  fc
    .integer({ min: 235, max: 255 })
    .chain((n) => fc.string({ unit: plainChar, minLength: n, maxLength: n })),
);

describe('reportFileName: properties (fast-check)', () => {
  it('every name fits in 255 bytes, holds only safe characters and ends with its suffix', () => {
    fc.assert(
      fc.property(targetName, fc.constantFrom(...EXTENSIONS), (target, extension) => {
        const name = reportFileName(target, extension);
        expect(bytes(name)).toBeLessThanOrEqual(FILE_NAME_MAX_BYTES);
        expect(name).toMatch(SAFE);
        expect(name.endsWith(suffixOf(extension))).toBe(true);
        expect(name.length).toBeGreaterThan(suffixOf(extension).length);
        expect(/^[-.]/.test(name)).toBe(false);
      }),
    );
  });

  it('a name that fits is unchanged; a longer one keeps its start, cut at the limit', () => {
    fc.assert(
      fc.property(plainStem, fc.constantFrom(...EXTENSIONS), (stem, extension) => {
        const suffix = suffixOf(extension);
        const keep = FILE_NAME_MAX_BYTES - suffix.length;
        const name = reportFileName(stem, extension);
        expect(name).toBe(`${stem.length <= keep ? stem : stem.slice(0, keep)}${suffix}`);
        expect(bytes(name)).toBe(Math.min(stem.length, keep) + suffix.length);
      }),
    );
  });
});
