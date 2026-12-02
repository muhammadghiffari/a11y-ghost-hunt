export const MAX_INPUT_BYTES = 512 * 1024;
export const ALLOWED_FILE_EXTENSIONS = ['.html', '.htm'] as const;
export const AUDIT_TIMEOUT_MS = 10_000;
export const WIDTHS = [375, 768, 1280] as const;
export const DEFAULT_WIDTH = 1280;
export const AXE_TAGS = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22aa',
  'best-practice',
] as const;
export const IMPACTS = ['critical', 'serious', 'moderate', 'minor'] as const; // severity order
export const IMPACT_WEIGHTS = { critical: 10, serious: 6, moderate: 3, minor: 1 } as const;
export const LEVEL_SCALE = 20; // W at which the level is 50
export const LEVEL_BANDS = [
  { label: 'Calm', min: 0, max: 0 },
  { label: 'Uneasy', min: 1, max: 19 },
  { label: 'Restless', min: 20, max: 49 },
  { label: 'Haunted', min: 50, max: 79 },
  { label: 'Cursed', min: 80, max: 100 },
] as const;
export const SNIPPET_MAX = 300;
export const MAX_MARKERS = 60; // used by spec 04
export const REPORT_SCHEMA_VERSION = 1;
export const REPORT_TOOL_NAME = 'a11y-ghost-hunt';
export const URL_ATTRIBUTES = [
  'href',
  'src',
  'action',
  'formaction',
  'xlink:href',
  'poster',
  'background',
] as const;
export const REMOVED_ELEMENTS = [
  'script',
  'iframe',
  'object',
  'embed',
  'base',
  'noscript',
] as const;
/**
 * `<link>` elements are kept only when every `rel` token is one of these and at least one is
 * `stylesheet` or `icon`. Resource hints (preconnect, dns-prefetch, prefetch, prerender, preload,
 * modulepreload) and `import` can reach the network outside the fetch directives of the CSP, so
 * they and every other `rel` are removed. `shortcut` is kept only as the legacy partner of `icon`.
 */
export const LINK_REL_ALLOWED = ['stylesheet', 'icon', 'shortcut'] as const;
export const LINK_REL_REQUIRED_ONE_OF = ['stylesheet', 'icon'] as const;
export const SMIL_ELEMENTS = ['animate', 'set'] as const; // removed when attributeName is href or xlink:href (R1.9)
export const SMIL_URL_ATTRIBUTE_NAMES = ['href', 'xlink:href'] as const;
export const SPECIES = [
  'Faded',
  'Nameless',
  'Lost',
  'Poltergeist',
  'Imp',
  'Hex',
  'Babel',
  'Doppelganger',
  'Shackle',
  'Wisp',
] as const;
export const DISCLAIMER =
  'Automated checks find only part of the accessibility problems on a page. This report is not a compliance statement.';

// --- Sandbox pipeline (spec 01, tasks 6.0 to 8) ---
export const RUNNER_MESSAGE_SOURCE = 'ghost-hunt-runner';
export const INJECTED_ATTRIBUTE = 'data-ghost-hunt-injected';
/** The only sandbox tokens the audit frame gets. Never add allow-same-origin (tech steering). */
export const SANDBOX_ATTRIBUTE = 'allow-scripts';
/** CSP directives that follow `default-src` and `script-src` (R2.2); no network at all. */
export const CSP_FIXED_DIRECTIVES = [
  "style-src 'unsafe-inline'",
  'img-src data:',
  'font-src data:',
  "form-action 'none'",
  "base-uri 'none'",
] as const;
export const NONCE_BYTES = 16;
export const NONCE_PATTERN = /^[0-9a-f]{16,}$/;
export const FRAME_INITIAL_HEIGHT = 800; // CSS px, until the runner reports documentHeight

// --- Sanitizer (spec 01, R1) ---
export const SCRIPT_URL_SCHEMES = ['javascript:', 'vbscript:'] as const;
export const NEUTRAL_URL = '#';
export const EXTERNAL_RESOURCE_SELECTOR = [
  'link[rel~=stylesheet][href]',
  'img[src]',
  'source[src]',
  'video[src]',
  'audio[src]',
  'track[src]',
  'input[type=image][src]',
].join(',');
export const LOCAL_URL_PREFIXES = ['data:', '#'] as const;
/** Upper bound on parse-clean-serialize rounds until the output is a fixed point of the parser. */
export const MAX_SANITIZE_PASSES = 4;
export const MAX_FRAME_HEIGHT = 20_000; // CSS px; the frame never grows past this
/** Sources kept for Undo, the original included; the original is never dropped (03-R5.8). */
export const HISTORY_MAX = 50;

// --- Exorcism (spec 03) ---
/** HSL lightness step of the contrast fix scan: 0, 0.5, ..., 100 (R2.1). */
export const CONTRAST_LIGHTNESS_STEP = 0.5;
/** Longest assisted text, in characters (code points), after trimming (R3.4). */
export const ASSISTED_TEXT_MAX = 200;
/** A language code for `html-has-lang` (R3.4). */
export const LANG_CODE_PATTERN = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
/** Unchanged tokens shown on each side of a change in the HTML diff (R7.2). */
export const DIFF_CONTEXT = 3;

// --- Haunted UI (spec 04) ---
/** The golden angle in radians: the spiral step that moves a marker off a taken spot (R2.6). */
export const MARKER_GOLDEN_ANGLE = 2.399963;
/** Spiral steps `layoutMarkers` tries before it keeps the last candidate (spec 04 design). */
export const MARKER_SPIRAL_STEPS = 500;
/** The marker layer is never smaller than this many CSS px on either side (spec 04 design). */
export const STAGE_MIN_SIZE = 200;
/** A marker label opens below its marker when the marker's top is closer than this to the Stage top. */
export const MARKER_LABEL_ROOM = 64;
/** Half the widest marker label (16rem in stage.css) plus 8 px; nearer a side, it aligns to that side. */
export const MARKER_LABEL_HALF_WIDTH = 136;
