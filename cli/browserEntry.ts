// Bundled with esbuild (cli/audit.ts) and injected into a blank Playwright page. It runs the
// same sanitizeHtml and buildSrcdoc as the app, with this browser's own DOMParser, and hosts the
// sandboxed audit frame the way the app does (spec 05, R1.3). It has no audit logic of its own.
import {
  FRAME_INITIAL_HEIGHT,
  RUNNER_MESSAGE_SOURCE,
  SANDBOX_ATTRIBUTE,
} from '../src/core/constants';
import { sanitizeHtml, type SanitizeReport } from '../src/core/sanitize';
import { buildSrcdoc } from '../src/core/srcdoc';

export interface BrowserAuditRequest {
  html: string;
  nonce: string;
  axeSource: string;
  runnerSource: string;
  width: number;
  timeoutMs: number;
}

export type BrowserAuditOutcome =
  | {
      ok: true;
      sanitizedHtml: string;
      sanitizeReport: SanitizeReport;
      /** The runner's message, not yet trusted: the caller checks schema and nonce. */
      data: unknown;
    }
  | { ok: false; code: 'NO_FIXED_POINT' | 'TIMEOUT'; message: string };

export interface GhostHuntBrowserApi {
  auditInPage: (request: BrowserAuditRequest) => Promise<BrowserAuditOutcome>;
}

declare global {
  var __ghostHunt: GhostHuntBrowserApi | undefined;
}

/** True for a message that claims to come from the runner with this run's nonce. */
function looksLikeRunnerMessage(data: unknown, nonce: string): boolean {
  if (typeof data !== 'object' || data === null) return false;
  const record = data as Record<string, unknown>;
  return record['source'] === RUNNER_MESSAGE_SOURCE && record['nonce'] === nonce;
}

function auditInPage(request: BrowserAuditRequest): Promise<BrowserAuditOutcome> {
  const parser = new DOMParser();
  const sanitized = sanitizeHtml(request.html, parser);
  if (!sanitized.ok) {
    return Promise.resolve({
      ok: false,
      code: sanitized.error.code,
      message: sanitized.error.message,
    });
  }
  const srcdoc = buildSrcdoc(
    sanitized.value.html,
    { nonce: request.nonce, axeSource: request.axeSource, runnerSource: request.runnerSource },
    parser,
  );

  return new Promise<BrowserAuditOutcome>((resolve) => {
    document.body.style.margin = '0';
    const frame = document.createElement('iframe');
    frame.title = 'Audited page';
    // The same sandbox as the app. Never add allow-same-origin.
    frame.setAttribute('sandbox', SANDBOX_ATTRIBUTE);
    frame.style.cssText = `display:block;border:0;background:white;width:${String(request.width)}px;height:${String(FRAME_INITIAL_HEIGHT)}px`;

    const done = (outcome: BrowserAuditOutcome): void => {
      window.clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      frame.remove();
      resolve(outcome);
    };
    const onMessage = (event: MessageEvent<unknown>): void => {
      // The source check of the trust boundary: only the audit frame's own window counts.
      if (frame.contentWindow === null || event.source !== frame.contentWindow) return;
      if (!looksLikeRunnerMessage(event.data, request.nonce)) return;
      done({
        ok: true,
        sanitizedHtml: sanitized.value.html,
        sanitizeReport: sanitized.value.report,
        data: event.data,
      });
    };
    const timer = window.setTimeout(() => {
      done({
        ok: false,
        code: 'TIMEOUT',
        message: `The audit timed out after ${String(request.timeoutMs / 1000)} s.`,
      });
    }, request.timeoutMs);

    // Listen before the frame exists, so no message can arrive unobserved.
    window.addEventListener('message', onMessage);
    frame.srcdoc = srcdoc;
    document.body.appendChild(frame);
  });
}

globalThis.__ghostHunt = { auditInPage };
