// The Content script's entry (spec 07 design.md, "main.ts"). The side panel injects it as
// content.js right after axe.min.js, with chrome.scripting.executeScript({ files }), into every
// frame it can reach. It runs in the extension's isolated world of the page: it listens for the
// panel's port, audits the page with axe-core once at a time, answers with the payload the Report
// needs (Property 2), and draws the ghosts in the Overlay. The panel drives the Overlay with
// `filters`, `show` and `clear`; the Content script answers with `shown` and the `overlay` counts.
// Nothing in this file makes a network request or reads page storage.
// First, so zod never tries eval in the page's isolated world, where it is blocked as well
// (measured: "EvalError ... 'unsafe-eval' is not an allowed source"); see zodConfig.ts.
import '../panel/zodConfig';
import { mapResults } from '../../core/ghosts';
import type { Ghost } from '../../core/types';
import { NO_FILTERS } from '../../ui/state/filters';
import {
  CONTENT_MESSAGE_SOURCE,
  EXT_MESSAGE_MAX,
  OVERLAY_TAG,
  PANEL_PORT_NAME,
} from '../constants';
import {
  PanelToContentSchema,
  type ContentErrorCode,
  type ContentToPanel,
  type PanelToContent,
} from '../messages';
import { reportTarget } from '../tabTarget';
import {
  AXE_CONTEXT,
  AXE_RUN_OPTIONS,
  createBusyFlag,
  toRunnerPayload,
  type AuditOutput,
  type AxeLikeRule,
} from './audit';
import {
  createOverlay,
  measureElement,
  removeOnDisconnect,
  type DisconnectSource,
  type Overlay,
  type OverlayCounts,
} from './overlay';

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

const NO_COUNTS: OverlayCounts = { drawn: 0, hiddenByCap: 0, unpositioned: 0 };

/** What the script keeps between messages, for the panel's current port. */
interface Session {
  /** The panel's port. A newer port replaces an older one, whose messages are then ignored. */
  port: chrome.runtime.Port | null;
  /** The Run id of the last `haunt` on the port; every answer on it carries this id. */
  runId: string;
  /**
   * The Run id of the audit whose markers may still be drawn when it ends: the last `haunt`'s,
   * until a newer `haunt` or a `clear` comes. The panel ignores the result of any other audit.
   */
  pending: string | null;
  /** The last drawn audit's ghosts and elements, so "Show on page" can draw them after a Clear. */
  ghosts: readonly Ghost[];
  elements: AuditOutput['elements'];
  /** True from a `clear` until the markers are drawn again. */
  cleared: boolean;
  /** The counts last sent for `runId`; unchanged counts are not sent again. */
  sent: OverlayCounts | null;
}

const session: Session = {
  port: null,
  runId: '',
  pending: null,
  ghosts: [],
  elements: new Map(),
  cleared: false,
  sent: null,
};
/** The port that connected last. Only its disconnect removes the Overlay (design.md, step 8). */
let latestPort: chrome.runtime.Port | null = null;
const busy = createBusyFlag();

/** A session for `port` (or none) that has not audited yet. */
function resetSession(port: chrome.runtime.Port | null): void {
  session.port = port;
  session.runId = '';
  session.pending = null;
  session.ghosts = [];
  session.elements = new Map();
  session.cleared = false;
  session.sent = null;
}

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

const sameCounts = (a: OverlayCounts, b: OverlayCounts): boolean =>
  a.drawn === b.drawn && a.hiddenByCap === b.hiddenByCap && a.unpositioned === b.unpositioned;

/**
 * The `overlay` message (07-R3.11): how many markers are on the page, how many the cap left out
 * and how many ghosts have no position. Sent on the session's port when the counts change, and
 * always after a new audit is drawn (`force`), since the panel starts each audit without them.
 */
function sendCounts(port: chrome.runtime.Port, counts: OverlayCounts, force = false): void {
  if (session.port !== port || session.runId === '') return;
  if (!force && session.sent !== null && sameCounts(session.sent, counts)) return;
  session.sent = { ...counts };
  post(port, { source: CONTENT_MESSAGE_SOURCE, runId: session.runId, type: 'overlay', ...counts });
}

/** True while the audit `runId` started on `port` may still draw its markers. */
const mayDraw = (port: chrome.runtime.Port, runId: string): boolean =>
  session.port === port && session.pending === runId;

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
    // The Overlay measures with the same function when it re-measures (07-R3.7).
    measureElement,
  );
  return { target: target.value, output };
}

/**
 * A new audit's markers replace the earlier ones (07-R3.9), with no filter and no selection, as
 * the panel's Ledger starts each audit. The ghosts come from spec 01's mapResults on the payload
 * that is sent, so the ids are the ones the panel lists (07-R2.5, Property 4).
 */
function drawAudit(overlay: Overlay, output: AuditOutput): OverlayCounts {
  const { ghosts } = mapResults(output.payload);
  session.ghosts = ghosts;
  session.elements = output.elements;
  session.cleared = false;
  // Clear first, so the old markers go without measuring their elements again; then no filter.
  overlay.clear();
  overlay.setFilters({ ...NO_FILTERS });
  return overlay.setGhosts(ghosts, output.elements);
}

/**
 * Answers one `haunt` on the port it came on: NOT_HTML for a document that is not HTML, BUSY
 * while another audit runs (07-R2.6), AXE_FAILED when axe-core fails (07-R7.5), else the result.
 * Only the latest request's audit draws markers: one that a newer `haunt` or a `clear` overtook
 * (the panel timed out or answered BUSY) still sends its result, which the panel ignores, and
 * leaves the page as it is.
 */
async function haunt(port: chrome.runtime.Port, runId: string, overlay: Overlay): Promise<void> {
  session.runId = runId;
  session.pending = null;
  session.sent = null;
  if (!isHtmlDocument(document)) {
    postError(port, runId, 'NOT_HTML', NOT_HTML_MESSAGE);
    return;
  }
  let outcome: Awaited<ReturnType<typeof audit>>;
  try {
    const ran = await busy.run(() => {
      session.pending = runId;
      return audit();
    });
    if (!ran.ok) {
      postError(port, runId, 'BUSY', BUSY_MESSAGE);
      return;
    }
    outcome = ran.value;
  } catch (error) {
    if (mayDraw(port, runId)) {
      // 07-R7.5: the ghosts in the panel and the markers on the page are cleared.
      session.pending = null;
      session.ghosts = [];
      session.elements = new Map();
      overlay.clear();
    }
    postError(port, runId, 'AXE_FAILED', errorText(error));
    return;
  }
  const draws = mayDraw(port, runId);
  const counts = draws ? drawAudit(overlay, outcome.output) : null;
  if (draws) session.pending = null;
  post(port, {
    source: CONTENT_MESSAGE_SOURCE,
    runId,
    type: 'result',
    target: outcome.target,
    payload: outcome.output.payload,
  });
  // 07-R3.11: after drawing, the count of markers.
  if (counts !== null) sendCounts(port, counts, true);
}

/**
 * "Show on page" (07-R3.6): scrolls the ghost's element into view and draws its chip, without
 * touching focus, and answers `shown`; `ok: false` when the element is no longer in the page,
 * and `marker` says whether the ghost has a marker and chip, or which reason it has none.
 * After "Clear ghosts from the page" the last audit's markers are drawn again first.
 */
function show(
  port: chrome.runtime.Port,
  ghostId: string,
  reducedMotion: boolean,
  overlay: Overlay,
): void {
  if (session.cleared && session.ghosts.length > 0) {
    session.cleared = false;
    sendCounts(port, overlay.setGhosts(session.ghosts, session.elements));
  }
  const ok = overlay.show(ghostId, reducedMotion);
  // Whether the chip is really there: a ghost past the cap scrolls into view with no marker.
  const marker = ok ? overlay.markerOf(ghostId) : 'none';
  post(port, {
    source: CONTENT_MESSAGE_SOURCE,
    runId: session.runId,
    type: 'shown',
    ghostId,
    ok,
    marker,
  });
}

/**
 * "Clear ghosts from the page" (07-R3.9): every marker goes at once. The panel also sends it when
 * it gives up on an audit (a timeout), so an audit still running draws nothing when it ends.
 */
function clear(port: chrome.runtime.Port, overlay: Overlay): void {
  session.pending = null;
  session.cleared = true;
  overlay.clear();
  sendCounts(port, NO_COUNTS);
}

function onMessage(port: chrome.runtime.Port, message: PanelToContent, overlay: Overlay): void {
  switch (message.type) {
    case 'haunt':
      void haunt(port, message.runId, overlay);
      return;
    case 'filters':
      // 07-R4.4: the Ledger's filters apply to the markers too.
      sendCounts(port, overlay.setFilters(message.filters));
      return;
    case 'show':
      show(port, message.ghostId, message.reducedMotion, overlay);
      return;
    case 'clear':
      clear(port, overlay);
      return;
  }
}

/**
 * The disconnect of `port`, heard only while no newer panel port has connected: a newer port has
 * taken the Overlay over, so the older one's close must not remove it.
 */
function whileLatest(port: chrome.runtime.Port): DisconnectSource {
  return {
    onDisconnect: {
      addListener(listener) {
        port.onDisconnect.addListener(() => {
          if (latestPort === port) listener();
        });
      },
    },
  };
}

/**
 * The panel's port: the name PANEL_PORT_NAME, opened by this extension. A newer port replaces an
 * older one, whose messages are then ignored. Messages that fail PanelToContentSchema are ignored.
 * When the port disconnects (the panel closed), the Overlay host goes too (07-R3.9, spike S7).
 */
function onConnect(port: chrome.runtime.Port, overlay: Overlay): void {
  if (port.name !== PANEL_PORT_NAME || port.sender?.id !== chrome.runtime.id) return;
  latestPort = port;
  // The new panel audits at once; the old markers stay until its result replaces them (07-R3.9).
  resetSession(port);
  removeOnDisconnect(overlay, whileLatest(port));
  port.onMessage.addListener((data: unknown) => {
    if (session.port !== port) return;
    const parsed = PanelToContentSchema.safeParse(data);
    if (!parsed.success) return;
    onMessage(port, parsed.data, overlay);
  });
  port.onDisconnect.addListener(() => {
    if (session.port === port) resetSession(null);
  });
}

function start(): void {
  // Sub-frames only need axe-core, which answers the top frame's frame ping itself (spike S4).
  if (window !== window.top) return;
  const scope = globalThis as Record<string, unknown>;
  // A second injection into the same world (the panel injects again after a disconnect) keeps
  // the first instance, its listener and its Overlay.
  if (scope[GUARD] === true) return;
  scope[GUARD] = true;
  // A host this instance did not make was left by an earlier instance of the extension (07
  // design.md, "main.ts"). Its closed shadow root is out of this instance's reach, so it goes
  // before anything else; the Overlay also replaces any host it finds when it first draws.
  for (const leftover of document.querySelectorAll(OVERLAY_TAG)) leftover.remove();
  const overlay = createOverlay(document, {
    // A re-measure changed the counts (an element left the page, say).
    onCounts: (counts) => {
      if (session.port !== null) sendCounts(session.port, counts);
    },
  });
  chrome.runtime.onConnect.addListener((port) => {
    onConnect(port, overlay);
  });
}

start();
