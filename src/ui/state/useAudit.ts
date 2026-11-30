import { useCallback, useEffect, useReducer, useRef, type RefObject } from 'react';
import { acceptMessage } from '../../core/acceptMessage';
import {
  AUDIT_TIMEOUT_MS,
  FRAME_INITIAL_HEIGHT,
  MAX_FRAME_HEIGHT,
  NONCE_BYTES,
} from '../../core/constants';
import { sanitizeHtml, type SanitizeReport } from '../../core/sanitize';
import { buildSrcdoc } from '../../core/srcdoc';
import type { Result, RunnerPayload } from '../../core/types';
import { AXE_SOURCE, RUNNER_SOURCE } from './auditSources';

export type AuditStatus = 'idle' | 'auditing' | 'done' | 'error';
export interface AuditError {
  code: 'TIMEOUT' | 'RUNNER_ERROR' | 'NO_FIXED_POINT';
  message: string;
}
export interface PreparedAudit {
  srcDoc: string;
  sanitizeReport: SanitizeReport | null;
}
export interface UseAuditOptions {
  timeoutMs?: number | undefined;
  /**
   * Turns the source text into the srcdoc. The default sanitizes and builds the audit page. An
   * error result means no srcdoc exists: the run ends at once, with no frame and no timer.
   */
  prepare?: ((source: string, nonce: string) => Result<PreparedAudit, AuditError>) | undefined;
}

interface State {
  status: AuditStatus;
  runId: number;
  srcDoc: string | null;
  payload: RunnerPayload | null;
  error: AuditError | null;
  sanitizeReport: SanitizeReport | null;
}

type Action =
  | { type: 'started'; runId: number; prepared: PreparedAudit }
  | { type: 'rejected'; runId: number; error: AuditError }
  | { type: 'done'; runId: number; payload: RunnerPayload }
  | { type: 'failed'; runId: number; error: AuditError };

const initialState: State = {
  status: 'idle',
  runId: 0,
  srcDoc: null,
  payload: null,
  error: null,
  sanitizeReport: null,
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'started':
      // A new run clears the old result: ghosts are never shown from a run that did not finish.
      return {
        status: 'auditing',
        runId: action.runId,
        srcDoc: action.prepared.srcDoc,
        payload: null,
        error: null,
        sanitizeReport: action.prepared.sanitizeReport,
      };
    case 'rejected':
      // Nothing was built, so there is no srcdoc and no frame (the previous run's page is dropped too).
      return {
        status: 'error',
        runId: action.runId,
        srcDoc: null,
        payload: null,
        error: action.error,
        sanitizeReport: null,
      };
    case 'done':
      if (action.runId !== state.runId) return state;
      return { ...state, status: 'done', payload: action.payload, error: null };
    case 'failed':
      if (action.runId !== state.runId) return state;
      return { ...state, status: 'error', payload: null, error: action.error };
  }
}

/** A fresh random nonce per run: NONCE_BYTES random bytes as lowercase hex (R2.4). */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Sanitize, then build the audit page. A page with no fixed point gets no srcdoc at all (R1.6). */
export function defaultPrepare(source: string, nonce: string): Result<PreparedAudit, AuditError> {
  const parser = new DOMParser();
  const sanitized = sanitizeHtml(source, parser);
  if (!sanitized.ok) {
    return { ok: false, error: { code: 'NO_FIXED_POINT', message: sanitized.error.message } };
  }
  const srcDoc = buildSrcdoc(
    sanitized.value.html,
    { nonce, axeSource: AXE_SOURCE, runnerSource: RUNNER_SOURCE },
    parser,
  );
  return { ok: true, value: { srcDoc, sanitizeReport: sanitized.value.report } };
}

function countNodes(rules: RunnerPayload['violations']): number {
  return rules.reduce((sum, rule) => sum + rule.nodes.length, 0);
}

export interface UseAudit {
  status: AuditStatus;
  payload: RunnerPayload | null;
  error: AuditError | null;
  sanitizeReport: SanitizeReport | null;
  srcDoc: string | null;
  runId: number;
  frameHeight: number;
  /** Text for the polite live region ("Auditing...", the result). Empty when idle or failed. */
  statusMessage: string;
  /** Text for the alert region; null when there is no error. */
  errorMessage: string | null;
  frameRef: RefObject<HTMLIFrameElement>;
  /** Audit this (already validated) source text. */
  run: (source: string) => void;
  /** Audit the last source again with a new nonce (Retry, and a width change). */
  rerun: () => void;
}

/**
 * Owns one audit at a time: nonce, timeout, the message listener and the status (R2.4 to R2.7).
 * A message is accepted only by `acceptMessage`; a run that times out or fails shows no ghosts,
 * and a message that arrives after that is dropped because its listener is gone.
 */
export function useAudit(width: number, options: UseAuditOptions = {}): UseAudit {
  const timeoutMs = options.timeoutMs ?? AUDIT_TIMEOUT_MS;
  const [state, dispatch] = useReducer(reducer, initialState);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const sourceRef = useRef<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const runIdRef = useRef(0);
  const prepareRef = useRef(options.prepare ?? defaultPrepare);
  prepareRef.current = options.prepare ?? defaultPrepare;

  const begin = useCallback((): void => {
    const source = sourceRef.current;
    if (source === null) return;
    stopRef.current?.();
    runIdRef.current += 1;
    const runId = runIdRef.current;
    const nonce = createNonce();
    const prepared = prepareRef.current(source, nonce);
    if (!prepared.ok) {
      dispatch({ type: 'rejected', runId, error: prepared.error });
      return;
    }

    const onMessage = (e: MessageEvent<unknown>): void => {
      const outcome = acceptMessage(
        { source: e.source, data: e.data },
        frameRef.current?.contentWindow ?? null,
        nonce,
      );
      if (outcome.ok) {
        stop();
        dispatch({ type: 'done', runId, payload: outcome.value });
      } else if (outcome.error === 'RUNNER_ERROR') {
        stop();
        dispatch({
          type: 'failed',
          runId,
          error: { code: 'RUNNER_ERROR', message: 'The audit failed inside the page.' },
        });
      }
    };
    const timer = window.setTimeout(() => {
      stop();
      dispatch({
        type: 'failed',
        runId,
        error: {
          code: 'TIMEOUT',
          message: `The audit timed out after ${String(timeoutMs / 1000)} s.`,
        },
      });
    }, timeoutMs);
    const stop = (): void => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(timer);
      stopRef.current = null;
    };
    // Listen before the frame exists, so no message can arrive unobserved.
    window.addEventListener('message', onMessage);
    stopRef.current = stop;
    dispatch({ type: 'started', runId, prepared: prepared.value });
  }, [timeoutMs]);

  const run = useCallback(
    (source: string): void => {
      sourceRef.current = source;
      begin();
    },
    [begin],
  );

  // R2.6: a new width re-audits (the page lays out differently, so rects and ghosts change).
  const lastWidth = useRef(width);
  useEffect(() => {
    if (lastWidth.current === width) return;
    lastWidth.current = width;
    begin();
  }, [width, begin]);

  useEffect(
    () => () => {
      stopRef.current?.();
    },
    [],
  );

  const frameHeight =
    state.payload === null
      ? FRAME_INITIAL_HEIGHT
      : Math.min(Math.max(Math.ceil(state.payload.documentHeight), 1), MAX_FRAME_HEIGHT);

  let statusMessage = '';
  if (state.status === 'auditing') statusMessage = 'Auditing...';
  if (state.status === 'done' && state.payload !== null) {
    const found = countNodes(state.payload.violations);
    const review = countNodes(state.payload.incomplete);
    statusMessage = `Audit finished: ${String(found)} nodes with violations, ${String(review)} nodes to review.`;
  }

  return {
    status: state.status,
    payload: state.payload,
    error: state.error,
    sanitizeReport: state.sanitizeReport,
    srcDoc: state.srcDoc,
    runId: state.runId,
    frameHeight,
    statusMessage,
    errorMessage: state.error?.message ?? null,
    frameRef,
    run,
    rerun: begin,
  };
}
