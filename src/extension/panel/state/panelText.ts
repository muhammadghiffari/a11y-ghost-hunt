import { MAX_MARKERS } from '../../../core/constants';
import { levelSentence } from '../../../core/level';
import { EXT_AUDIT_TIMEOUT_MS, EXT_MESSAGE_MAX } from '../../constants';
import {
  RESTRICTED_TEXT,
  TAB_GONE_TEXT,
  classifyInjectionError,
  type InjectionFailure,
} from '../../injectionErrors';
import type { TabClass } from '../../tabTarget';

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

/**
 * Announced instead of shownText when "Show on page" scrolled to a ghost past the cap, which has
 * no marker and no chip (07-R3.8). The web app's words for its Stage (App.tsx), for the page.
 */
export const CAPPED_TEXT = `The page is scrolled to this ghost. It has no marker, because only the first ${String(MAX_MARKERS)} ghosts get one.`;

/**
 * "Show on page" found the element but could not mark it: it has no position on the page now
 * (hidden or empty since the audit), or the page's filters hide it. Shown in the alert region.
 */
export const NO_MARKER_TEXT =
  'This ghost has no marker on the page now. Haunt again to refresh the list.';

/** 07-R3.11: how many markers the page drew, for example "12 ghosts marked on the page." */
export function markedText(drawn: number): string {
  if (drawn === 0) return 'No ghosts marked on the page.';
  return `${String(drawn)} ${drawn === 1 ? 'ghost' : 'ghosts'} marked on the page.`;
}

/** design.md's Error Handling codes: the injection failures of injectionErrors.ts, then the rest. */
export type PanelFailureCode = InjectionFailure | 'NOT_HTML' | 'AXE_FAILED' | 'BUSY' | 'TIMEOUT';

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

/**
 * Whether "Try the audit again" is offered after an injection failure (07-R7.6). Not where the
 * same page always gives the same answer: a browser page (RESTRICTED) or a closed tab. Offered
 * where something outside the panel can change the answer: the file-access setting
 * (FILE_ACCESS), a click on the toolbar button, which gives the Grant (NO_GRANT; whether that
 * click also reloads an open panel is not measured, M1), or a reload (UNKNOWN).
 */
const INJECTION_RETRY: Readonly<Record<InjectionFailure, boolean>> = {
  RESTRICTED: false,
  TAB_GONE: false,
  FILE_ACCESS: true,
  NO_GRANT: true,
  UNKNOWN: true,
};

/** 07-R7.1: a Restricted page; nothing is injected. The text is injectionErrors.ts's. */
export const RESTRICTED_FAILURE: PanelFailure = {
  code: 'RESTRICTED',
  text: RESTRICTED_TEXT,
  retry: INJECTION_RETRY.RESTRICTED,
};

/** 07 design.md, "Error Handling": the tab is gone (chrome.tabs.get rejected). */
export const TAB_GONE_FAILURE: PanelFailure = {
  code: 'TAB_GONE',
  text: TAB_GONE_TEXT,
  retry: INJECTION_RETRY.TAB_GONE,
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
 * 07-R7.1 to R7.3, R7.6: injection into a tab of class `tab` failed with the browser's `message`.
 * classifyInjectionError names the reason and the next step (a `file:` tab needs the file-access
 * setting; measured messages get their fixed text; anything else shows the browser's words), and
 * INJECTION_RETRY decides whether "Try the audit again" is offered.
 */
export function injectionFailure(message: string, tab: TabClass): PanelFailure {
  const { code, text } = classifyInjectionError(message, tab);
  return { code, text, retry: INJECTION_RETRY[code] };
}

/** 07-R2.7: "Audit finished: 12 ghosts. Haunting level 62 of 100: Haunted." */
export function finishedText(ghosts: number, level: number): string {
  const count = `${String(ghosts)} ${ghosts === 1 ? 'ghost' : 'ghosts'}`;
  return `Audit finished: ${count}. ${levelSentence(level)}.`;
}

// --- "Copy fix prompt" (07-R16) ---

/** Each Ledger row's button (07-R16.1). */
export const COPY_ROW_LABEL = 'Copy fix prompt';

/** The button above the list (07-R16.2). */
export const COPY_SEVERE_LABEL = 'Copy prompt for the serious and critical ghosts';

/** Next to the copy buttons: the same caution as the report note (07-R16.5). */
export const PROMPT_NOTE =
  'The prompt can contain text and addresses from the page. Read it before you share it.';

/** Announced in the status region when the clipboard took the text (07-R16.3). */
export const COPIED_TEXT = 'Copied';

/** Shown, in an alert, when the clipboard refused the text; the text is shown under it (07-R16.3). */
export const COPY_FAILED_TEXT =
  'Copy failed. The browser did not let Ghost Hunt write to the clipboard. Select the prompt below and copy it by hand.';

/** The label of the box that shows a prompt the clipboard refused. */
export const COPY_BY_HAND_LABEL = 'Fix prompt to copy by hand';

/** "4 serious and critical ghosts", "1 serious and critical ghost". */
export function severePromptSubject(count: number): string {
  return `${String(count)} serious and critical ${count === 1 ? 'ghost' : 'ghosts'}`;
}

/**
 * Under the button above the list, so the cap is said before the click (07-R16.2): for example
 * "4 serious and critical ghosts. One prompt holds at most 10." or, past the cap, "14 serious
 * and critical ghosts. The prompt holds the first 10; one prompt holds at most 10."
 */
export function severeCaption(total: number, max: number): string {
  const lead = `${severePromptSubject(total)}.`;
  return total > max
    ? `${lead} The prompt holds the first ${String(max)}; one prompt holds at most ${String(max)}.`
    : `${lead} One prompt holds at most ${String(max)}.`;
}

/** The visible line after a copy that worked: what is on the clipboard now. */
export function copiedLine(subject: string): string {
  return `Copied the prompt for ${subject}.`;
}

/** What one row's prompt is about, for copiedLine: "image-alt on #hero". */
export function rowPromptSubject(ruleId: string, selector: string): string {
  return `${ruleId} on ${selector}`;
}
