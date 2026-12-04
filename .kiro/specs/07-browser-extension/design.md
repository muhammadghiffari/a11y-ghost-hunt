# Design Document: Browser Extension

## Overview
Pipeline: **toolbar click -> service worker opens the tab's Side panel -> panel classifies the tab -> panel injects axe-core and the Content script -> panel connects a port and sends `haunt` with a Run id -> Content script runs axe-core in the page, keeps element references, draws the Overlay -> result message on the port -> panel accepts it (port, Run id, schema) -> `mapResults` -> `buildReport` -> Ledger**.

Design choices that matter:
- **The page is audited where it lives.** axe-core runs in the Content script's isolated world on the user's own tab, so `localhost` and pages behind the user's login work with no request and no cookie (unverified, to be confirmed by the spike, U8, U10). Only the fields the Report needs leave the page (Property 2).
- **No state in the service worker.** A Manifest V3 service worker can be stopped when idle (unverified, to be confirmed by the spike, U29). The Side panel holds the results; the Content script holds element references and the Overlay. The service worker only opens the panel.
- **One trust boundary, mirrored from spec 01.** The web app accepts a runner message only from the audit frame's window with the run's nonce and a valid schema (spec 01 Property 16). The Side panel accepts a Content script message only on the port it opened, with the current Run id and a valid schema (Property 3).
- **Reuse over rewrite.** Ghost ids, species, the Haunting Level and the Report come from `src/core`; the panel renders spec 04's `Ledger`; the Overlay places markers with spec 04's `layoutMarkers`, `MARKER_STYLE`, `markerLabel` and `hasPagePosition`; the stretch Preview uses spec 03's `planExorcism` and recipes.
- **The Overlay cannot leak into the page's semantics.** One zero-size host, `aria-hidden`, a closed shadow root, `pointer-events: none`, nothing focusable, styled only through the CSSOM so a strict `style-src` policy does not hide it (unverified, to be confirmed by the spike, U9, U22).
- **Unverified is not fact.** Every browser behaviour this design leans on and nobody has measured yet carries an id from "Unverified browser behaviour" below. In this document a bare id in parentheses, such as (U5), means "unverified, to be confirmed by the spike", and the table says which spike question or later check settles it. Task 0 measures the four questions that decide the architecture; where a claim could turn out false, its fallback is written next to it.

```mermaid
flowchart LR
  C[Toolbar click or shortcut] --> SW[background.ts: setOptions + sidePanel.open]
  SW --> P[panel.html?tab=N]
  P --> K{classifyTab}
  K -->|restricted| E1[Plain message, no injection]
  K -->|auditable, file, unknown| I[executeScript files: axe.min.js, content.js]
  I -->|fails| E2[classifyInjectionError]
  I --> PORT[tabs.connect frameId 0]
  PORT -->|haunt runId| CS[content.js: axe.run preload false]
  CS --> OV[Overlay: closed shadow root, layoutMarkers]
  CS -->|result runId| A[acceptContentMessage]
  A --> M[mapResults + buildReport]
  M --> L[Ledger, HauntMeter, ReportDownloads]
  L -->|filters, show| CS
```

```mermaid
sequenceDiagram
  participant U as User
  participant SW as Service worker
  participant P as Side panel (tab N)
  participant CS as Content script (tab N, frame 0)
  U->>SW: click toolbar button (Grant for tab N, U3)
  SW->>P: setOptions(tabId N) and open(tabId N) (U4, U5)
  P->>CS: executeScript files (allFrames, then frame 0 only on failure) (U8, U13)
  P->>CS: connect port "ghost-hunt-panel" (U16)
  P->>CS: { type: haunt, runId }
  CS->>CS: axe.run, element map, draw markers
  CS-->>P: { type: result, runId, target, payload }
  P->>P: port ok? runId current? schema ok? https helpUrls?
  P->>P: mapResults, buildReport, announce
  Note over P,CS: no accepted result in EXT_AUDIT_TIMEOUT_MS => timeout + Try again
```

## Components and Interfaces

### Folder layout
```
src/extension/
  manifest.ts          typed manifest; the build writes the release or the e2e variant as JSON
  background.ts        service worker: toolbar click -> tab-specific Side panel; no state
  messages.ts          zod schemas for both directions, acceptContentMessage (pure)
  tabTarget.ts         classifyTab, reportTarget (pure)
  injectionErrors.ts   classifyInjectionError (pure)
  release.ts           checkReleaseBundle (pure)
  fixPrompt.ts         fixPromptText, severeGhosts, promptAddress: the "Copy fix prompt" text (pure, R16)
  sinceLastHaunt.ts    hauntMemory, sinceLastHaunt, sinceLastHauntText: before and after (pure, R17)
  privacyText.ts       the privacy and permissions statement, written once
  limitsText.ts        the honest limits, written once
  content/
    main.ts            entry: top frame only, double-injection guard, port listener
    audit.ts           AXE_RUN_OPTIONS, toRunnerPayload, element map, busy flag
    overlay.ts         host, closed shadow root, markers and chip through the CSSOM, re-measure
    overlayModel.ts    pure: markers from layoutMarkers, spread so none overlaps (R15), the filters and the selection
    live.ts            [STRETCH] MutationObserver, visibility, the scheduler's timers
    liveSchedule.ts    [STRETCH] pure scheduler
    preview.ts         [STRETCH] apply and undo recipes on the live document
  panel/
    panel.html, main.tsx
    components/        PanelApp, PanelSeance, PrivacySection, LimitsSection (one component per file)
    state/             usePanelAudit, useCopyPrompt (R16), copyFix [STRETCH], liveText [STRETCH]
scripts/build-ext.mjs  release and e2e builds, notices, zip, release check
```
The modules at the top of `src/extension/` are pure: no `chrome.*`, no DOM, so they are tested like `src/core`. Browser APIs appear only in `background.ts`, `content/` and `panel/`. Tunable numbers go to `src/core/constants.ts` (tech steering).

### Manifest (release)
```json
{
  "manifest_version": 3,
  "name": "A11y Ghost Hunt",
  "version": "0.1.0",
  "description": "Haunt the page in this tab: every accessibility violation axe-core finds becomes a ghost on its element.",
  "minimum_chrome_version": "116",
  "permissions": ["activeTab", "scripting", "sidePanel"],
  "background": { "service_worker": "background.js", "type": "module" },
  "action": { "default_title": "Haunt this page with Ghost Hunt" },
  "commands": {
    "_execute_action": { "suggested_key": { "default": "Alt+Shift+G" }, "description": "Haunt this page" }
  }
}
```
- No `host_permissions`, `content_scripts`, `web_accessible_resources`, `externally_connectable`, `optional_*` or `content_security_policy` entry (the default extension-page policy applies: unverified, to be confirmed by the spike, U30). No `side_panel.default_path`: a panel exists only for a tab where the user clicked (U5). Fallback if tab-specific panels do not behave as U5 says: add `side_panel.default_path`, and the panel shows results only while its audited tab is the active tab, with "These results belong to another tab." otherwise.
- `minimum_chrome_version` 116 is the version this design assumes for `chrome.sidePanel.open` (unverified, to be confirmed by the spike, U4).
- Icons: none until a human places PNG files (16, 32, 48 and 128 px) in `src/extension/icons/` (art rule in the project brief); the build then adds `icons` and `action.default_icon`.
- The `commands` key declares a shortcut and is not in the `permissions` list. The suggested key is a proposal, and the user can change it in the browser's shortcut settings (U38).

### Service worker (`background.ts`)
```ts
chrome.action.onClicked.addListener((tab) => {
  if (tab.id === undefined) return;
  // Both calls start in the same task as the click; setOptions is not awaited, so the user
  // gesture that sidePanel.open needs is still there (unverified, to be confirmed by the spike, U4).
  void chrome.sidePanel.setOptions({ tabId: tab.id, path: `panel.html?tab=${String(tab.id)}`, enabled: true });
  void chrome.sidePanel.open({ tabId: tab.id });
});
```
Nothing else: no state, no `onMessageExternal` or `onConnectExternal` listener, no network. The click fires `onClicked` and gives the Grant only because the action has no popup (unverified, to be confirmed by the spike, U3).

### Side panel (`panel/`)
`usePanelAudit(tabId)` owns the flow and returns `{ status, target, report, ghosts, shadows, filters, selectedId, error, notices, haunt(), clear(), setFilters(), showOnPage(id) }`. `status` is `idle | injecting | auditing | done | error | pageChanged`.
1. **Tab.** `tabId` comes from `?tab=` and must be a positive integer; otherwise the panel says "Open Ghost Hunt from its toolbar button." The URL comes from `chrome.tabs.get(tabId)` when the Grant makes it visible (unverified, to be confirmed by the spike, U34); `classifyTab(url)` decides. A Restricted page gets its message and no injection (Requirement 7.1). An unknown URL is treated as auditable, and a failure is classified afterwards.
2. **Inject.** `chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['axe.min.js', 'content.js'] })`. If that rejects, try `{ tabId, frameIds: [0] }` and remember that frames were not included. If that rejects too, `classifyInjectionError(message, tabClass)` gives the text (U6, U8, U13). Files only, never `func`, so no function is ever passed as source text (tech steering's `toString()` rule).
3. **Connect.** `chrome.tabs.connect(tabId, { name: PANEL_PORT_NAME, frameId: 0 })` (unverified, to be confirmed by the spike, U16). `onDisconnect` means the page was replaced or the tab closed: status `pageChanged`, results cleared (Requirement 1.5).
4. **Run.** `runId` is `NONCE_BYTES` random bytes in hex. Post `{ type: 'haunt', runId }`, start the `EXT_AUDIT_TIMEOUT_MS` timer, announce "Auditing...".
5. **Accept.** Every port message goes through `acceptContentMessage({ port, data }, panelPort, runId)`. A `result` is mapped with `mapResults`, then `buildReport({ name: target.name, width: target.width, axeVersion: payload.axeVersion, ghosts, shadows })`. The notice "Some frames on this page could not be audited." shows when frames were not included or a Shadow has rule id `frame-tested`.
6. **Again.** The Haunt button repeats step 4 on the open port, or steps 2 to 4 after a disconnect, which needs the Grant to last (U6, U7).
7. **Ledger wiring.** A filter change posts `{ type: 'filters', filters }`. "Show on page" posts `{ type: 'show', ghostId, reducedMotion }`; a `shown` answer with `ok: true` and `marker: 'drawn'` selects the row and announces "Shown on the page: <label>"; with `marker: 'capped'` (the ghost is past the `MAX_MARKERS` cap, so the page scrolled to it but drew no marker and no chip) it selects the row and announces "The page is scrolled to this ghost. It has no marker, because only the first 60 ghosts get one." (the web app's words for its Stage); with `marker: 'none'` (no position on the page now, or the filters hide it) the alert says "This ghost has no marker on the page now. Haunt again to refresh the list." and no row is selected; `ok: false` (always with `marker: 'none'`) shows "This element is no longer on the page. Haunt again to refresh the list.". "Clear ghosts from the page" posts `{ type: 'clear' }`.
8. **Close.** Closing the panel drops the port; the Content script removes the Overlay on `onDisconnect` (unverified, to be confirmed by the spike, U17).

Reused without copies: from `src/ui`, `Ledger` (which already contains `HauntMeter`, `LedgerFilters`, `GhostRow`, `ShadowList`, `ReportDownloads`), `HauntButton`, `StatusRegion`, `MotionToggle`, `SkipLink`, the `GhostMark` wordmark glyph, `applyFilters`, `markerLabel`, and the styles `tokens.css`, `fonts.css`, `base.css`, `components.css`, `ledger.css`; from `src/core`, `mapResults`, `buildReport`, `levelSentence`. `MotionToggle` keeps its `localStorage` key in the Extension's own origin (unverified, to be confirmed by the spike, U31); that choice is the one thing the privacy statement says is stored.

The **Séance Table region** (`PanelSeance`) keeps the tool's markup pattern and styles (`section.seance`, `<h2>Séance Table</h2>`), and holds the live-tab controls: the Report target as text ("Page: https://example.com/shop"), `HauntButton` in a form, "Clear ghosts from the page", the notices, and later the Live mode toggle. It does not render `SeanceTable`, whose demo buttons, paste box, file input and width radios do not apply to a live tab (decision 6 names the Séance Table; this reading reuses its region and button, see `docs/SPEC_CHANGES.md`).

Layout, top to bottom, one column: skip link, `<header>` (wordmark as the `<h1>` "A11y Ghost Hunt", Reduce motion), `<main id="main">` (Séance Table, then the Ledger or the idle, auditing, error or page-changed state), `<footer>` ("Privacy and permissions" and "What Ghost Hunt can't do" as `<details>` with headings). The panel can be narrow, so it is built for 320 CSS px (spec 04 Requirement 5.3).

### Content script (`content/`)
**`main.ts`.** Runs in every injected frame and returns at once unless `window === window.top`: sub-frames only need axe-core, which answers its parent through `window.postMessage` (unverified, to be confirmed by the spike, U12). In the top frame it removes any `ghost-hunt-overlay` element left by an earlier Extension instance, sets a guard on `globalThis` so a second injection adds no second listener, and listens with `chrome.runtime.onConnect` for a port named `PANEL_PORT_NAME` whose `sender.id` is `chrome.runtime.id`; a newer port replaces an older one. Each message is checked with `PanelToContentSchema`; anything else is ignored. If `document.documentElement` is not an HTML `<html>` element, every `haunt` gets `{ type: 'error', code: 'NOT_HTML' }`.

**`audit.ts`.**
```ts
export const AXE_RUN_OPTIONS = {
  runOnly: { type: 'tag', values: [...AXE_TAGS] },
  resultTypes: ['violations', 'incomplete'],
  preload: false,               // axe-core 4.14.1 otherwise fetches cross-origin stylesheets with XMLHttpRequest (read in the source)
  elementRef: true,             // node.element for markers; never sent (Property 2); not set for nodes from frames (read in the source)
  pingWaitTime: EXT_PING_WAIT_MS,
  frameWaitTime: EXT_FRAME_WAIT_MS,
} as const;
export const AXE_CONTEXT = { exclude: [OVERLAY_TAG] } as const;

export interface AuditOutput { payload: RunnerPayload; elements: ReadonlyMap<string, Element> }
export function toRunnerPayload(results: AxeLikeResults, measure: (el: Element) => Rect | null): AuditOutput;
```
`toRunnerPayload` copies, per rule, `id`, `impact`, `tags`, `help`, `helpUrl`, and per node `target`, `html`, `impact`, `failureSummary` and `rect`. Per check it keeps `id`; `message` only on incomplete results (Shadows show it); `data` only on `color-contrast` checks and only `fgColor`, `bgColor`, `contrastRatio`, `expectedContrastRatio`. These are exactly the fields `mapResults` reads, so the message holds no page text the Report would not hold (Property 2). `rect` is `measure(node.element)` (the element's `getBoundingClientRect()` plus `scrollX`/`scrollY`) or `null` without an element. `elements` maps `ghostId(rule.id, flattenTarget(node.target))` to the element, for violations only. `documentHeight` is measured as in `runner.js`. One audit at a time: a `haunt` during a run gets `{ type: 'error', code: 'BUSY' }`. `preload: false` also means that the rules marked `preload` in axe-core (in our tags, `no-autoplay-audio`) run without preloaded media; the effect on their results is not measured.

**`overlayModel.ts`** (pure).
```ts
export interface OverlayModel { markers: Marker[]; hiddenByCap: number; unpositioned: number; selectedId: string | null }
export function overlayModel(ghosts: readonly Ghost[], filters: Filters, page: { width: number; height: number }, selectedId: string | null): OverlayModel;
```
`layoutMarkers(applyFilters(ghosts, filters), { scale: 1, stageWidth: page.width, stageHeight: page.height })`, then `spreadMarkers(markers, page)`, and `selectedId` only when that ghost has a marker. `page` is the document's scroll size (`scrollWidth`, `scrollHeight` of the root element).

`spreadMarkers(markers, page)` (07-R15.2 to R15.4; added 2026-12-04). The web app's `layoutMarkers` moves a marker only when an earlier one has exactly the same center, so markers of small elements that sit close together (a list of small links, a row of carousel dots) pile up on the page. The spread works on the ringed box (`markerOuterSize`: the impact size plus `4 * OVERLAY_RING_PX`). In marker order, each marker wants its layout center moved inside the range that keeps its ringed box in the page. It keeps that spot when its box, with `OVERLAY_MARKER_GAP_PX` around it, overlaps no earlier marker; otherwise it takes the nearest free whole-pixel spot, ties to the smaller y, then the smaller x. Candidates: the wanted spot moved onto each edge line of the squares the earlier markers block and of the range, and the crossings of those lines within the distance of the best such spot. The nearest free spot is always one of them, so the spread finds one whenever one exists; all lines are whole numbers because the sizes are even. A page too small for a box, or with no free spot left, keeps the marker at its wanted spot. `layoutMarkers` itself, and so the web app's Stage, is unchanged. `overlay.ts` reuses the last model while the measured rectangles, the page size, the filters and the selection stay the same, so a scroll of the window costs no new layout (measured worst case without it: 60 markers on one spot took 5 to 18 ms per layout in Node).

**`overlay.ts`.**
- Host: `document.createElement(OVERLAY_TAG)`, appended to `document.documentElement` (after `<body>`, so no `:nth-child` position inside `<body>` moves), `aria-hidden="true"`, `attachShadow({ mode: 'closed' })`, the shadow root kept in a closure. Host style through `style.setProperty(name, value, 'important')`: `all: initial`, `position: absolute`, `inset-block-start: 0`, `inset-inline-start: 0`, `width: 0`, `height: 0`, `overflow: visible`, `z-index: 2147483647`, `pointer-events: none`, `contain: style`.
- Marker: three nested boxes whose borders draw the rings (how the rings look in forced-colors mode is not measured and not claimed): an outer 2 px ring in `OVERLAY_RING_COLORS[0]` (`--focus`), a 2 px ring in `OVERLAY_RING_COLORS[1]` (`--bg-0`), and the impact box with `MARKER_STYLE` size, border width and border style in the impact color, holding the species glyph of the ghost's Ledger row (the shapes of `src/ui/glyphs/glyphShapes.ts`, which `GlyphSprite.tsx` also draws, so no React reaches the content script) as an SVG drawn with presentation attributes, lines in `OVERLAY_CHIP_COLORS.fg`, at 62% of the impact box, each line at least `OVERLAY_GLYPH_MIN_LINE_PX` wide (07-R15.1; a `cut` shape, the Doppelganger's, is a patch in the fill color instead of the sprite's mask). (Changed 2026-12-04 from the shared ghost silhouette for every species: `docs/SPEC_CHANGES.md`.) Positioned with `transform: translate(...)` from `overlayModel`. No text inside markers; impact is also in the selected chip and the Ledger.
- Chip: for the selected marker only, a box with `OVERLAY_CHIP_COLORS` (`--text-primary` on `--surface-panel`, 16.59:1), the `markerLabel` text, 14 px, the system stack of `--font-ui`, placed above the marker and kept inside the page's scroll size.
- No `<style>` element, no `adoptedStyleSheets`, no `style` attribute written as text, no `innerHTML` (the lint rule under `src/` already bans it): only `createElement`, `createElementNS`, `textContent` and `style.setProperty` (U9).
- Re-measure: `scroll` (capture, passive) on `document` and `resize` on `window`, coalesced with `requestAnimationFrame`, call `measure` on each element in the map and redraw from `overlayModel`; an element with `isConnected === false` loses its marker (U23, U36). The listeners never call `preventDefault`.
- Show: `element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' })`, select, redraw, answer `shown` (U32, U33). Focus is never touched.
- Clear: empty the shadow root and remove the listeners. Port disconnect: also remove the host.
- Limits written down, not solved: the host is visible to the page's scripts (one element under `<html>`); a root element with `zoom`, `transform` or a positioned containing block can shift markers (U23); elements in the browser's top layer (modal dialogs, popovers, fullscreen) can draw above the Overlay (unverified, to be confirmed by the spike, U24).

### Messages (`messages.ts`, pure)
```ts
export type PanelToContent =
  | { type: 'haunt'; runId: string }
  | { type: 'filters'; filters: Filters }
  | { type: 'show'; ghostId: string; reducedMotion: boolean }
  | { type: 'clear' }
  | { type: 'live'; on: boolean; runId: string }                     // [STRETCH]
  | { type: 'preview'; ghostId: string; input?: UserInput }          // [STRETCH]
  | { type: 'undoPreview' };                                         // [STRETCH]

export type ContentErrorCode = 'BUSY' | 'AXE_FAILED' | 'NOT_HTML';
export type ShownMarker = 'drawn' | 'capped' | 'none';   // what "Show on page" drew (2026-12-04)
export type ContentToPanel =
  | { source: 'ghost-hunt-content'; runId: string; type: 'result'; target: { name: string; width: number }; payload: RunnerPayload }
  | { source: 'ghost-hunt-content'; runId: string; type: 'error'; code: ContentErrorCode; message: string }
  | { source: 'ghost-hunt-content'; runId: string; type: 'overlay'; drawn: number; hiddenByCap: number; unpositioned: number }
  | { source: 'ghost-hunt-content'; runId: string; type: 'shown'; ghostId: string; ok: boolean; marker: ShownMarker }
  | { source: 'ghost-hunt-content'; runId: string; type: 'live'; on: boolean; reason: LiveStopReason | null }; // [STRETCH]

export function acceptContentMessage(
  e: { port: unknown; data: unknown },
  panelPort: unknown,
  runId: string,
): Result<ContentToPanel, 'IGNORED'>;
```
Accepts if and only if `e.port === panelPort`, `runId` is non-empty, `data` passes `ContentToPanelSchema` (which reuses spec 01's `RunnerPayloadSchema`, bounds `message` to 300 characters and the Report target to a positive whole width), `data.runId === runId`, and every `helpUrl` in a result starts with `https:`. A page cannot post on this port: it has no access to the Extension's messaging, and no other extension's content script can connect to it (unverified, to be confirmed by the spike, U16). The page does control the DOM that axe-core reads, so every string is treated as untrusted and rendered as React text only.

### Tab and target helpers (`tabTarget.ts`, `injectionErrors.ts`, pure)
```ts
export type TabClass = 'auditable' | 'restricted' | 'file' | 'unknown';
export function classifyTab(url: string | undefined): TabClass;
export function reportTarget(href: string, innerWidth: number): Result<{ name: string; width: number }, 'INVALID_URL'>;

export type InjectionFailure = 'RESTRICTED' | 'FILE_ACCESS' | 'NO_GRANT' | 'TAB_GONE' | 'UNKNOWN';
export function classifyInjectionError(message: string, tab: TabClass): { code: InjectionFailure; text: string };
```
- `classifyTab`: `undefined` or unparseable gives `unknown`; schemes in `RESTRICTED_SCHEMES` give `restricted`; `https:` hosts and path prefixes in `RESTRICTED_STORES` give `restricted`; `file:` gives `file`; other `http:` and `https:` URLs give `auditable`; any other scheme gives `restricted` (fail closed). The lists are what this design believes the browser blocks (unverified, to be confirmed by the spike, U11).
- `reportTarget`: `new URL(href)`; `file:` gives `file://` plus `pathname`, other schemes `origin` plus `pathname` (both leave out search, hash, user name and password); width `max(1, round(innerWidth))`, or 1 for a non-finite width.
- `classifyInjectionError`: matches the browser's message against a short pattern table kept beside the function (recorded by the spike, S5); `file` tabs map to `FILE_ACCESS`; everything else is `UNKNOWN` with "Ghost Hunt could not run on this page." plus the original message, cut to 300 characters. Messages are not a stable browser API, so the fallback must stay useful on its own.

### Texts (`privacyText.ts`, `limitsText.ts`)
`PRIVACY_STATEMENT: { permissions: ReadonlyArray<{ name: string; why: string }>; lines: readonly string[] }` and `LIMITS: readonly string[]` are the only copies of the text in Requirements 6.3 and 9.1. `PrivacySection` and `LimitsSection` render them in the panel, spec 06's section 03 imports them, and a unit test compares the README sections with them line by line. Permission reasons: `activeTab` "to read the page in the tab where you click the button, only after that click and only for that page"; `scripting` "to run axe-core and draw the ghosts in that page"; `sidePanel` "to show the Ledger beside the page".

### Release check and build
```ts
export interface BundleFile { path: string; text: string }
export function checkReleaseBundle(manifest: unknown, files: readonly BundleFile[]): string[];   // [] when clean
```
Problems: a `permissions` set other than `EXTENSION_PERMISSIONS`; any `host_permissions`, `optional_host_permissions`, `optional_permissions`, `content_scripts`, `web_accessible_resources`, `externally_connectable` or `content_security_policy`; a `name` with "(e2e)"; any file that contains the e2e host pattern (`http://127.0.0.1/*`), `__GHOST_HUNT_E2E__`, `onMessageExternal` or `onConnectExternal`; any `http://` or `https://` URL in the manifest. `E2E_HOST_PERMISSION` lives in `manifest.ts`, which only the build reads, so no bundled file has a reason to contain it.

`scripts/build-ext.mjs` (`npm run build:ext`; `npm run build:ext:e2e` with `--e2e`):
1. Panel: Vite's JavaScript API builds `src/extension/panel/panel.html` with `base: './'` into the output folder.
2. esbuild builds `background.ts` (ESM) and `content/main.ts` (IIFE, as `content.js`) with `define: { __GHOST_HUNT_E2E__: 'false' }` (`'true'` for e2e; no code reads it unless the spike shows a code hook is needed, see "Testing the click").
3. Copies `node_modules/axe-core/axe.min.js`; writes `NOTICES.txt` with the licenses of axe-core (MPL-2.0, with the link to its source), the fonts (OFL-1.1) and `lucide-react` (ISC), and copies `LICENSE`.
4. Writes `manifest.json` from `manifest.ts` (release, or release plus `host_permissions: [E2E_HOST_PERMISSION]` and " (e2e)" in the name).
5. Release only: runs `checkReleaseBundle` on the output and exits non-zero on any problem; then writes `dist-ext.zip` with `node:zlib` (`deflateRawSync`, `crc32`; both exist in Node 22.23.4, checked 2026-12-03), entries sorted by path with a fixed timestamp, so two builds of the same tree give the same bytes. No new dependency.
6. Output: release to `dist-ext/` and `dist-ext.zip`; e2e to `node_modules/.cache/ext-e2e/` (already git-ignored, never zipped, never uploaded). `dist-ext/` and `dist-ext.zip` must be added to `.gitignore` by task 1, which needs the owner's go-ahead (ground rules).
7. Types for `chrome.*`: `@types/chrome` 0.3.9 (MIT, no install scripts, depends on `@types/har-format` 1.2.16, MIT, no install scripts; npm registry, 2026-12-03) as an exact-pinned dev dependency once the owner approves it; otherwise a hand-written `src/extension/chrome.d.ts` for the calls used.

### Testing the click
The `activeTab` Grant needs the user's click on the toolbar, and Playwright cannot click browser UI (unverified, to be confirmed by the spike, U2). Proposal, to be confirmed by the spike (S3):
- **Two builds.** The e2e build is the release build plus `host_permissions: ["http://127.0.0.1/*"]` (the test server's host only) and " (e2e)" in its name. No code differs. That permission stands in for the Grant on the test host only, so the panel can inject into the test page without a click (unverified, to be confirmed by the spike, U39). It does not reproduce the Grant's own limits (when it starts and ends, U3 to U7); the manual checks cover those.
- **The panel as a tab.** Tests open `chrome-extension://<id>/panel.html?tab=<tabId>` in a second page of the persistent context (U2), with `<tabId>` from `chrome.tabs.query({ url: 'http://127.0.0.1/*' })` run in the service worker (U39).
- **Fixtures without a server.** `context.route` serves fixture pages on `http://127.0.0.1:<port>/` with any headers (a strict CSP for S2), and cross-origin frames on `http://localhost:<port>/`, which is another origin and has no permission in the e2e build.
- **Closed shadow root.** Tests cannot query markers. They read the panel's marker count (Requirement 3.11, from the `overlay` message) and take screenshots of the test page.
- **Proof that the release has no hook.** `checkReleaseBundle` passes on `dist-ext/` and reports the host permission and the name on the e2e build (positive control, so the check can fail). Property 12.
- **A code hook only if needed.** If the spike finds a step that only code can stand in for, the code is compiled only when `__GHOST_HUNT_E2E__` is `'true'`, and the release check also searches for its marker.
- **Not covered by automation**: the real click and Grant, the shortcut, the real side panel container, its close event and downloads there (U3 to U7, U17, U18, U38). `docs/MANUAL_EXTENSION_CHECK.md` (task 7) lists these steps for a human.

### Live mode [STRETCH] (`content/live.ts`, `content/liveSchedule.ts`)
```ts
export interface LiveState { on: boolean; hidden: boolean; running: boolean; lastChangeAt: number | null; lastStartAt: number | null }
export type LiveStopReason = 'turnedOff' | 'pageReplaced' | 'panelClosed' | 'auditFailed';
export type LiveEvent =
  | { kind: 'turnOn'; at: number } | { kind: 'stop'; reason: LiveStopReason }
  | { kind: 'change'; at: number } | { kind: 'hidden' } | { kind: 'visible'; at: number }
  | { kind: 'auditStarted'; at: number } | { kind: 'auditEnded'; at: number; ok: boolean } | { kind: 'tick'; at: number };
export function liveStep(s: LiveState, e: LiveEvent): { state: LiveState; start: boolean; wakeAt: number | null; stopped: LiveStopReason | null };
```
`start` is true only when `on`, not `hidden`, not `running`, a change is pending, `at >= lastChangeAt + LIVE_DEBOUNCE_MS` and `at >= lastStartAt + LIVE_MIN_INTERVAL_MS`. `wakeAt` is the earliest time `start` could become true. `auditEnded` with `ok: false` stops with `auditFailed`. `live.ts` feeds it from a `MutationObserver` on the document (`subtree`, `childList`, `attributes`, `characterData`) that drops records inside the Overlay host (U20), `visibilitychange` (U21), `pagehide` and the port's disconnect (U17), and keeps one timer for `wakeAt`. Turning Live mode on audits once at once.

### Exorcism preview [STRETCH] (`content/preview.ts`, `panel/state/copyFix.ts`)
```ts
export function previewOnPage(doc: Document, ghost: Ghost, input?: UserInput): { changes: Change[]; skipped: string | null };
export function undoOnPage(doc: Document, changes: readonly Change[]): void;
export function copyFixText(ghost: Ghost, changes: readonly Change[]): string;
```
`previewOnPage` builds the item with spec 03's `planExorcism([ghost], document)` on the live document, resolves the element with `resolveSingle` (spec 03 Requirement 6.4) and runs the built recipe on it; `Change.selector` is the structural path. `undoOnPage` walks the changes backwards and sets each `before` value (`null` removes the attribute; a title change with `before: null` removes the added `<title>`). It restores the set of attribute names and values (Property 14), not their order, which can differ after an undo. Nothing is serialized, saved, submitted or sent. `copyFixText` is plain text, one line per Change, for example `main > p.price: set style to "color: #5c4033 !important" (was "font-weight: 600")`, with line breaks inside values replaced by spaces. The clipboard write happens in the panel (unverified, to be confirmed by the spike, U19).

### Copy fix prompt [STRETCH] (`fixPrompt.ts`, `panel/state/useCopyPrompt.ts`; added 2026-12-04)
```ts
export function fixPromptText(href: string, ghosts: readonly Ghost[], options?: { outOf?: number }): string;
export function severeGhosts(ghosts: readonly Ghost[]): { chosen: Ghost[]; total: number };
export function promptAddress(href: string): string;
```
- `promptAddress`: `reportTarget`'s name when the address parses with an origin, otherwise everything before the first `?` or `#`; one line, at most 300 characters.
- `fixPromptText`: a heading with the address in inline code; what the list is, and "It lists the first 10 of N" when `outOf` is larger; `FIX_PROMPT_DATA_NOTE`; per ghost (at most `FIX_PROMPT_MAX_GHOSTS`) a `##` heading with axe-core's help and the impact, then Problem (`guidanceFor().why`), WCAG (`wcagText`), Selector (inline code), HTML (a fenced `html` block), How to fix (`guidanceFor().how`) and the axe rule id and page; then `FIX_PROMPT_CLOSING`. Each field is cut to its own maximum with "…", control and bidi characters become spaces, and a fence or inline code span is one backtick longer than the longest run inside it, so page text cannot close it early. A section that would take the text past `FIX_PROMPT_MAX_CHARS` is left out with a line that says so.
- `severeGhosts`: critical, then serious, each in ghost order; the first 10 and the total.
- Panel: `PanelApp` passes `Ledger` two optional props (07-R4.1 allows optional props in `src/ui`): `beforeList` renders `SeverePromptControls` (the note, the button, the caption, its feedback), and `rowActions` adds `CopyPromptButton` to each `GhostRow` (through `GhostRow`'s optional `actions`), described by the row's heading as "Show on page" is. The address is the Report target's name. `useCopyPrompt` calls `navigator.clipboard.writeText` inside the click (U19), announces `COPIED_TEXT` on success, and keeps one outcome (audit, button, ok, text) so the button that copied shows it; a later copy wins over an earlier one still pending. No storage, no message to the page, no request.

### Before and after [STRETCH] (`sinceLastHaunt.ts`, `usePanelAudit`; added 2026-12-04)
```ts
export interface HauntMemory { target: string; ghosts: ReadonlyArray<Pick<Ghost, 'id' | 'ruleId' | 'target'>> }
export interface SinceLastHaunt { exorcised: { id: string; ruleId: string; selector: string }[]; newCount: number; stillCount: number }
export function sinceLastHaunt(previous: HauntMemory | null, current: HauntMemory): SinceLastHaunt | null;
export function sinceLastHauntText(since: SinceLastHaunt): string;   // "Since the last Haunt: 2 exorcised, 1 new, 5 still here"
```
- `usePanelAudit`'s controller keeps `memory: HauntMemory | null` in its closure. On an accepted result it computes `sinceLastHaunt(memory, hauntMemory(report.target.name, ghosts))`, puts it in the result as `since`, and replaces `memory`. A failure, a timeout or a page change does not touch it, so the next Haunt after a reload of the same page compares with the audit before the reload. Nothing is written to any storage or sent to the page.
- `sinceLastHaunt` is null when `previous` is null or its target differs; otherwise `diffGhosts(previous.ghosts, current.ghosts)` gives the three lists, and each fixed id gets its rule and selector (`targetText`) from `previous`.
- `PanelApp` renders `SinceLastHauntSection` between the Séance Table and the Ledger when `since` is not null: a region named "Since the last Haunt" with the sentence and, when there are any, a list "Exorcised since the last Haunt" of "<rule> on <selector>". It has its own React key, apart from the Ledger's.
- Requirement 13 (live mode polish, not built) would show the same counts after live audits.

### Constants (`src/core/constants.ts`)
`EXT_AUDIT_TIMEOUT_MS = 30_000`, `EXT_PING_WAIT_MS = 500` (axe-core's default, written out), `EXT_FRAME_WAIT_MS = 10_000` (axe-core's default is 60 s, longer than the whole timeout), `LIVE_DEBOUNCE_MS = 1_000` and `LIVE_MIN_INTERVAL_MS = 5_000` [STRETCH]; `OVERLAY_TAG = 'ghost-hunt-overlay'`, `PANEL_PORT_NAME = 'ghost-hunt-panel'`, `CONTENT_MESSAGE_SOURCE = 'ghost-hunt-content'`, `EXTENSION_PERMISSIONS`, `RESTRICTED_SCHEMES`, `RESTRICTED_STORES`, `OVERLAY_RING_COLORS = ['#FFFFFF', '#05070B']` (20.16:1 with each other), `OVERLAY_CHIP_COLORS = { fg: '#EEF0F3', bg: '#0C1118' }` (16.59:1); for Requirement 15 (added 2026-12-04, in `src/extension/constants.ts`): `OVERLAY_RING_PX = 2` (moved from `overlay.ts`), `OVERLAY_MARKER_GAP_PX = 2` and `OVERLAY_GLYPH_MIN_LINE_PX = 1.25`; for Requirement 16: `FIX_PROMPT_MAX_GHOSTS = 10` and `FIX_PROMPT_MAX_CHARS = 30_000`. The times are starting values, to be tuned with measurements on large pages. The colors equal the brand v2 tokens in `tokens.css` (`--focus`, `--bg-0`, `--text-primary` and `--surface-panel`; PR #16 made `--bg-0` darker, which kept Property 6 true); a unit test reads `tokens.css` and fails when they drift. (Changed on 2026-12-04 from `#0B0A12`, 19.69:1 and `#EDE9F7` on `#14121F`, 15.49:1: `docs/SPEC_CHANGES.md`.)

## Data Models
`PanelToContent`, `ContentToPanel`, `TabClass`, `OverlayModel`, `LiveState` and `BundleFile` above. Reports are spec 01's `Report`, unchanged; for a live page `target` is `{ name: 'https://example.com/shop/cart', width: 1366 }`.

README text proposed for Requirement 10.5 (checked by a human in task 8, U40):
1. Download `dist-ext.zip` from the latest GitHub release of this repository, or run `npm ci && npm run build:ext`.
2. Unzip it to a folder you keep.
3. Open `chrome://extensions` (in Edge, `edge://extensions`).
4. Turn on Developer mode.
5. Choose "Load unpacked" and pick the folder.
6. Pin A11y Ghost Hunt to the toolbar, open a page and click the ghost button (or press Alt+Shift+G).

## Correctness Properties
Each property is one fast-check test named `Property N: ...` (see `.kiro/steering/testing.md`), unless it says it is example-based. Generators are added to `tests/arbitraries.ts`: `axeLikeResults` (spec 01's `axeResults` plus extra keys, check data blobs and element placeholders), `pageUrl` (`fc.webUrl` with queries, fragments and user info, plus `file:`, `chrome:`, store and junk strings), `browserErrorMessage`, `liveEvents` (time-ordered event lists), and the existing `rgb`, `ghostList`, `markerGhostList`, `ledgerFilters`, `stageSize`, `exorcismScenario`.

### Property 1: The release manifest asks for exactly the allowed permissions
Example-based over the one release manifest, written as a property so a new key fails review: `permissions` as a set equals `EXTENSION_PERMISSIONS`; the manifest has no `host_permissions`, `optional_host_permissions`, `optional_permissions`, `content_scripts`, `web_accessible_resources`, `externally_connectable` or `content_security_policy`; and it holds no `http://` or `https://` URL.
**Validates: Requirements 1.1, 6.1, 10.2**

### Property 2: The payload carries only what the Report needs
*For any* axe-like results (with extra keys, element references and arbitrary check data), `toRunnerPayload` returns a payload that passes `RunnerPayloadSchema`, survives a JSON round trip unchanged, has no key outside the schema, has check `data` only on `color-contrast` checks and only with the four contrast fields, has check `message` only on incomplete results, and gives the same `mapResults` output as the full results would.
**Validates: Requirements 2.3, 6.2**

### Property 3: Only the panel's own port, with the current Run id, is heard
*For any* message, port and Run id, `acceptContentMessage` accepts if and only if the port is the panel's port, the Run id is non-empty and equal to the message's, the message passes the schema and every `helpUrl` of a result starts with `https:`; every other message (another port, a stale or missing Run id, a malformed body, a `javascript:` help link) is ignored.
**Validates: Requirements 2.4, 2.8**

### Property 4: Ghost ids agree between the page and the panel
*For any* axe-like results, the ids the Content script puts in its element map are exactly the ids of the ghosts `mapResults` gives for violation nodes that carry an element, so every marker and every "Show on page" request names a ghost the panel lists.
**Validates: Requirements 2.5, 3.6**

### Property 5: Markers follow layoutMarkers and the filters
*For any* ghosts, filters, page size and selection, `overlayModel` returns exactly `layoutMarkers(applyFilters(ghosts, filters), { scale: 1, stageWidth, stageHeight })` with its markers passed through `spreadMarkers` (which changes only their centers), at most `MAX_MARKERS` markers, none for a ghost without a page position, and a `selectedId` only when that ghost has a marker.
**Validates: Requirements 3.3, 3.8, 4.4**

### Property 6: Marker rings stay visible on any background
*For any* background color, at least one of the two ring colors has a contrast ratio of at least 3 with it; the two ring colors have a contrast ratio of at least 9 with each other; the chip text has at least 4.5 on the chip; and every overlay color equals its token in `tokens.css`.
**Validates: Requirements 3.4, 8.5**

### Property 7: The report target is origin plus path at a positive whole width
*For any* URL and width, `reportTarget` returns a name with no `?`, no `#` and no user name or password from the URL, equal to `origin + pathname` (or `file://` + `pathname` for `file:`), and a whole width of at least 1; it never throws.
**Validates: Requirements 5.2**

### Property 8: The privacy statement matches the manifest and the README
Example-based: the permission names in `PRIVACY_STATEMENT` equal the release manifest's `permissions`, each has a non-empty reason, and every line of the statement appears in the README's privacy section.
**Validates: Requirements 6.3, 6.4**

### Property 9: Restricted pages are never injected
*For any* string, `classifyTab` returns one of its four classes and never throws; every URL whose scheme is in `RESTRICTED_SCHEMES`, or whose host and path match `RESTRICTED_STORES`, is `restricted`; every scheme other than `http:`, `https:` and `file:` is `restricted`; and the panel's injection step is never called for a `restricted` tab.
**Validates: Requirements 7.1**

### Property 10: Every injection failure gets a plain message
*For any* error message and tab class, `classifyInjectionError` returns a known code and a non-empty text that names a next step, keeps at most 300 characters of the original message, and gives `FILE_ACCESS` for a `file` tab.
**Validates: Requirements 7.2, 7.3, 7.6**

### Property 11: The copy states the limits and claims no compliance
Example-based over the copy: `LIMITS` holds the limits of Requirement 9.1, the README's limits section holds every line of `LIMITS`, and no copy of the Extension (panel components, `privacyText.ts`, `limitsText.ts`) or of the README contains "is accessible", "complies", "passes WCAG" or "is certified".
**Validates: Requirements 9.1, 9.2**

### Property 12: The release build carries no e2e hook
Example-based over two real builds: `checkReleaseBundle` returns no problem for `dist-ext/`, and returns the host permission and the "(e2e)" name for the e2e build, so the check can fail.
**Validates: Requirements 10.2, 10.4**

### Property 13: Live audits respect the debounce, the interval, visibility and stops
[STRETCH property.] *For any* time-ordered list of live events, `liveStep` never starts an audit while off, hidden or running; starts two audits at least `LIVE_MIN_INTERVAL_MS` apart; starts each at least `LIVE_DEBOUNCE_MS` after the last change before it; starts none after a stop until `turnOn`; and, while on and visible with a change pending and no audit running, starts one at `wakeAt`.
**Validates: Requirements 11.2, 11.3, 11.4**

### Property 14: Undo restores every attribute a preview changed
[STRETCH property.] *For any* scenario (spec 03's `exorcismScenario` as the live document), `previewOnPage` followed by `undoOnPage` leaves every element with the same set of attribute names and values and the document with the same text and element count as before; a ghost whose selector does not resolve to one element changes nothing.
**Validates: Requirements 12.2, 12.3, 12.5**

### Property 15: Copy fix text names the element and both values
[STRETCH property.] *For any* ghost and Changes, `copyFixText` contains each Change's selector, attribute name and after value (line breaks replaced by spaces), contains no control character, and returns the same text when called twice.
**Validates: Requirements 12.4**

### Property 16: The live summary matches the diff
[STRETCH property.] *For any* two ghost lists and levels, the live summary text contains the sizes of `fixed`, `remaining` and `new` from `diffGhosts` and the text of `levelChangeText`.
**Validates: Requirements 13.1**

### Property 17: Markers do not overlap when the page has room
[STRETCH property.] *For any* markers from `layoutMarkers` and page size, `spreadMarkers` keeps the markers, their order and every field but the center; puts every center on a whole pixel; puts every ringed box that fits in the page inside it; gives the same result for equal input in new objects (so a second audit of the same page gives the same places); and, when the page has room, leaves at least `OVERLAY_MARKER_GAP_PX` between every two ringed boxes. "The page has room" means: for each marker, the whole-pixel centers that keep its box in the page outnumber the centers the earlier markers can block, `(outer_i + outer_j + 2 * gap - 1)^2` for each earlier marker j. That is a sufficient condition, and the property is also run on 60 to 120 ghosts on one spot of a big page, where it always holds.
**Validates: Requirements 15.2, 15.3, 15.4**

### Property 18: The fix prompt names the page without its query and stays under the cap
[STRETCH property.] *For any* page address (with queries, fragments and user info, other schemes and junk), ghosts (fields of any length and content, backtick runs included) and count chosen from, `fixPromptText` returns at most `FIX_PROMPT_MAX_CHARS` code units; the same text for equal input; text that ends with `FIX_PROMPT_CLOSING`; at most `FIX_PROMPT_MAX_GHOSTS` ghost sections; no control or bidi character and no lone surrogate; a first line holding `promptAddress(href)`, which is `reportTarget`'s name for an address with an origin; and none of the address's query or fragment.
**Validates: Requirements 16.1, 16.2, 16.4**

### Property 19: Since the last Haunt matches the diff of the same page
[STRETCH property.] *For any* earlier audit (or none) and current audit, each a target and a ghost list, `sinceLastHaunt` is null when there is no earlier audit or the targets differ; otherwise its exorcised ids are `diffGhosts`' fixed ids in order, each with the rule and selector of the earlier ghost, its new and still counts are the sizes of `new` and `remaining`, exorcised plus still is the number of distinct earlier ids and new plus still the number of distinct current ids, and `sinceLastHauntText` holds the three numbers.
**Validates: Requirements 17.2, 17.3**

## Error Handling
| Situation | Code | What the user sees | Behavior |
|---|---|---|---|
| Panel opened without a valid `?tab=` | n/a | "Open Ghost Hunt from its toolbar button." | Nothing runs |
| Restricted page | `RESTRICTED` | Requirement 7.1 text | No injection |
| `file:` page, injection fails | `FILE_ACCESS` | Requirement 7.2 text | Retry after the user changes the setting |
| Grant gone (navigated, or opened without a click) | `NO_GRANT` | "Ghost Hunt reads a page only after you click its button in that tab. Click the Ghost Hunt button in the toolbar to haunt this page." | Results cleared |
| Tab closed (when the panel reads the tab, or during injection) | `TAB_GONE` | "The tab was closed. Open a page and click the Ghost Hunt button in the toolbar." | Panel idle |
| Other injection failure | `UNKNOWN` | "Ghost Hunt could not run on this page." plus the browser's message | Retry offered |
| Frames could not be injected | n/a | "Some frames on this page could not be audited." | Audit of the top frame continues; `frame-tested` Shadows list the frames |
| Not an HTML document | `NOT_HTML` | "Ghost Hunt audits HTML pages only." | No audit |
| `axe.run` fails | `AXE_FAILED` | "The audit failed: <message>." plus "Try the audit again" | Ghosts and markers cleared |
| Haunt while an audit still runs in the page (the panel's button is disabled during its own audit, so this follows a timeout and "Try the audit again") | `BUSY` | "The page is still finishing the last audit. Try again in a moment." plus "Try the audit again" | Request dropped; the earlier audit's late result is ignored and draws no marker |
| No accepted result in `EXT_AUDIT_TIMEOUT_MS` | `TIMEOUT` | "The audit timed out after 30 s." plus "Try the audit again" | Late result ignored |
| Port disconnects (page replaced, reload) | n/a | Requirement 1.5 text | Results cleared |
| "Show on page" for a removed element | n/a | "This element is no longer on the page. Haunt again to refresh the list." | Row stays |
| Message from another port, stale Run id or bad schema | `IGNORED` | nothing | Dropped silently |
| [STRETCH] "Copy fix prompt" refused by the clipboard (07-R16.3) | n/a | "Copy failed. The browser did not let Ghost Hunt write to the clipboard. Select the prompt below and copy it by hand." with the prompt in a read-only text box | Nothing else changes; a later copy can work |
| [STRETCH] Clipboard write refused | n/a | "Copy failed. Select the fix text and copy it by hand." with the text shown | Text stays visible |
| [STRETCH] Preview target no longer unique | n/a | the spec 03 reason, for example "Selector matches 3 elements, so no automatic edit" | Nothing changed |
Errors are values (`Result`), never thrown across the pure modules. Error text goes to the panel's `role="alert"` region.

## Unverified browser behaviour
Nobody on this project has measured these in a browser yet. Each one is unverified, to be confirmed by the spike. "Spike" names the task 0 question that measures it; where the spike cannot (no automation for the toolbar, or out of its hour), the later check is named and the spike writes "not measured".

| Id | Claim the design relies on | Spike | Later check if the spike cannot |
|---|---|---|---|
| U1 | Playwright 1.65.1 loads an unpacked MV3 extension in a persistent Chromium context, headless included (possibly only with the full Chromium build, `channel: 'chromium'`) | S1 | none |
| U2 | Tests cannot open the real side panel (no toolbar click; `chrome.sidePanel.open()` without a user gesture fails), but `panel.html?tab=<id>` opened as a tab runs the same code | S1 | none |
| U3 | A toolbar click on an action without a popup fires `action.onClicked` and gives the `activeTab` Grant for the tab's page | S3 (not measured by automation) | Manual check M1 |
| U4 | `chrome.sidePanel.open({ tabId })` succeeds from `onClicked` right after a `setOptions` call that is not awaited, and needs Chrome 116 or later | not measured | M1 |
| U5 | `setOptions({ tabId, path, enabled })` accepts a query string in `path` and gives a panel for that tab only, hidden while another tab is shown | S1 (path only) | M2 |
| U6 | Under the Grant, the side panel page itself may call `chrome.scripting.executeScript` and `chrome.tabs.connect` on the tab, again and again on the same page | not measured | M1 |
| U7 | The Grant ends when the tab navigates to another page, so a new audit then needs a new click | not measured | M3 |
| U8 | `executeScript({ files })` runs the files in the Extension's isolated world, also on a page whose CSP forbids every script | S2 | none |
| U9 | Styles written with `style.setProperty` from the Content script are not blocked by the page's `style-src` | S2 | none |
| U10 | The page's own scripts cannot change the globals or DOM prototypes that axe-core uses in the isolated world | not measured | none (stated in design only) |
| U11 | The browser refuses scripting on the pages in Requirement 7.1 and on PDF files, and its messages tell these cases apart | S5 (extra) | M4 |
| U12 | axe-core in the top frame's isolated world reaches axe-core injected into a same-origin frame through `window.postMessage` | S4 | none |
| U13 | With the Grant, `allFrames: true` reaches same-origin frames and not cross-origin ones; whether one failing frame rejects the whole call | S4 (with the e2e host permission) | M1 |
| U14 | axe-core in the isolated world audits open shadow roots and cannot see into closed ones | S4 | none |
| U15 | A cross-origin frame without axe-core shows up as a `frame-tested` Shadow in this setup | S4 | none |
| U16 | A port from `chrome.tabs.connect(tabId, { frameId: 0 })` reaches the top frame's Content script, both ways, and no page script or other extension can post on it | S1 | none |
| U17 | The port disconnects in the Content script when the side panel closes and when the page is replaced | S7 (extra, panel page as a tab) | M2 |
| U18 | A Blob download through `<a download>` works from the side panel page | S6 (extra, panel page as a tab) | M2 |
| U19 | `navigator.clipboard.writeText` works in the side panel after a click, without the `clipboardWrite` permission | not measured | task 14 e2e, panel page as a tab (`docs/EXTENSION_LOG.md`); the real side panel: M2 |
| U20 | A `MutationObserver` in the isolated world sees the page's DOM changes | not measured | task 9 |
| U21 | `visibilitychange`, `document.visibilityState` and `pagehide` in the Content script follow the tab | not measured | task 9 |
| U22 | The aria-hidden host with a closed shadow root under `<html>` leaves Playwright's aria snapshot and axe-core's results unchanged | S2 (partly) | task 3 e2e |
| U23 | Page-relative rectangles put markers on their elements when the root element is not zoomed or transformed | not measured | task 3 e2e |
| U24 | Elements in the browser's top layer draw above the Overlay whatever its `z-index` | not measured | stated as a limit |
| U25 | With `preload: false`, an audit makes no network request | not measured | task 6 e2e (request recorder) |
| U26 | Extension messages hold the payload of a very large page | not measured | none (an error is shown if not) |
| U27 | The same build works in Microsoft Edge | not measured | M5 |
| U28 | A `file:` page can be scripted only after the user turns on "Allow access to file URLs" | not measured | M4 |
| U29 | The panel keeps working while the service worker is stopped, because the panel calls `chrome.scripting` and `chrome.tabs` itself | S1 (partly) | none |
| U30 | The default extension-page CSP lets the panel run its bundle, load its self-hosted fonts and use React's inline style attributes | S1 | none |
| U31 | `localStorage` works in the side panel page | S1 (partly) | none |
| U32 | `scrollIntoView` does not move keyboard focus | not measured | task 3 e2e |
| U33 | `matchMedia('(prefers-reduced-motion: reduce)')` in the panel and in the Content script follows the user's setting and Playwright's emulation | not measured | task 7 e2e |
| U34 | The panel can read the tab's URL with `chrome.tabs.get` under the Grant, without the `tabs` permission | not measured | M1 (fallback: classify by the injection error) |
| U35 | A page that loads its own copy of axe-core in its frames can answer the Extension's frame messages | not measured | none (stated in design only) |
| U36 | A capture-phase `scroll` listener on the document receives the scroll events of every scroll container | not measured | task 3 e2e |
| U37 | axe-core runs on the page's main thread, so a long audit can make the page slow to respond | not measured | none |
| U38 | The toolbar button is reachable by keyboard, and the `_execute_action` shortcut acts like a click, Grant included | not measured | M1 |
| U39 | The host permission `http://127.0.0.1/*` covers every port of that host and lets `chrome.tabs.query` return the test tab | S3 | none |
| U40 | The README's Load unpacked steps match the current Chrome and Edge extension pages | not measured | M5 |

## Testing Strategy
- **Property tests** (fast-check, default `numRuns` 200; 1000 for Properties 2 and 3, the trust and privacy boundary; `FC_NUM_RUNS` replaces every count as in spec 01): Properties 2 to 7, 9, 10 and, with their stretch code, 13 to 19. Properties 1, 8, 11 and 12 are example-based tests over real files.
- **Unit tests**: `reportTarget` cases (`http://user:pw@localhost:3000/a/b?x=1#y` gives `http://localhost:3000/a/b`), `classifyTab` table (each scheme and store, an IPv6 host, `about:blank`), the overlay colors against `tokens.css`, `PanelSeance` and the panel states rendered with `createRoot` and `act` as `tests/ui` does (no new testing library) and a fake port, the zip writer (entries, CRC, fixed timestamps, two builds byte-identical).
- **E2E** (`tests/e2e/extension/`, a Playwright project `extension` with a persistent context and the e2e build; the existing `chromium` project ignores the folder): the spike test; haunting a fixture (the Cursed Bakery demo served on `127.0.0.1`) gives `image-alt` and `color-contrast` ghosts in the panel; the page's aria snapshot is the same before and after the markers are drawn, and a second audit gives the same ids; "Show on page" scrolls without moving focus; a page that serves its content only with a session cookie set by the test is audited and the Extension makes no request (Requirement 1.6); the request recorder sees no request from the Extension during haunt, show, filter and download; strict-CSP, frames and shadow-root fixtures; restricted and not-HTML states; panel self-audit in four states; keyboard-only flow; reduced motion.
- **Manual** (`docs/MANUAL_EXTENSION_CHECK.md`, written by task 7, run and recorded by a human): M1 toolbar click and shortcut, Grant, panel opens, audit runs, URL shown; M2 tab switching, closing the panel removes the markers, a download from the real side panel; M3 navigation needs a new click; M4 `chrome://extensions`, the Web Store, a PDF, a `file:` page with and without file access; M5 Edge, and the README install steps as written. Plus the screen reader pass of Requirement 8.7.

| Requirement | Properties | Other checks |
|---|---|---|
| 1 Activation | 1 | e2e: no Overlay before a haunt; cookie-only page (1.6); M1 to M3 for 1.2 to 1.5 (not testable automatically: the real click) |
| 2 Audit | 2, 3, 4 | e2e: fixture ghosts, timeout with a stalled fake port, busy |
| 3 Overlay | 4, 5, 6 | e2e: aria snapshot, same ids, re-measure after scroll, show on page; M2 for 3.9 |
| 4 Side panel | 5 | e2e: Ledger rows equal `report.counts.total`, filters reach the markers, 320 px reflow |
| 5 Export | 7 | e2e: download, `parseReport`, file name |
| 6 Privacy | 1, 2, 8 | e2e: request recorder; README section test |
| 7 Failures | 9, 10 | e2e: restricted URL, strict CSP, not HTML; unit test of the panel with a fake port that answers `AXE_FAILED`; M4 |
| 8 Accessibility | 6 | e2e: panel axe in four states, keyboard-only flow, reduced motion; jsx-a11y; screen reader pass by a human (not testable automatically) |
| 9 Honest limits | 11 | not testable automatically: whether each limit is still true (spike results and M1 to M5 decide) |
| 10 Build | 1, 12 | CI: artifact uploaded; zip unit test; M5 for the README steps |
| 11 Live mode [STRETCH] | 13 | e2e: a fixture that adds an image without `alt` after load gets a new ghost within `LIVE_DEBOUNCE_MS` plus the audit time |
| 12 Preview [STRETCH] | 14, 15 | e2e: preview, undo, reload discards |
| 13 Live polish [STRETCH] | 16 | e2e: live summary text |
| 14 Backend [STRETCH] | none | not testable automatically: no backend exists; Property 1 and the request recorder keep the MVP free of one |
| 15 Markers you can tell apart [STRETCH] | 5, 17 | e2e (`markerShapes.spec.ts`): ten species give ten different glyph pictures at the minor size; a list of six small links and a row of five 10 px dots give markers that do not overlap, inside the page, in the same places on a second audit |
| 16 Copy fix prompt [STRETCH] | 18 | unit: the panel's buttons, "Copied", the refusal and its text box, with a fake clipboard; e2e (`copyPrompt.spec.ts`): both buttons, read back by pasting into another tab, no request; the refusal state; panel axe, 320 px, 200% text and keyboard-only flow include the copy controls |
| 17 Before and after [STRETCH] | 19 | unit: the panel's memory with a fake port (first Haunt, same page, a failure between, a page change, another page, no storage); e2e (`sinceLastHaunt.spec.ts`): a DOM changed between two Haunts, a reload, another page, the section's place above the Ledger, empty storage; panel axe and 320 px include the section |
