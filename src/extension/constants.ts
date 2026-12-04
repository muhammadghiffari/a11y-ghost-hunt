// Constants of the browser extension (spec 07 design.md, "Constants"), with the values written
// there. The design lists them for src/core/constants.ts; the owner put them in their own file,
// so src/core stays as it is. The e2e build's host permission and name suffix stay in
// manifest.ts, which only the build reads, so no bundled file has a reason to contain them
// (design.md, "Release check and build"). Pure: no chrome.*, no DOM.

/** The only permissions the release asks for (07-R6.1); the manifest and the release check use it. */
export const EXTENSION_PERMISSIONS = ['activeTab', 'scripting', 'sidePanel'] as const;

/** The side panel's page in the build; the service worker opens it for one tab (07-R1.2, R1.3). */
export const PANEL_PAGE = 'panel.html';
/** The query parameter that names the panel's tab: `panel.html?tab=<id>` (07 design.md, step 1). */
export const PANEL_TAB_PARAM = 'tab';
/**
 * The files the panel injects, in this order: axe-core from the pinned package, then the Content
 * script (07-R2.1, design.md step 2). Files only, never a function (tech steering).
 */
export const INJECTED_FILES = ['axe.min.js', 'content.js'] as const;
/** axe-core's rule that lists the frames it could not test, as Shadows (07-R2.9). */
export const FRAME_TESTED_RULE = 'frame-tested';

/** The panel's timer for one audit; no accepted result by then is a timeout (07-R2.8). */
export const EXT_AUDIT_TIMEOUT_MS = 30_000;
/** axe-core's `pingWaitTime` default, written out (07 design.md, `AXE_RUN_OPTIONS`). */
export const EXT_PING_WAIT_MS = 500;
/** axe-core's `frameWaitTime`; its default of 60 s is longer than the whole audit timeout. */
export const EXT_FRAME_WAIT_MS = 10_000;
/** [STRETCH] Live mode audits this long after the last observed change (07-R11.2). */
export const LIVE_DEBOUNCE_MS = 1_000;
/** [STRETCH] Live mode never starts two audits closer together than this (07-R11.2). */
export const LIVE_MIN_INTERVAL_MS = 5_000;

/** The Overlay's host element, appended to the page's root element (07-R3.1). */
export const OVERLAY_TAG = 'ghost-hunt-overlay';
/** The name of the port the Side panel opens to the tab's top frame (07-R2.4). */
export const PANEL_PORT_NAME = 'ghost-hunt-panel';
/** The `source` of every Content script message to the Side panel. */
export const CONTENT_MESSAGE_SOURCE = 'ghost-hunt-content';

/**
 * Schemes whose pages the browser keeps extensions off (07-R7.1), as `URL.protocol` writes them.
 * What the browser really blocks is unverified, to be confirmed by the spike (U11).
 */
export const RESTRICTED_SCHEMES = [
  'chrome:',
  'chrome-extension:',
  'chrome-search:',
  'chrome-untrusted:',
  'devtools:',
  'edge:',
  'view-source:',
  'about:',
] as const;

/**
 * The extension stores (07-R7.1): a host and the path prefix under it. Unverified, to be
 * confirmed by the spike (U11).
 */
export const RESTRICTED_STORES = [
  { host: 'chromewebstore.google.com', pathPrefix: '/' },
  { host: 'chrome.google.com', pathPrefix: '/webstore' },
  { host: 'microsoftedge.microsoft.com', pathPrefix: '/addons' },
] as const;

/**
 * Marker rings: `--focus`, then `--bg-0` (07-R3.4), 20.16:1. Property 6 checks them against
 * tokens.css. The values follow brand v2 on main (PR #16); design.md still has the earlier
 * `#0B0A12` and 19.69:1.
 */
export const OVERLAY_RING_COLORS = ['#FFFFFF', '#05070B'] as const;
/**
 * The label chip: `--text-primary` on `--surface-panel` (07-R3.6), 16.59:1 with brand v2;
 * design.md still has `#EDE9F7` on `#14121F` and 15.49:1.
 */
export const OVERLAY_CHIP_COLORS = { fg: '#EEF0F3', bg: '#0C1118' } as const;

// --- Not in design.md's list. Proposed in the pull request for spec 07's "Constants". ---

/** The most ghosts one "Copy fix prompt" text holds (07-R16.2). */
export const FIX_PROMPT_MAX_GHOSTS = 10;
/** The longest a fix prompt gets, in UTF-16 code units (07-R16.4, Property 18). */
export const FIX_PROMPT_MAX_CHARS = 30_000;

/** Width of each of the two rings around a marker, in CSS px (07-R3.4). */
export const OVERLAY_RING_PX = 2;

/**
 * The least space between two markers' ringed boxes after they are spread, in CSS px (07-R15.2).
 * The two outer rings are white, so with no space two touching markers read as one shape.
 */
export const OVERLAY_MARKER_GAP_PX = 2;

/**
 * The thinnest a marker's glyph line is drawn, in CSS px (07-R15.1). At the 62% glyph share of
 * the web app's markers, a minor marker's glyph is 17 px, where the sprite's 1.75-unit line is
 * 0.93 px: measured in markerShapes.spec.ts, those lines came out faint, so small glyphs get
 * thicker lines, in proportion, and larger glyphs keep the sprite's.
 */
export const OVERLAY_GLYPH_MIN_LINE_PX = 1.25;

/** Longest `message` a Content script error may carry (07 design.md, "Messages": 300 characters). */
export const EXT_MESSAGE_MAX = 300;
/**
 * What replaces a `value` attribute's value and a textarea's text in a node's HTML snippet
 * before it leaves the page: one ellipsis character (owner's privacy decision, 2026-12-03).
 */
export const REDACTION_MARK = '\u2026';
/** Rounds of redaction until the snippet is a fixed point; past this the whole snippet is redacted. */
export const REDACT_MAX_PASSES = 8;
