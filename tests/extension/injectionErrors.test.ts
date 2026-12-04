// Spec 07 task 5.1: classifyInjectionError and its pattern table (design.md, "Tab and target
// helpers"; 07-R7.2, R7.3, R7.6). The texts are compared with requirements.md and design.md, and
// the table with the measured messages (docs/EXTENSION_LOG.md: spike S3 and S5, task 5.3).
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { EXT_MESSAGE_MAX } from '../../src/extension/constants';
import {
  FILE_ACCESS_TEXT,
  INJECTION_ERROR_PATTERNS,
  NO_GRANT_TEXT,
  RESTRICTED_TEXT,
  TAB_GONE_TEXT,
  UNKNOWN_LEAD,
  UNKNOWN_NEXT_STEP,
  classifyInjectionError,
} from '../../src/extension/injectionErrors';
import type { TabClass } from '../../src/extension/tabTarget';
import { MEASURED_BROWSER_MESSAGES, browserErrorMessage, tabClass } from '../extensionArbitraries';

const spec = (file: string): string =>
  readFileSync(new URL(`../../.kiro/specs/07-browser-extension/${file}`, import.meta.url), 'utf8');

/** The criteria of Requirement 7 in requirements.md, by number. */
function requirement7(criterion: number): string {
  const text = spec('requirements.md');
  const section = text.slice(
    text.indexOf('### Requirement 7:'),
    text.indexOf('### Requirement 8:'),
  );
  const line = section.split('\n').find((l) => l.startsWith(`${String(criterion)}. `));
  if (line === undefined) throw new Error(`no criterion 7.${String(criterion)}`);
  return line;
}

function quoted(text: string, pattern: RegExp): string {
  const match = pattern.exec(text);
  if (match?.[1] === undefined) throw new Error(`${String(pattern)} not found`);
  return match[1];
}

const { chromeUrl, noHostPermission, closedTab } = MEASURED_BROWSER_MESSAGES;
const NOT_FILE: TabClass[] = ['auditable', 'unknown', 'restricted'];

describe('classifyInjectionError', () => {
  it('uses the texts of requirements.md and design.md', () => {
    expect(RESTRICTED_TEXT).toBe(quoted(requirement7(1), /SHALL say "([^"]+)"/));
    expect(FILE_ACCESS_TEXT).toBe(quoted(requirement7(2), /SHALL say "([^"]+)"/));
    expect(UNKNOWN_LEAD).toBe(quoted(requirement7(3), /otherwise say "([^"]+)"/));
    // design.md's Error Handling table, word for word since 2026-12-04, when the reason and the
    // next step that 07-R7.6 asks for were folded into it (log, proposals 11 and 20).
    const design = spec('design.md');
    expect(NO_GRANT_TEXT).toBe(quoted(design, /`NO_GRANT` \| "([^"]+)"/));
    expect(TAB_GONE_TEXT).toBe(quoted(design, /`TAB_GONE` \| "([^"]+)"/));
  });

  it('holds exactly the measured messages, each with where it was measured', () => {
    expect(INJECTION_ERROR_PATTERNS.map((p) => p.fragment)).toEqual([
      chromeUrl,
      noHostPermission,
      closedTab,
    ]);
    // The spike's S3 and S5, and the closed tab of task 5.3 (docs/EXTENSION_LOG.md).
    for (const row of INJECTION_ERROR_PATTERNS) expect(row.measured).toMatch(/^(S[35]|task 5\.3)/);
  });

  it('gives a closed tab TAB_GONE, as executeScript and tabs.get worded it (task 5.3)', () => {
    for (const message of ['No tab with id: 1691733491', 'No tab with id: 1691733491.']) {
      for (const tab of NOT_FILE) {
        expect(classifyInjectionError(message, tab)).toEqual({
          code: 'TAB_GONE',
          text: TAB_GONE_TEXT,
        });
      }
    }
    // Another wording is not the measured one: the fallback shows it.
    expect(classifyInjectionError('No tab with ID: 5.', 'unknown').code).toBe('UNKNOWN');
  });

  it('gives the measured chrome:// message the text of 07-R7.1', () => {
    for (const tab of NOT_FILE) {
      expect(classifyInjectionError(chromeUrl, tab)).toEqual({
        code: 'RESTRICTED',
        text: RESTRICTED_TEXT,
      });
    }
  });

  it('gives the measured missing-permission message (no Grant, about:blank) NO_GRANT', () => {
    for (const tab of NOT_FILE) {
      expect(classifyInjectionError(noHostPermission, tab)).toEqual({
        code: 'NO_GRANT',
        text: NO_GRANT_TEXT,
      });
    }
  });

  it('finds a measured message inside a longer one, and shows nothing of the rest', () => {
    expect(classifyInjectionError(`Error: ${chromeUrl} (tab 12)`, 'unknown')).toEqual({
      code: 'RESTRICTED',
      text: RESTRICTED_TEXT,
    });
    expect(
      classifyInjectionError(`Uncaught (in promise) ${noHostPermission}\n`, 'auditable'),
    ).toEqual({
      code: 'NO_GRANT',
      text: NO_GRANT_TEXT,
    });
  });

  it('matches the measured words only; a recased message falls back and shows the words', () => {
    expect(classifyInjectionError(chromeUrl.toUpperCase(), 'unknown')).toEqual({
      code: 'UNKNOWN',
      text: `${UNKNOWN_LEAD} CANNOT ACCESS A CHROME:// URL. ${UNKNOWN_NEXT_STEP}`,
    });
  });

  it('asks a file tab for the file-access setting, whatever the message', () => {
    for (const message of [chromeUrl, noHostPermission, 'No tab with id: 3.', '']) {
      expect(classifyInjectionError(message, 'file')).toEqual({
        code: 'FILE_ACCESS',
        text: FILE_ACCESS_TEXT,
      });
    }
  });

  it('shows any other message as one sentence between the lead and the next step', () => {
    expect(classifyInjectionError('Frame with ID 0 was removed.', 'auditable')).toEqual({
      code: 'UNKNOWN',
      text: `${UNKNOWN_LEAD} Frame with ID 0 was removed. ${UNKNOWN_NEXT_STEP}`,
    });
    expect(classifyInjectionError('  Extension context\n\tinvalidated  ', 'unknown').text).toBe(
      `${UNKNOWN_LEAD} Extension context invalidated. ${UNKNOWN_NEXT_STEP}`,
    );
    expect(classifyInjectionError('', 'unknown').text).toBe(`${UNKNOWN_LEAD} ${UNKNOWN_NEXT_STEP}`);
    expect(classifyInjectionError(' \u0000\n\u202e ', 'restricted').text).toBe(
      `${UNKNOWN_LEAD} ${UNKNOWN_NEXT_STEP}`,
    );
  });

  it('drops controls and bidi overrides, which could reorder the panel’s own words', () => {
    expect(classifyInjectionError('a\u202eb\u0007c\u2066d\u2069\u0085e', 'unknown').text).toBe(
      `${UNKNOWN_LEAD} a b c d e. ${UNKNOWN_NEXT_STEP}`,
    );
  });

  it('keeps at most 300 characters of the message and never half of a surrogate pair', () => {
    const middle = (message: string): string => {
      const { text } = classifyInjectionError(message, 'unknown');
      return text.slice(UNKNOWN_LEAD.length + 1, text.length - UNKNOWN_NEXT_STEP.length - 1);
    };
    expect(EXT_MESSAGE_MAX).toBe(300);
    expect(middle('x'.repeat(1_000))).toBe(`${'x'.repeat(300)}.`);
    expect(middle('x'.repeat(300))).toBe(`${'x'.repeat(300)}.`);
    // The ghost emoji is two UTF-16 units; unit 300 would be the second half of the first one.
    expect(middle(`${'a'.repeat(299)}\u{1F47B}\u{1F47B}`)).toBe(`${'a'.repeat(299)}.`);
    expect(middle(`${'a'.repeat(298)}\u{1F47B}\u{1F47B}`)).toBe(`${'a'.repeat(298)}\u{1F47B}.`);
  });
});

const CODES = ['RESTRICTED', 'FILE_ACCESS', 'NO_GRANT', 'TAB_GONE', 'UNKNOWN'];
const FIXED_TEXTS = [RESTRICTED_TEXT, FILE_ACCESS_TEXT, NO_GRANT_TEXT, TAB_GONE_TEXT];

/** The next steps the spec gives (07-R7.1 to R7.3, design.md "Error Handling"); a text ends with one. */
const NEXT_STEPS = [
  'Open a website and click the button again.',
  'then click the button again.',
  'Click the Ghost Hunt button in the toolbar to haunt this page.',
  // TAB_GONE's next step (log, proposal 11). Until task 5.3 no message gave TAB_GONE, so this row
  // was never reached; it read "Click the ..." with a capital, which TAB_GONE_TEXT does not end with.
  'Open a page and click the Ghost Hunt button in the toolbar.',
  'Click the Ghost Hunt button in the toolbar again, or reload the page.',
];

/** Whitespace, C0 and C1 controls, and bidi marks: what a shown message may lose or gain. */
function invisible(c: string): boolean {
  const unit = c.charCodeAt(0);
  return (
    /\s/.test(c) ||
    unit <= 0x1f ||
    (unit >= 0x7f && unit <= 0x9f) ||
    (unit >= 0x202a && unit <= 0x202e) ||
    (unit >= 0x2066 && unit <= 0x2069)
  );
}

/** The other characters of `text`, in order. */
const visible = (text: string): string => [...text].filter((c) => !invisible(c)).join('');

describe('Property 10', () => {
  it('Property 10: Every injection failure gets a plain message', () => {
    // Feature: 07-browser-extension, Property 10
    // Validates: Requirements 7.2, 7.3, 7.6
    fc.assert(
      fc.property(browserErrorMessage, tabClass, (message, tab) => {
        const { code, text } = classifyInjectionError(message, tab);
        expect(CODES).toContain(code);
        expect(text).not.toBe('');
        expect(text.trim()).toBe(text);
        expect(NEXT_STEPS.some((step) => text.endsWith(step))).toBe(true);
        if (tab === 'file') expect(code).toBe('FILE_ACCESS');
        const measured = Object.values(MEASURED_BROWSER_MESSAGES).some((m) => message.includes(m));
        if (tab !== 'file' && measured) expect(code).not.toBe('UNKNOWN');

        if (code !== 'UNKNOWN') {
          // A fixed text: nothing of the browser's message is in it.
          expect(FIXED_TEXTS).toContain(text);
          return;
        }
        // "Ghost Hunt could not run on this page.", the message, the next step (07-R7.3).
        expect(text.startsWith(`${UNKNOWN_LEAD} `)).toBe(true);
        expect(text.endsWith(` ${UNKNOWN_NEXT_STEP}`)).toBe(true);
        const middle = text.slice(UNKNOWN_LEAD.length + 1, -(UNKNOWN_NEXT_STEP.length + 1)).trim();
        const kept = middle.endsWith('.') ? middle.slice(0, -1) : middle;
        // At most 300 characters, all from the start of the message, in order.
        expect(kept.length).toBeLessThanOrEqual(EXT_MESSAGE_MAX);
        expect(visible(message).startsWith(visible(kept))).toBe(true);
        // The browser's words are shown whenever it said something visible.
        expect(middle !== '').toBe(visible(message) !== '');
        expect([...middle].some((c) => invisible(c) && c !== ' ')).toBe(false);
      }),
    );
  });
});
