import { useEffect, useReducer, useRef } from 'react';
import { NONCE_BYTES } from '../../../core/constants';
import { mapResults } from '../../../core/ghosts';
import { buildReport } from '../../../core/report';
import type { Ghost, Report, Shadow } from '../../../core/types';
import { EXT_AUDIT_TIMEOUT_MS, FRAME_TESTED_RULE } from '../../constants';
import { acceptContentMessage, type ContentToPanel } from '../../messages';
import { classifyTab } from '../../tabTarget';
import { chromeBrowser, type PanelBrowser, type PanelPort } from './panelBrowser';
import {
  AUDITING_TEXT,
  FRAMES_NOTICE,
  NOT_HTML_FAILURE,
  PAGE_CHANGED_TEXT,
  RESTRICTED_FAILURE,
  TAB_GONE_FAILURE,
  TIMEOUT_FAILURE,
  axeFailedFailure,
  finishedText,
  injectionFailure,
  type PanelFailure,
} from './panelText';
import { tabPageName } from './panelTab';

// The side panel's audit of its tab (spec 07 design.md, "Side panel", steps 1 to 6). Results
// live in memory here and are gone when the panel closes (07-R6.2).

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
}

export interface PanelAudit {
  status: PanelStatus;
  /** The tab's page as the Report names it, when the browser shows its address. */
  pageName: string | null;
  /** Only from a finished audit: a running, failed or replaced audit shows none (07-R2.8). */
  result: PanelResult | null;
  /** Counts accepted results, so the Ledger mounts once per audit. */
  resultId: number;
  failure: PanelFailure | null;
  notices: string[];
  /** True from a Haunt until its audit ends; the Haunt button is disabled meanwhile (07-R2.7). */
  busy: boolean;
  /** Audits again: on the open port, or after reading, injecting and connecting again (07-R1.4). */
  haunt: () => void;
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
}

type Action =
  | { type: 'started' }
  | { type: 'page'; pageName: string | null }
  | { type: 'auditing' }
  | { type: 'done'; result: PanelResult; framesNotice: boolean }
  | { type: 'failed'; failure: PanelFailure }
  | { type: 'pageChanged' };

function initialState(tabId: number | null): State {
  return {
    status: tabId === null ? 'invalid' : 'idle',
    pageName: null,
    result: null,
    resultId: 0,
    failure: null,
    framesNotice: false,
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'started':
      // A new audit clears the last one: no ghosts are shown from an audit that did not finish.
      return { ...state, status: 'injecting', result: null, failure: null, framesNotice: false };
    case 'page':
      return { ...state, pageName: action.pageName };
    case 'auditing':
      return { ...state, status: 'auditing' };
    case 'done':
      return {
        ...state,
        status: 'done',
        result: action.result,
        resultId: state.resultId + 1,
        failure: null,
        framesNotice: action.framesNotice,
      };
    case 'failed':
      return { ...state, status: 'error', result: null, failure: action.failure };
    case 'pageChanged':
      // The old address no longer names what the tab shows; the next Haunt reads it again.
      return {
        ...state,
        status: 'pageChanged',
        pageName: null,
        result: null,
        failure: null,
        framesNotice: false,
      };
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
  let runId = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  // True from a Haunt until its audit ends.
  let active = false;
  // True when the injection reached the top frame only (design.md, step 2).
  let framesSkipped = false;
  let generation = 0;

  const stopTimer = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const fail = (failure: PanelFailure): void => {
    runId = '';
    stopTimer();
    active = false;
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
    dispatch({ type: 'done', result: { ghosts, shadows, report }, framesNotice });
    announce(finishedText(ghosts.length, report.level));
  };

  // Step 5: every port message goes through acceptContentMessage; anything else is dropped.
  const onMessage = (from: PanelPort, data: unknown): void => {
    const accepted = acceptContentMessage({ port: from, data }, port, runId);
    if (!accepted.ok) return;
    const message = accepted.value;
    if (message.type === 'result') {
      if (active) onResult(message);
    } else if (message.type === 'error') {
      // BUSY: the Content script dropped the request; nothing new (design.md, Error Handling).
      if (!active || message.code === 'BUSY') return;
      fail(message.code === 'NOT_HTML' ? NOT_HTML_FAILURE : axeFailedFailure(message.message));
    }
    // 'overlay' and 'shown' belong to the Overlay and "Show on page" (spec 07 task 3.4).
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
        if (gen === generation) fail(injectionFailure(messageOf(error), tabClass === 'file'));
        return false;
      }
    }
    if (gen !== generation) return false;
    connect();
    return true;
  };

  // Step 4: a new Run id, `haunt`, and the timer. A result after the timer is ignored (07-R2.8).
  const run = (): void => {
    const current = port;
    if (current === null) return;
    const id = createRunId();
    runId = id;
    dispatch({ type: 'auditing' });
    timer = setTimeout(() => {
      if (runId === id) fail(TIMEOUT_FAILURE);
    }, deps.timeoutMs);
    try {
      current.postMessage({ type: 'haunt', runId: id });
    } catch {
      // The port closed in the meantime; its onDisconnect ends the audit.
    }
  };

  return {
    haunt() {
      if (active) return;
      active = true;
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
          if (gen === generation) fail(injectionFailure(messageOf(error), false));
        },
      );
    },
    dispose() {
      generation += 1;
      runId = '';
      stopTimer();
      active = false;
      const open = port;
      port = null;
      // Step 8: the Content script sees the port close.
      open?.disconnect();
    },
  };
}

/**
 * Owns the side panel's audit of tab `tabId` (07-R1.2 to R1.6, R2.4 to R2.9): opening the panel
 * starts one, and `haunt` starts the next. Null `tabId` is the "invalid" state; nothing runs.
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

  return {
    status: state.status,
    pageName: state.pageName,
    result: state.result,
    resultId: state.resultId,
    failure: state.failure,
    notices: state.framesNotice ? [FRAMES_NOTICE] : [],
    busy: state.status === 'injecting' || state.status === 'auditing',
    haunt: () => {
      controller.current?.haunt();
    },
  };
}
