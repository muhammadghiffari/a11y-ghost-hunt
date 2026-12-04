// The Content script's entry (spec 07 design.md, "main.ts"). The side panel injects it as
// content.js right after axe.min.js, with chrome.scripting.executeScript({ files }), into every
// frame it can reach. It runs in the extension's isolated world of the page: it listens for the
// panel's port, audits the page with axe-core once at a time, and answers with the payload the
// Report needs (Property 2). The element map stays here, for the Overlay and "Show on page"
// (spec 07 task 3.4); nothing in this file makes a network request or reads page storage.
// First, so zod never tries eval in the page's isolated world, where it is blocked as well
// (measured: "EvalError ... 'unsafe-eval' is not an allowed source"); see zodConfig.ts.
import '../panel/zodConfig';
import type { Rect } from '../../core/types';
import {
  CONTENT_MESSAGE_SOURCE,
  EXT_MESSAGE_MAX,
  OVERLAY_TAG,
  PANEL_PORT_NAME,
} from '../constants';
import { PanelToContentSchema, type ContentErrorCode, type ContentToPanel } from '../messages';
import { reportTarget } from '../tabTarget';
import {
  AXE_CONTEXT,
  AXE_RUN_OPTIONS,
  createBusyFlag,
  toRunnerPayload,
  type AuditOutput,
  type AxeLikeRule,
} from './audit';

/** What this script uses of the axe-core that axe.min.js defines in the same isolated world. */
interface InjectedAxe {
  readonly version: string;
  run(
    context: typeof AXE_CONTEXT,
    options: typeof AXE_RUN_OPTIONS,
  ): Promise<{ violations: readonly AxeLikeRule[]; incomplete: readonly AxeLikeRule[] }>;
}

/** Set on the isolated world's global, so a second injection adds no second listener. */
const GUARD = '__ghostHuntContent';
const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
/** The content types of HTML documents (docs/EXTENSION_LOG.md, proposal 1). */
const HTML_TYPES: readonly string[] = ['text/html', 'application/xhtml+xml'];

// The error texts are fixed, so these messages carry a status code and nothing from the page
// (07-R2.3). The panel shows its own text for each code.
const NOT_HTML_MESSAGE = 'The document in this tab is not an HTML page.';
const BUSY_MESSAGE = 'An audit of this page is already running.';
const NO_AXE_MESSAGE = 'axe-core is not loaded in this page.';
const NO_ADDRESS_MESSAGE = 'The address of this page could not be read.';

/** What the script keeps between messages: the panel's port, and the last audit's elements. */
const session: { port: chrome.runtime.Port | null; elements: AuditOutput['elements'] } = {
  port: null,
  elements: new Map(),
};
const busy = createBusyFlag();

/**
 * An HTML document: an HTML content type and an HTML `<html>` root (07-R7.4). The browser lets
 * the extension script a PDF tab, whose root is an HTML `<html>` with an empty body (spike S5),
 * so the content type decides; SVG and XML documents fail both checks.
 */
function isHtmlDocument(doc: Document): boolean {
  const root = doc.documentElement;
  return (
    HTML_TYPES.includes(doc.contentType) &&
    root.namespaceURI === HTML_NAMESPACE &&
    root.localName === 'html'
  );
}

/** axe-core as axe.min.js left it on the global, or null if it is not there. */
function injectedAxe(): InjectedAxe | null {
  const candidate = (globalThis as { axe?: unknown }).axe;
  if (typeof candidate !== 'object' || candidate === null) return null;
  const { run, version } = candidate as { run?: unknown; version?: unknown };
  return typeof run === 'function' && typeof version === 'string'
    ? (candidate as InjectedAxe)
    : null;
}

/** The element's box in page px: its viewport rectangle plus the scroll offset. */
function measure(element: Element): Rect {
  const r = element.getBoundingClientRect();
  return {
    x: r.left + window.scrollX,
    y: r.top + window.scrollY,
    width: r.width,
    height: r.height,
  };
}

/** The page's height as runner.js measures it: the larger of the root's and the body's. */
function documentHeight(): number {
  return Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0);
}

function errorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.slice(0, EXT_MESSAGE_MAX);
}

/** Posts on the port; a port the panel has closed throws, and then there is no one to tell. */
function post(port: chrome.runtime.Port, message: ContentToPanel): void {
  try {
    port.postMessage(message);
  } catch {
    // Disconnected: the panel closed or the page is being replaced.
  }
}

function postError(
  port: chrome.runtime.Port,
  runId: string,
  code: ContentErrorCode,
  message: string,
): void {
  post(port, { source: CONTENT_MESSAGE_SOURCE, runId, type: 'error', code, message });
}

/** One audit: axe-core with the options of design.md, then the payload and the Report target. */
async function audit(): Promise<{ target: { name: string; width: number }; output: AuditOutput }> {
  const axe = injectedAxe();
  if (axe === null) throw new Error(NO_AXE_MESSAGE);
  const results = await axe.run(AXE_CONTEXT, AXE_RUN_OPTIONS);
  const target = reportTarget(window.location.href, window.innerWidth);
  if (!target.ok) throw new Error(NO_ADDRESS_MESSAGE);
  const output = toRunnerPayload(
    {
      axeVersion: axe.version,
      documentHeight: documentHeight(),
      violations: results.violations,
      incomplete: results.incomplete,
    },
    measure,
  );
  return { target: target.value, output };
}

/**
 * Answers one `haunt` on the port it came on: NOT_HTML for a document that is not HTML, BUSY
 * while another audit runs (07-R2.6), AXE_FAILED when axe-core fails (07-R7.5), else the result.
 */
async function haunt(port: chrome.runtime.Port, runId: string): Promise<void> {
  if (!isHtmlDocument(document)) {
    postError(port, runId, 'NOT_HTML', NOT_HTML_MESSAGE);
    return;
  }
  let outcome: Awaited<ReturnType<typeof audit>>;
  try {
    const ran = await busy.run(audit);
    if (!ran.ok) {
      postError(port, runId, 'BUSY', BUSY_MESSAGE);
      return;
    }
    outcome = ran.value;
  } catch (error) {
    if (session.port === port) session.elements = new Map();
    postError(port, runId, 'AXE_FAILED', errorText(error));
    return;
  }
  if (session.port === port) session.elements = outcome.output.elements;
  post(port, {
    source: CONTENT_MESSAGE_SOURCE,
    runId,
    type: 'result',
    target: outcome.target,
    payload: outcome.output.payload,
  });
}

/**
 * The panel's port: the name PANEL_PORT_NAME, opened by this extension. A newer port replaces an
 * older one, whose messages are then ignored. Messages that fail PanelToContentSchema are ignored.
 */
function onConnect(port: chrome.runtime.Port): void {
  if (port.name !== PANEL_PORT_NAME || port.sender?.id !== chrome.runtime.id) return;
  session.port = port;
  session.elements = new Map();
  port.onMessage.addListener((data: unknown) => {
    if (session.port !== port) return;
    const parsed = PanelToContentSchema.safeParse(data);
    if (!parsed.success) return;
    if (parsed.data.type === 'haunt') void haunt(port, parsed.data.runId);
    // 'filters', 'show' and 'clear' drive the Overlay (spec 07 task 3.4).
  });
  port.onDisconnect.addListener(() => {
    if (session.port !== port) return;
    session.port = null;
    session.elements = new Map();
  });
}

function start(): void {
  // Sub-frames only need axe-core, which answers the top frame's frame ping itself (spike S4).
  if (window !== window.top) return;
  const scope = globalThis as Record<string, unknown>;
  if (scope[GUARD] === true) return;
  scope[GUARD] = true;
  // An Overlay host left by an earlier instance of the extension (07 design.md, "main.ts").
  for (const leftover of document.querySelectorAll(OVERLAY_TAG)) leftover.remove();
  chrome.runtime.onConnect.addListener(onConnect);
}

start();
