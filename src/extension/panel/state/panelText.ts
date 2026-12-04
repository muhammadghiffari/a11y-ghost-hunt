import { levelSentence } from '../../../core/level';
import { EXT_AUDIT_TIMEOUT_MS, EXT_MESSAGE_MAX } from '../../constants';

// What the side panel says (spec 07 requirements, design.md "Error Handling"), in one place.
// Every failure states the reason and a next step (07-R7.6); the panel shows it in its one
// role="alert" region. Strings from the page or the browser are passed in and rendered as text.

/** 07 design.md, "Error Handling": the panel was opened without a valid `?tab=`. */
export const INVALID_TAB_TEXT = 'Open Ghost Hunt from its toolbar button.';

/** 07-R2.7: announced once when an audit starts. */
export const AUDITING_TEXT = 'Auditing...';

/** 07-R1.5: the port closed, so the tab shows another document. */
export const PAGE_CHANGED_TEXT =
  'This tab shows a new page. Click the Ghost Hunt button in the toolbar to haunt it.';

/** 07-R2.9, shown when frames were left out or axe-core lists `frame-tested` Shadows. */
export const FRAMES_NOTICE = 'Some frames on this page could not be audited.';

/** The owner's privacy decision (2026-12-04), next to the download buttons. */
export const REPORT_NOTE =
  'The report can contain text and addresses from the page. Read it before you share it.';

/** 07-R2.8, R7.5: the retry button. */
export const RETRY_LABEL = 'Try the audit again';

/** 07-R4.3, R3.9: the control that removes the markers from the page at once. */
export const CLEAR_LABEL = 'Clear ghosts from the page';

/** Announced once the panel has asked the page to remove its markers. */
export const CLEARED_TEXT = 'Ghosts cleared from the page.';

/** 07-R3.6, design.md "Error Handling": "Show on page" found no element for the ghost. */
export const ELEMENT_GONE_TEXT =
  'This element is no longer on the page. Haunt again to refresh the list.';

/** 07-R4.5: announced when "Show on page" succeeds, with spec 04's markerLabel. */
export function shownText(label: string): string {
  return `Shown on the page: ${label}`;
}

/** 07-R3.11: how many markers the page drew, for example "12 ghosts marked on the page." */
export function markedText(drawn: number): string {
  if (drawn === 0) return 'No ghosts marked on the page.';
  return `${String(drawn)} ${drawn === 1 ? 'ghost' : 'ghosts'} marked on the page.`;
}

export type PanelFailureCode =
  | 'RESTRICTED'
  | 'TAB_GONE'
  | 'FILE_ACCESS'
  | 'INJECTION_FAILED'
  | 'NOT_HTML'
  | 'AXE_FAILED'
  | 'BUSY'
  | 'TIMEOUT';

export interface PanelFailure {
  code: PanelFailureCode;
  /** The reason and the next step, as plain sentences. */
  text: string;
  /** Whether "Try the audit again" is offered. */
  retry: boolean;
}

/** A browser or axe-core message as one sentence: at most EXT_MESSAGE_MAX characters, a stop. */
function sentence(message: string): string {
  const cut = message.trim().replace(/\s+/g, ' ').slice(0, EXT_MESSAGE_MAX);
  if (cut === '') return '';
  return /[.!?]$/.test(cut) ? cut : `${cut}.`;
}

function joined(...parts: string[]): string {
  return parts.filter((part) => part !== '').join(' ');
}

/** 07-R7.1: a Restricted page; nothing is injected. */
export const RESTRICTED_FAILURE: PanelFailure = {
  code: 'RESTRICTED',
  text: "Ghost Hunt can't run on this page. Chrome and Edge keep extensions off their own pages and off the extension stores. Open a website and click the button again.",
  retry: false,
};

/** 07 design.md, "Error Handling": the tab is gone. */
export const TAB_GONE_FAILURE: PanelFailure = {
  code: 'TAB_GONE',
  text: 'The tab was closed. Open a page and click the Ghost Hunt button in the toolbar.',
  retry: false,
};

/** 07-R7.4. The content type decides (docs/EXTENSION_LOG.md, proposal 1), so a PDF gets this. */
export const NOT_HTML_FAILURE: PanelFailure = {
  code: 'NOT_HTML',
  text: 'Ghost Hunt audits HTML pages only. Open a web page in this tab and click the Ghost Hunt button again.',
  retry: false,
};

/**
 * design.md "Error Handling", BUSY: the page answered that an audit is still running. The Haunt
 * button is disabled during the panel's own audit, so this comes after a timeout, when "Try the
 * audit again" reaches a page whose axe-core has not finished yet (docs/EXTENSION_LOG.md,
 * proposal 12). Said at once, with the next step (07-R7.6).
 */
export const BUSY_FAILURE: PanelFailure = {
  code: 'BUSY',
  text: 'The page is still finishing the last audit. Try again in a moment.',
  retry: true,
};

/** 07-R2.8: no accepted result within EXT_AUDIT_TIMEOUT_MS. */
export const TIMEOUT_FAILURE: PanelFailure = {
  code: 'TIMEOUT',
  text: `The audit timed out after ${String(EXT_AUDIT_TIMEOUT_MS / 1000)} s.`,
  retry: true,
};

/** 07-R7.5: `axe.run` failed in the page; the message comes from the Content script. */
export function axeFailedFailure(message: string): PanelFailure {
  return { code: 'AXE_FAILED', text: `The audit failed: ${sentence(message)}`, retry: true };
}

/**
 * 07-R7.2 and R7.3: injection failed. A `file:` tab needs the file-access setting; any other tab
 * gets the browser's message and the next step. (The pattern table of task 5.1,
 * `classifyInjectionError`, can name more reasons; this is its fallback.)
 */
export function injectionFailure(message: string, isFile: boolean): PanelFailure {
  if (isFile) {
    return {
      code: 'FILE_ACCESS',
      text: "To haunt files on your computer, turn on 'Allow access to file URLs' for Ghost Hunt in chrome://extensions, then click the button again.",
      retry: true,
    };
  }
  return {
    code: 'INJECTION_FAILED',
    text: joined(
      'Ghost Hunt could not run on this page.',
      sentence(message),
      'Click the Ghost Hunt button in the toolbar again, or reload the page.',
    ),
    retry: true,
  };
}

/** 07-R2.7: "Audit finished: 12 ghosts. Haunting level 62 of 100: Haunted." */
export function finishedText(ghosts: number, level: number): string {
  const count = `${String(ghosts)} ${ghosts === 1 ? 'ghost' : 'ghosts'}`;
  return `Audit finished: ${count}. ${levelSentence(level)}.`;
}
