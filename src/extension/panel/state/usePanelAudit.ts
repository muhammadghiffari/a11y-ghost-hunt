import { useEffect, useReducer, useRef } from 'react';
import { NONCE_BYTES } from '../../../core/constants';
import { mapResults } from '../../../core/ghosts';
import { buildReport } from '../../../core/report';
import type { Ghost, Report, Shadow } from '../../../core/types';
import {
  NO_FILTERS,
  announcementText,
  applyFilters,
  type Filters,
} from '../../../ui/state/filters';
import { markerLabel, markerNoticeText } from '../../../ui/state/markers';
import { EXT_AUDIT_TIMEOUT_MS, FRAME_TESTED_RULE } from '../../constants';
import { acceptContentMessage, type ContentToPanel, type PanelToContent } from '../../messages';
import {
  hauntMemory,
  sinceLastHaunt,
  type HauntMemory,
  type SinceLastHaunt,
} from '../../sinceLastHaunt';
import { classifyTab } from '../../tabTarget';
import { chromeBrowser, type PanelBrowser, type PanelPort } from './panelBrowser';
import {
  AUDITING_TEXT,
  BUSY_FAILURE,
  CAPPED_TEXT,
  CLEARED_TEXT,
  ELEMENT_GONE_TEXT,
  FRAMES_NOTICE,
  NOT_HTML_FAILURE,
  NO_MARKER_TEXT,
  PAGE_CHANGED_TEXT,
  RESTRICTED_FAILURE,
  TAB_GONE_FAILURE,
  TIMEOUT_FAILURE,
  axeFailedFailure,
  finishedText,
  injectionFailure,
  shownText,
  type PanelFailure,
} from './panelText';
import { tabPageName } from './panelTab';

// The side panel's audit of its tab (spec 07 design.md, "Side panel", steps 1 to 8). Results
// live in memory here and are gone when the panel closes (07-R6.2). The panel also drives the
// markers on the page (step 7): the Ledger's filters, "Show on page" and "Clear ghosts from the
// page" go to the Content script, which answers with `shown` and the `overlay` counts.

/**
 * `invalid`: no valid `?tab=`. `injecting`: reading the tab, injecting and connecting.
 * `auditing`: `haunt` posted, waiting for the result. `pageChanged`: the port closed (07-R1.5).
 */
export type PanelStatus =
  'invalid' | 'idle' | 'injecting' | 'auditing' | 'done' | 'error' | 'pageChanged';

/** One accepted audit: spec 01's ghosts, Shadows and Report (07-R2.5). */
export interface PanelResult {
  ghosts: Ghost[];
  shadows: Shadow[];
  report: Report;
  /**
   * What changed since the last finished audit of the same page in this panel (07-R17), or null
   * for the first one, or after one of another page.
   */
  since: SinceLastHaunt | null;
}

/** The markers on the page, as the Content script's last `overlay` message counts them (07-R3.11). */
export type PageMarks = Pick<
  Extract<ContentToPanel, { type: 'overlay' }>,
  'drawn' | 'hiddenByCap' | 'unpositioned'
>;

export interface PanelAudit {
  status: PanelStatus;
  /** The tab's page as the Report names it, when the browser shows its address. */
  pageName: string | null;
  /** Only from a finished audit: a running, failed or replaced audit shows none (07-R2.8). */
  result: PanelResult | null;
  /** Counts accepted results, so the Ledger mounts once per audit. */
  resultId: number;
  failure: PanelFailure | null;
  /**
   * After a "Show on page" the page could not mark: "This element is no longer on the page. ..."
   * or "This ghost has no marker on the page now. ..." (07-R3.6, R7.6).
   */
  pageAlert: string | null;
  /** The frames notice (07-R2.9) and spec 04's "Showing 60 of N" cap notice (07-R3.8). */
  notices: string[];
  /** True from a Haunt until its audit ends; the Haunt button is disabled meanwhile (07-R2.7). */
  busy: boolean;
  /** The Ledger's filters for this result; each new result starts with none. */
  filters: Filters;
  /** The ghost last shown on the page; its Ledger row carries aria-current (07-R4.5). */
  selectedId: string | null;
  /** The page's markers for this result, once the Content script has counted them. */
  marks: PageMarks | null;
  /** Audits again: on the open port, or after reading, injecting and connecting again (07-R1.4). */
  haunt: () => void;
  /** Filters the Ledger and the markers on the page alike (07-R4.4). */
  setFilters: (filters: Filters) => void;
  /** Scrolls the page to the ghost and labels its marker; focus stays in the panel (07-R3.6). */
  showOnPage: (ghostId: string, reducedMotion: boolean) => void;
  /** Removes the markers from the page at once (07-R3.9). */
  clearPage: () => void;
}

export interface UsePanelAuditOptions {
  /** Sends a polite message to the panel's status region. */
  announce: (text: string) => void;
  /** The browser calls; tests pass a fake. */
  browser?: PanelBrowser | undefined;
  timeoutMs?: number | undefined;
}

interface State {
  status: PanelStatus;
  pageName: string | null;
  result: PanelResult | null;
  resultId: number;
  failure: PanelFailure | null;
  framesNotice: boolean;
  filters: Filters;
  selectedId: string | null;
  marks: PageMarks | null;
  /** What the page answered to the last "Show on page", when it could not mark the ghost. */
  pageAlert: string | null;
}

type Action =
  | { type: 'started' }
  | { type: 'page'; pageName: string | null }
  | { type: 'auditing' }
  | { type: 'done'; result: PanelResult; framesNotice: boolean }
  | { type: 'failed'; failure: PanelFailure }
  | { type: 'pageChanged' }
  | { type: 'filters'; filters: Filters }
  | { type: 'marks'; marks: PageMarks }
  | { type: 'showRequested' }
  | { type: 'shown'; ghostId: string }
  | { type: 'elementGone' }
  | { type: 'unmarked' }
  | { type: 'cleared' };

/** What belongs to the markers of one result; every new audit, failure or page starts here. */
const NO_PAGE_STATE = {
  filters: NO_FILTERS,
  selectedId: null,
  marks: null,
  pageAlert: null,
} as const satisfies Pick<State, 'filters' | 'selectedId' | 'marks' | 'pageAlert'>;

function initialState(tabId: number | null): State {
  return {
    status: tabId === null ? 'invalid' : 'idle',
    pageName: null,
    result: null,
    resultId: 0,
    failure: null,
    framesNotice: false,
    ...NO_PAGE_STATE,
  };
}

/** The actions about a shown result change nothing once that result is gone. */
const withResult = (state: State, next: () => State): State =>
  state.status === 'done' ? next() : state;

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'started':
      // A new audit clears the last one: no ghosts are shown from an audit that did not finish.
      return {
        ...state,
        status: 'injecting',
        result: null,
        failure: null,
        framesNotice: false,
        ...NO_PAGE_STATE,
      };
    case 'page':
      return { ...state, pageName: action.pageName };
    case 'auditing':
      return { ...state, status: 'auditing' };
    case 'done':
      // The filters belong to one audit: each new result starts with none, and the Content
      // script draws the new markers with none.
      return {
        ...state,
        status: 'done',
        result: action.result,
        resultId: state.resultId + 1,
        failure: null,
        framesNotice: action.framesNotice,
        ...NO_PAGE_STATE,
      };
    case 'failed':
      return { ...state, status: 'error', result: null, failure: action.failure, ...NO_PAGE_STATE };
    case 'pageChanged':
      // The old address no longer names what the tab shows; the next Haunt reads it again.
      return {
        ...state,
        status: 'pageChanged',
        pageName: null,
        result: null,
        failure: null,
        framesNotice: false,
        ...NO_PAGE_STATE,
      };
    case 'filters':
      return withResult(state, () => ({ ...state, filters: action.filters, pageAlert: null }));
    case 'marks':
      return withResult(state, () => ({ ...state, marks: action.marks }));
    case 'showRequested':
      // The alert empties first, so the same refusal twice is a new alert both times.
      return { ...state, pageAlert: null };
    case 'shown':
      return withResult(state, () => ({ ...state, selectedId: action.ghostId }));
    case 'elementGone':
      // The row stays as it is (design.md, "Error Handling").
      return withResult(state, () => ({ ...state, pageAlert: ELEMENT_GONE_TEXT }));
    case 'unmarked':
      // The page drew no chip for it, and the last one is gone: no row is the one on the page.
      return withResult(state, () => ({ ...state, selectedId: null, pageAlert: NO_MARKER_TEXT }));
    case 'cleared':
      // No marker, so no chip: nothing on the page is selected any more.
      return { ...state, selectedId: null, pageAlert: null };
  }
}

/** A Run id: NONCE_BYTES random bytes as lowercase hex (07 design.md, step 4). */
function createRunId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface Controller {
  haunt(): void;
  setFilters(filters: Filters): void;
  showOnPage(ghostId: string, reducedMotion: boolean): void;
  clearPage(): void;
  dispose(): void;
}

interface ControllerDeps {
  tabId: number;
  browser: PanelBrowser;
  timeoutMs: number;
  dispatch: (action: Action) => void;
  announce: (text: string) => void;
}

/**
 * The flow outside React: the port, the current Run id, the timer. The hook keeps one per panel.
 * `generation` changes on dispose, so a step that resolves after the panel unmounted does nothing.
 */
function createController(deps: ControllerDeps): Controller {
  const { tabId, browser, dispatch, announce } = deps;
  let port: PanelPort | null = null;
  // The current Run id; '' when no audit may answer (none started, or it failed or timed out).
  // It stays the finished audit's id while its result is shown, so `overlay` and `shown` count.
  let runId = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  // True from a Haunt until its audit ends.
  let active = false;
  // True when the injection reached the top frame only (design.md, step 2).
  let framesSkipped = false;
  // The ghosts of the result on screen, or null while there is none.
  let onScreen: readonly Ghost[] | null = null;
  // The last finished audit's target and ghosts, for "Since the last Haunt" (07-R17.1). In this
  // closure only: no storage of any kind, and gone when the panel closes. A failed audit or a
  // page change leaves it as it was.
  let memory: HauntMemory | null = null;
  let generation = 0;

  const stopTimer = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  /** Posts on the open port; false when there is none or it has closed. */
  const send = (message: PanelToContent): boolean => {
    if (port === null) return false;
    try {
      port.postMessage(message);
      return true;
    } catch {
      // The port closed in the meantime; its onDisconnect tells the panel.
      return false;
    }
  };

  const fail = (failure: PanelFailure): void => {
    runId = '';
    stopTimer();
    active = false;
    onScreen = null;
    // The panel lists no ghost now, so the page shows no marker either: the markers of an earlier
    // audit go, and an audit still running in the page draws nothing when it ends (07-R2.8, R7.5).
    send({ type: 'clear' });
    dispatch({ type: 'failed', failure });
  };

  const onResult = (message: Extract<ContentToPanel, { type: 'result' }>): void => {
    const { ghosts, shadows } = mapResults(message.payload);
    const report = buildReport({
      name: message.target.name,
      width: message.target.width,
      axeVersion: message.payload.axeVersion,
      ghosts,
      shadows,
    });
    // The spike found that allFrames does not reject for a frame it cannot reach, so the
    // frame-tested Shadows are how the panel learns of those frames (EXTENSION_LOG, proposal 3).
    const framesNotice = framesSkipped || shadows.some((s) => s.ruleId === FRAME_TESTED_RULE);
    stopTimer();
    active = false;
    onScreen = ghosts;
    const current = hauntMemory(report.target.name, ghosts);
    const since = sinceLastHaunt(memory, current);
    memory = current;
    dispatch({ type: 'done', result: { ghosts, shadows, report, since }, framesNotice });
    announce(finishedText(ghosts.length, report.level));
  };

  /**
   * "Show on page" answered (07-R3.6, R3.8, R4.5). With its marker: select the row and announce
   * "Shown on the page: <label>". Past the cap: the page scrolled to it but drew no marker, so the
   * row is selected and the panel says why there is no marker, never "Shown on the page". The
   * element gone, or no marker for another reason: the alert says so.
   */
  const onShown = (message: Extract<ContentToPanel, { type: 'shown' }>): void => {
    const ghost = onScreen?.find((g) => g.id === message.ghostId);
    if (ghost === undefined) return;
    if (!message.ok) {
      dispatch({ type: 'elementGone' });
      return;
    }
    if (message.marker === 'none') {
      dispatch({ type: 'unmarked' });
      return;
    }
    dispatch({ type: 'shown', ghostId: ghost.id });
    announce(message.marker === 'drawn' ? shownText(markerLabel(ghost)) : CAPPED_TEXT);
  };

  // Step 5: every port message goes through acceptContentMessage; anything else is dropped.
  const onMessage = (from: PanelPort, data: unknown): void => {
    const accepted = acceptContentMessage({ port: from, data }, port, runId);
    if (!accepted.ok) return;
    const message = accepted.value;
    if (message.type === 'result') {
      if (active) onResult(message);
    } else if (message.type === 'error') {
      if (!active) return;
      // BUSY: the page is still running an earlier audit (one this panel gave up on after its
      // timeout) and dropped this request, so no result is coming: say so now, with a retry,
      // instead of waiting for a second timeout (design.md, "Error Handling").
      fail(
        message.code === 'BUSY'
          ? BUSY_FAILURE
          : message.code === 'NOT_HTML'
            ? NOT_HTML_FAILURE
            : axeFailedFailure(message.message),
      );
    } else if (!active && onScreen !== null) {
      // Step 7: the page's answers, only while the result they belong to is on screen.
      if (message.type === 'overlay') {
        const { drawn, hiddenByCap, unpositioned } = message;
        dispatch({ type: 'marks', marks: { drawn, hiddenByCap, unpositioned } });
      } else {
        onShown(message);
      }
    }
  };

  // Step 3. A disconnect means the page was replaced or the tab closed (07-R1.5).
  const connect = (): void => {
    const opened = browser.connect(tabId);
    port = opened;
    opened.onMessage.addListener((data) => {
      onMessage(opened, data);
    });
    opened.onDisconnect.addListener(() => {
      if (port !== opened) return;
      port = null;
      runId = '';
      stopTimer();
      active = false;
      onScreen = null;
      dispatch({ type: 'pageChanged' });
      announce(PAGE_CHANGED_TEXT);
    });
  };

  // Steps 1 to 3: read and classify the tab, inject, connect. False when the flow stopped.
  const prepare = async (gen: number): Promise<boolean> => {
    let url: string | undefined;
    try {
      url = await browser.tabUrl(tabId);
    } catch {
      if (gen === generation) fail(TAB_GONE_FAILURE);
      return false;
    }
    if (gen !== generation) return false;
    const tabClass = classifyTab(url);
    dispatch({ type: 'page', pageName: tabPageName(url) });
    // 07-R7.1, Property 9: a Restricted page is never injected.
    if (tabClass === 'restricted') {
      fail(RESTRICTED_FAILURE);
      return false;
    }
    try {
      await browser.inject(tabId, 'all');
      framesSkipped = false;
    } catch {
      try {
        await browser.inject(tabId, 'top');
        framesSkipped = true;
      } catch (error) {
        // classifyInjectionError names the reason and the next step (07-R7.2, R7.3, R7.6).
        if (gen === generation) fail(injectionFailure(messageOf(error), tabClass));
        return false;
      }
    }
    if (gen !== generation) return false;
    connect();
    return true;
  };

  // Step 4: a new Run id, `haunt`, and the timer. A result after the timer is ignored (07-R2.8).
  const run = (): void => {
    if (port === null) return;
    const id = createRunId();
    runId = id;
    dispatch({ type: 'auditing' });
    timer = setTimeout(() => {
      if (runId === id) fail(TIMEOUT_FAILURE);
    }, deps.timeoutMs);
    // If the port closed in the meantime, its onDisconnect ends the audit.
    send({ type: 'haunt', runId: id });
  };

  return {
    haunt() {
      if (active) return;
      active = true;
      onScreen = null;
      const gen = generation;
      dispatch({ type: 'started' });
      announce(AUDITING_TEXT);
      // Step 6: the same page on the open port; after a disconnect, steps 1 to 4 again.
      if (port !== null) {
        run();
        return;
      }
      prepare(gen).then(
        (ready) => {
          if (ready && gen === generation) run();
        },
        (error: unknown) => {
          // Not a browser refusal (prepare catches those): the fallback shows the message.
          if (gen === generation) fail(injectionFailure(messageOf(error), 'unknown'));
        },
      );
    },
    setFilters(filters) {
      if (active || onScreen === null) return;
      const next: Filters = { impact: filters.impact, species: filters.species };
      dispatch({ type: 'filters', filters: next });
      // Step 7: the markers on the page follow the Ledger's filters (07-R4.4).
      send({ type: 'filters', filters: next });
      announce(announcementText(applyFilters(onScreen, next).length, onScreen.length));
    },
    showOnPage(ghostId, reducedMotion) {
      if (active || onScreen === null) return;
      dispatch({ type: 'showRequested' });
      // The Content script scrolls the page and never touches focus (07-R3.6, U32).
      send({ type: 'show', ghostId, reducedMotion });
    },
    clearPage() {
      if (active || onScreen === null) return;
      if (!send({ type: 'clear' })) return;
      dispatch({ type: 'cleared' });
      announce(CLEARED_TEXT);
    },
    dispose() {
      generation += 1;
      runId = '';
      stopTimer();
      active = false;
      onScreen = null;
      const open = port;
      port = null;
      // Step 8: the Content script sees the port close and removes the markers.
      open?.disconnect();
    },
  };
}

/**
 * Owns the side panel's audit of tab `tabId` (07-R1.2 to R1.6, R2.4 to R2.9) and the markers it
 * draws on the page (07-R3.6 to R3.11, R4.4, R4.5): opening the panel starts one audit, and
 * `haunt` starts the next. Null `tabId` is the "invalid" state; nothing runs.
 */
export function usePanelAudit(tabId: number | null, options: UsePanelAuditOptions): PanelAudit {
  const [state, dispatch] = useReducer(reducer, tabId, initialState);
  const controller = useRef<Controller | null>(null);
  if (controller.current === null && tabId !== null) {
    controller.current = createController({
      tabId,
      browser: options.browser ?? chromeBrowser,
      timeoutMs: options.timeoutMs ?? EXT_AUDIT_TIMEOUT_MS,
      dispatch,
      announce: options.announce,
    });
  }

  useEffect(() => {
    const current = controller.current;
    if (current === null) return;
    // 07-R1.2: the panel opens for a click, and the click asks for an audit.
    current.haunt();
    return () => {
      current.dispose();
    };
  }, []);

  const { marks } = state;
  const notices: string[] = [];
  if (state.framesNotice) notices.push(FRAMES_NOTICE);
  if (marks !== null && marks.hiddenByCap > 0) {
    // Spec 04's notice; N is every ghost the filters let through, as in the web app.
    notices.push(
      markerNoticeText(marks.drawn, marks.drawn + marks.hiddenByCap + marks.unpositioned),
    );
  }

  return {
    status: state.status,
    pageName: state.pageName,
    result: state.result,
    resultId: state.resultId,
    failure: state.failure,
    pageAlert: state.pageAlert,
    notices,
    busy: state.status === 'injecting' || state.status === 'auditing',
    filters: state.filters,
    selectedId: state.selectedId,
    marks,
    haunt: () => {
      controller.current?.haunt();
    },
    setFilters: (filters) => {
      controller.current?.setFilters(filters);
    },
    showOnPage: (ghostId, reducedMotion) => {
      controller.current?.showOnPage(ghostId, reducedMotion);
    },
    clearPage: () => {
      controller.current?.clearPage();
    },
  };
}
