// What the side panel says when chrome.scripting.executeScript rejects (spec 07 design.md, "Tab
// and target helpers"; 07-R7.2, R7.3, R7.6). Pure: no chrome.*, no DOM. The pattern table holds
// only messages measured in the browser (docs/EXTENSION_LOG.md: spike S3 and S5, task 5.3).
// Browser messages are not a stable API, so the fallback names the next step on its own and
// shows the browser's words.
import { EXT_MESSAGE_MAX } from './constants';
import type { TabClass } from './tabTarget';

export type InjectionFailure = 'RESTRICTED' | 'FILE_ACCESS' | 'NO_GRANT' | 'TAB_GONE' | 'UNKNOWN';

export interface InjectionFailureText {
  code: InjectionFailure;
  /** The reason and a next step, as plain sentences (07-R7.6). */
  text: string;
}

/** 07-R7.1, word for word. */
export const RESTRICTED_TEXT =
  "Ghost Hunt can't run on this page. Chrome and Edge keep extensions off their own pages and off the extension stores. Open a website and click the button again.";

/** 07-R7.2, word for word. */
export const FILE_ACCESS_TEXT =
  "To haunt files on your computer, turn on 'Allow access to file URLs' for Ghost Hunt in chrome://extensions, then click the button again.";

/**
 * The Grant is gone or never came. design.md's text is the second sentence; the first states the
 * reason, which 07-R7.6 asks for (docs/EXTENSION_LOG.md, proposal 20).
 */
export const NO_GRANT_TEXT =
  'Ghost Hunt reads a page only after you click its button in that tab. Click the Ghost Hunt button in the toolbar to haunt this page.';

/**
 * The tab closed. design.md has only "The tab was closed."; the next step is the one the panel
 * already shows (docs/EXTENSION_LOG.md, proposal 11). The panel usually learns of a closed tab
 * when chrome.tabs.get fails, before it injects; the pattern below covers a tab that closes
 * between that read and the injection.
 */
export const TAB_GONE_TEXT =
  'The tab was closed. Open a page and click the Ghost Hunt button in the toolbar.';

/** 07-R7.3: the start of the fallback, followed by the browser's message. */
export const UNKNOWN_LEAD = 'Ghost Hunt could not run on this page.';

/** 07-R7.3: the fallback's next step, after the browser's message. */
export const UNKNOWN_NEXT_STEP =
  'Click the Ghost Hunt button in the toolbar again, or reload the page.';

export interface InjectionErrorPattern {
  /** Matched when the browser's message contains it, case and all. */
  readonly fragment: string;
  readonly code: 'RESTRICTED' | 'NO_GRANT' | 'TAB_GONE';
  /** Where the message was measured (docs/EXTENSION_LOG.md). */
  readonly measured: string;
}

/**
 * The measured messages, in the order they are tried. A PDF tab is not here: the browser does
 * not refuse it (S5), so injection succeeds and content.js answers NOT_HTML, and the panel says
 * "Ghost Hunt audits HTML pages only." (07-R7.4). Add a row only with a measurement in the log.
 */
export const INJECTION_ERROR_PATTERNS: readonly InjectionErrorPattern[] = [
  {
    fragment: 'Cannot access a chrome:// URL',
    code: 'RESTRICTED',
    measured: 'S5: chrome://version/, with the e2e build and with <all_urls>',
  },
  {
    fragment:
      'Cannot access contents of the page. Extension manifest must request permission to access the respective host.',
    code: 'NO_GRANT',
    measured:
      'S3 (b): the release build on http://127.0.0.1 with no click; S5: about:blank, also with <all_urls>',
  },
  {
    // executeScript said "No tab with id: <id>" and chrome.tabs.get "No tab with id: <id>.".
    fragment: 'No tab with id: ',
    code: 'TAB_GONE',
    measured:
      'task 5.3: executeScript (allFrames and frame 0) and tabs.get on a closed tab, e2e build',
  },
];

const FIXED_TEXT: Readonly<Record<InjectionErrorPattern['code'], string>> = {
  RESTRICTED: RESTRICTED_TEXT,
  NO_GRANT: NO_GRANT_TEXT,
  TAB_GONE: TAB_GONE_TEXT,
};

/**
 * C0 and C1 controls, and the bidi embeddings, overrides and isolates, which could reorder the
 * panel's own words around the message (the message can hold a page's address).
 */
function isUnshown(unit: number): boolean {
  return (
    unit <= 0x1f ||
    (unit >= 0x7f && unit <= 0x9f) ||
    (unit >= 0x202a && unit <= 0x202e) ||
    (unit >= 0x2066 && unit <= 0x2069)
  );
}

const isHigh = (unit: number): boolean => unit >= 0xd800 && unit <= 0xdbff;
const isLow = (unit: number): boolean => unit >= 0xdc00 && unit <= 0xdfff;

/** At most `max` UTF-16 units of `text`, never ending in half of a surrogate pair it split. */
function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const splitsPair = isHigh(text.charCodeAt(max - 1)) && isLow(text.charCodeAt(max));
  return text.slice(0, splitsPair ? max - 1 : max);
}

/** The browser's message as one sentence: one line, at most EXT_MESSAGE_MAX characters, a stop. */
function browserSentence(message: string): string {
  const shown = Array.from(message, (c) =>
    c.length === 1 && isUnshown(c.charCodeAt(0)) ? ' ' : c,
  );
  const line = shown.join('').replace(/\s+/g, ' ').trim();
  const kept = cut(line, EXT_MESSAGE_MAX).trimEnd();
  if (kept === '') return '';
  return /[.!?]$/.test(kept) ? kept : `${kept}.`;
}

/**
 * The code and the text for a failed injection into a tab of class `tab` (07-R7.2, R7.3). A
 * `file` tab always needs the file-access setting. Otherwise the first pattern whose fragment
 * the message contains decides, and its fixed text carries nothing of the message. Anything else
 * is UNKNOWN: "Ghost Hunt could not run on this page.", at most EXT_MESSAGE_MAX characters of the
 * browser's message, and the next step. Never throws.
 */
export function classifyInjectionError(message: string, tab: TabClass): InjectionFailureText {
  if (tab === 'file') return { code: 'FILE_ACCESS', text: FILE_ACCESS_TEXT };
  const match = INJECTION_ERROR_PATTERNS.find((p) => message.includes(p.fragment));
  if (match !== undefined) return { code: match.code, text: FIXED_TEXT[match.code] };
  const said = browserSentence(message);
  return {
    code: 'UNKNOWN',
    text: [UNKNOWN_LEAD, said, UNKNOWN_NEXT_STEP].filter((part) => part !== '').join(' '),
  };
}
