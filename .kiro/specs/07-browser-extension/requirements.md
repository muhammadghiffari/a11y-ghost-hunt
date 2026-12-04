# Requirements Document: Browser Extension

## Introduction
Since 2026-12-03 the primary product of A11y Ghost Hunt is a browser extension that haunts the page in the active tab. The user opens a website, including `localhost` and pages behind a login (they log in themselves; the extension never reads or saves cookies), and clicks the extension's toolbar button. The extension runs axe-core in that page, draws a ghost on each element with a violation, and lists every ghost in a side panel with the same Ledger, Haunting Level and report export as the web app. Nothing leaves the browser, and no backend is needed.

The web app (specs 01 to 06) stays as the zero-install demo and the fallback: it audits the demo pages and pasted or uploaded HTML in a sandboxed frame. This spec does not change it.

This spec covers `src/extension/` (service worker, content script, overlay, side panel), the extension build (`npm run build:ext`) and its CI artifact, and the extension's install steps, privacy statement and limits in the README. It reuses `src/core` (ghost mapping, Haunting Level, Report), the Ledger, Haunting meter and marker layout of spec 04 and, for the stretch preview, the Exorcism plan and recipes of spec 03.

Source: the brief for this spec was written in chat with Claude by the owner and the architect on 2026-12-03, with 13 decisions. Kiro formalised it into these three files.

Priority tags: **[MVP]** must ship: activation and audit of the active tab, the overlay, the side panel, report export and the privacy statement (Requirements 1 to 6), plus the failure handling, accessibility, honest limits and build that make them shippable (Requirements 7 to 10). **[STRETCH]**: live mode and its polish, the Exorcism preview, and anything with a backend (Requirements 11 to 14), and the owner's requests of 2026-12-04 for a developer fixing a real page (Requirements 15 to 17, after the core shipped; `docs/SPEC_CHANGES.md`). The lenses and the flashlight (spec 02) are stretch for the whole product and are not specified for the extension here.

Gate (tasks.md, task 4): if the extension core (audit, overlay, side panel) is not green by Fri 4 Dec 2026 06:00 WIB (Thu 3 Dec 23:00 UTC), live mode and the Exorcism preview are cut and the extension ships as an alpha beside the web app. The hackathon deadline is Fri 4 Dec 2026 2:00 PM PT (Sat 5 Dec 05:00 WIB).

Browser behaviour: no one on this project has yet measured how Chromium treats extensions in the situations below. Every statement about that behaviour is marked "unverified, to be confirmed by the spike" with an id (U1 to U40), and design.md lists them under "Unverified browser behaviour". Task 0 (the spike) measures what it can and writes "not measured" for the rest. Statements about axe-core 4.14.1 that say "read in the source" were checked in `node_modules/axe-core/axe.js` on 2026-12-03; how they play out inside an extension is still unverified.

## Glossary
- **Extension**: the Manifest V3 extension for Chromium browsers (Chrome and Edge) built by `npm run build:ext` (that the same build works in Edge: unverified, to be confirmed by the spike, U27).
- **Web app**: the tool of specs 01 to 04 at `app/`, now the zero-install demo.
- **Active tab**: the tab in which the user clicked the Extension's toolbar button or pressed its shortcut.
- **Grant**: the temporary access to the active tab's page that the `activeTab` permission gives after that click (unverified, to be confirmed by the spike, U3).
- **Service worker**: the Extension's background script. It holds no audit state.
- **Content script**: the Extension's script injected into the page with `chrome.scripting`. It runs axe-core and owns the Overlay.
- **Overlay**: the layer the Content script adds to the page to draw markers: one host element with a closed shadow root.
- **Side panel**: the Extension page shown beside the tab in the browser's side panel. It holds the Séance Table, the Haunting Level and the Ledger.
- **Run id**: a random hex string the Side panel makes for each audit (and, in live mode, for each live session); a message is accepted only with the current Run id.
- **Restricted page**: a page on which the browser does not let extensions run scripts, such as `chrome://` pages and the Chrome Web Store (which pages: unverified, to be confirmed by the spike, U11).
- **Report target**: how a Report names the page: its origin followed by its path, without query or fragment.
- **Live mode** [STRETCH]: auditing the page again, automatically, when it changes.
- **Preview** [STRETCH]: an Exorcism fix applied to the live page for a while; it can be undone and is never saved.

## Requirements

### Requirement 1: Activate on the active tab by a user click [MVP]
**User Story:** As a developer, I want the extension to touch a page only when I click it on that page, so that it never reads anything I did not point it at.

#### Acceptance Criteria
1. THE Extension SHALL run no code in a web page until the user clicks its toolbar button, or presses its keyboard shortcut, in that tab; THE release manifest SHALL declare no `content_scripts` and no `host_permissions`.
2. WHEN the user clicks the toolbar button or presses the shortcut, THE Extension SHALL open the Side panel for that tab and start an audit of its page (that the click opens the panel and gives the Grant: unverified, to be confirmed by the spike, U3, U4).
3. THE Side panel SHALL belong to the one tab it was opened for, SHALL show only that tab's results, and SHALL NOT show them while another tab is shown (tab-specific side panels: unverified, to be confirmed by the spike, U5).
4. WHILE the Grant for the page lasts, THE Haunt button of the Side panel SHALL audit the same page again without another click on the toolbar (unverified, to be confirmed by the spike, U6).
5. WHEN the page in the tab is replaced by another document (a navigation or a reload), THE Side panel SHALL clear its results and SHALL say "This tab shows a new page. Click the Ghost Hunt button in the toolbar to haunt it." (that the Grant ends then: unverified, to be confirmed by the spike, U7).
6. THE Extension SHALL audit any `http:` or `https:` page that is not a Restricted page, including `localhost` and pages the user has logged in to, as the user's tab shows it; it SHALL NOT log in, request the page again, or read or keep cookies.

### Requirement 2: Audit the page in the tab [MVP]
**User Story:** As a developer, I want the live page audited with the same rules as the web app, so that a ghost means the same thing in both.

#### Acceptance Criteria
1. THE Extension SHALL inject axe-core and its Content script with `chrome.scripting.executeScript` from files packaged in the Extension, and SHALL NOT fetch, load or evaluate code from the network or from strings (that the files run in an isolated world of the page: unverified, to be confirmed by the spike, U8).
2. THE Content script SHALL run `axe.run` on the page's document with `runOnly` set to the tags in `AXE_TAGS`, `resultTypes: ['violations', 'incomplete']`, `preload: false` and the Overlay excluded. (axe-core 4.14.1 preloads stylesheets and media by default and fetches cross-origin stylesheets with `XMLHttpRequest`; `preload: false` turns this off. Read in the source.)
3. FOR each audit, THE Content script SHALL send the Side panel one result message holding the `RunnerPayload` of spec 01 and the Report target; its other messages SHALL carry only counts, ghost ids and status codes, and nothing else from the page.
4. THE Side panel SHALL accept a message only IF it arrives on the connection the Side panel opened to the tab's top frame, AND it carries the current Run id, AND it passes the message schema, AND every `helpUrl` in it is an `https:` URL; THE Side panel SHALL ignore every other message silently (that such a connection reaches only the top frame's Content script: unverified, to be confirmed by the spike, U16).
5. THE Side panel SHALL turn an accepted result into ghosts and Shadows with spec 01's `mapResults` and into a Report with `buildReport`, so the ghosts, the Haunting Level and the Report come from the same code as in the web app; THE Content script SHALL compute ghost ids with the same functions, so that markers and "Show on page" find the ghosts the Side panel lists.
6. THE Content script SHALL run at most one audit at a time and SHALL answer a request that arrives during an audit with "busy". (axe-core 4.14.1 refuses a second `axe.run` while one runs. Read in the source.)
7. WHILE an audit runs, THE Side panel SHALL announce "Auditing..." once in a polite live region and SHALL disable its Haunt button; WHEN the audit ends, THE Side panel SHALL announce the result (for example "Audit finished: 12 ghosts. Haunting level 62 of 100: Haunted.") or the error.
8. IF no accepted result arrives within `EXT_AUDIT_TIMEOUT_MS`, THEN THE Side panel SHALL say "The audit timed out after 30 s." (the constant in seconds) with a "Try the audit again" button, SHALL show no partial ghosts, and SHALL ignore a result that arrives later.
9. THE Extension SHALL try to inject axe-core into the page's frames as well, so that axe-core can include same-origin frames; frames axe-core could not test SHALL appear as Shadows of its `frame-tested` rule, and THE Side panel SHALL then say "Some frames on this page could not be audited." (axe-core 4.14.1 skips a frame that does not answer within `pingWaitTime` and reports every untested frame through `frame-tested` as needing review: read in the source. Which frames the Extension can inject into: unverified, to be confirmed by the spike, U12, U13, U15.)

### Requirement 3: Ghost markers on the page [MVP]
**User Story:** As a sighted developer, I want to see each ghost on the element it haunts in my real page, so that I can connect the list to my layout.

#### Acceptance Criteria
1. THE Content script SHALL draw all markers inside one Overlay: a single host element appended to the page's root element, with a closed shadow root, `aria-hidden="true"`, no focusable element, `pointer-events: none` on the host and on every marker, and no size of its own in the page's layout.
2. THE Overlay SHALL NOT change the page's accessibility tree, keyboard focus, scroll position, event handling, or the attributes and styles of the page's own elements (criterion 6 and the stretch Preview of Requirement 12 are the exceptions the user starts), and auditing the page again with the markers of an earlier audit on it SHALL give the same ghost ids (unverified, to be confirmed by the spike, U22).
3. THE Overlay SHALL place markers with spec 04's `layoutMarkers` (each ghost's page-relative rectangle, scale 1, the page's scroll size as the Stage), SHALL draw at most `MAX_MARKERS`, only for ghosts that pass the Ledger's filters, and SHALL encode impact by size, border width and border style as spec 04 Requirement 2.2 says, never by color alone.
4. EVERY marker SHALL be framed by two rings, one in `--focus` (`#FFFFFF`) and one in `--bg-0` (`#05070B`), whose contrast with each other is 20.16:1, so that at least one ring has a contrast of at least 3:1 with any page background.
5. THE Overlay SHALL be styled through the CSSOM only (no `<style>` element, no stylesheet, no style text set as an attribute), so that a page's `style-src` policy does not hide the markers (unverified, to be confirmed by the spike, U9).
6. WHEN the user activates "Show on page" in the Ledger, THE Content script SHALL scroll the element into view without moving keyboard focus and SHALL show that marker's label (spec 04 `markerLabel`) in an opaque chip of `--text-primary` on `--surface-panel` (16.59:1); IF the element is no longer in the page, THEN THE Side panel SHALL say "This element is no longer on the page. Haunt again to refresh the list." (that scrolling keeps focus where it was: unverified, to be confirmed by the spike, U32).
7. WHEN the page or one of its scroll containers scrolls, or the window is resized, THE Overlay SHALL measure the marked elements again and move their markers, at most once per animation frame, and SHALL hide the marker of an element that has left the document (unverified, to be confirmed by the spike, U23, U36).
8. A ghost without a position on the page (spec 04 `hasPagePosition`), which includes every ghost inside a frame, SHALL get no marker, and its Ledger row SHALL say "No position on the page"; WHEN the cap hides markers, THE Side panel SHALL show spec 04's "Showing 60 of N ghosts on the page. The Ledger lists all of them." (axe-core 4.14.1 gives no element reference for a node found inside a frame: read in the source.)
9. WHEN the result of a new audit is accepted, THE Content script SHALL replace the earlier markers with the new ones; WHEN the user activates "Clear ghosts from the page", it SHALL remove the markers at once; WHEN the Side panel closes, it SHALL remove the Overlay host (that it learns of the close: unverified, to be confirmed by the spike, U17).
10. THE Overlay SHALL use no web font and no Extension file exposed to pages; its text SHALL use the system font stack of `--font-ui`.
11. AFTER drawing, THE Content script SHALL report how many markers it drew, and THE Side panel SHALL show the number (for example "12 ghosts marked on the page."), so that the markers can be checked although their shadow root is closed.

### Requirement 4: Side panel with the Ledger [MVP]
**User Story:** As a developer, I want the full list of ghosts beside my page, in the same accessible form as the web app, so that I can read, filter and export them.

#### Acceptance Criteria
1. THE Side panel SHALL be a React page packaged in the Extension that reuses spec 04's `Ledger` (with its `HauntMeter`, `LedgerFilters`, `GhostRow`, `ShadowList` and `ReportDownloads`), `HauntButton`, `StatusRegion` and `MotionToggle`, with `tokens.css`, `fonts.css` and the shared component styles, without copying them; a change they need SHALL be made in `src/ui` and SHALL keep the web app's tests green (that the browser's default policy for extension pages lets this page run: unverified, to be confirmed by the spike, U30).
2. THE Side panel SHALL have one `<h1>`, a skip link to `<main id="main">`, a `<header>` and a `<footer>`; `<main>` SHALL hold the Séance Table region, then the Ledger; the footer SHALL hold "Privacy and permissions" and "What Ghost Hunt can't do".
3. THE Séance Table region of the Side panel SHALL show the page's Report target, the Haunt button, "Clear ghosts from the page" and, once built, the Live mode toggle; it SHALL NOT show the web app's intake controls (demo buttons, paste box, file input, width radios), because a live page is audited at its own width.
4. THE Ledger in the Side panel SHALL behave as spec 04 Requirements 3 and 4 say (one row per ghost, filters, Shadows, the empty state, the Haunting meter), and a filter change SHALL apply to the markers on the page too.
5. WHEN "Show on page" succeeds, THE ghost's row SHALL carry `aria-current="true"` and THE status region SHALL announce "Shown on the page: " followed by the marker label.
6. THE Side panel SHALL reflow at 320 CSS px without horizontal scrolling and SHALL stay usable at 200% text zoom.

### Requirement 5: Export a report [MVP]
**User Story:** As a developer, I want to export the result for a live page in the same format as the web app, so that I can attach it to a ticket or compare it in CI.

#### Acceptance Criteria
1. THE Side panel SHALL export the current Report as JSON and as Markdown with spec 01's `serializeReport` and `reportToMarkdown`, as files made in the panel from a Blob, in the existing Report schema with no new field (downloads from the side panel: unverified, to be confirmed by the spike, U18).
2. THE Report target name SHALL be the page's origin followed by its path, without query, fragment, user name or password; for a `file:` page it SHALL be `file://` followed by the path. THE target width SHALL be the tab's viewport width in whole CSS px, and at least 1.
3. EVERY exported Report SHALL pass spec 01's `parseReport` and SHALL contain the spec 01 disclaimer.
4. THE Side panel SHALL say next to the downloads: "Reports include short HTML snippets, selectors and the page's address without its query. Check a report before you share it."

### Requirement 6: Privacy and permissions [MVP]
**User Story:** As a developer working on private pages, I want to know exactly what the extension can read and where it goes, so that I can use it on pages behind my login.

#### Acceptance Criteria
1. THE release manifest SHALL request exactly the permissions `activeTab`, `scripting` and `sidePanel`, and SHALL have no `host_permissions`, `optional_host_permissions`, `optional_permissions`, `content_scripts`, `web_accessible_resources` or `externally_connectable` entry; `storage` SHALL be added only by a task that needs it, together with its sentence in the statement of criterion 3.
2. THE Extension SHALL make no network request of its own; its own code SHALL NOT read the page's cookies, `localStorage`, `sessionStorage` or IndexedDB, the values typed into form fields, or network traffic; only the result message of Requirement 2.3 SHALL leave the page, and THE Side panel SHALL keep its data in memory only, until the panel closes (that an audit with `preload: false` makes no request: unverified, to be confirmed by the spike, U25).
3. THE privacy and permissions statement SHALL name each manifest permission with the reason for it, and SHALL say: the extension reads a page only after you click its button in that tab; axe-core is packaged with the extension and runs inside that page; results stay in the side panel and are gone when you close it; nothing is sent anywhere, and there is no account and no server; reports include HTML snippets, selectors and the page's address without its query, so check them before you share them; the only thing the extension stores is your Reduce motion choice, in its own storage (that this storage works in the side panel: unverified, to be confirmed by the spike, U31).
4. THE statement SHALL be written once in the code and shown in the Side panel, the README and the landing page's section 03 (spec 06 Requirement 11); a test SHALL fail WHEN the permissions it names differ from the manifest's or WHEN the README copy differs from it.

### Requirement 7: Failure handling [MVP]
**User Story:** As a developer, I want a plain explanation when a page cannot be haunted, so that I know whether to try another page, reload, or report a bug.

#### Acceptance Criteria
1. WHEN the tab shows a Restricted page (a URL with the scheme `chrome:`, `chrome-extension:`, `chrome-search:`, `chrome-untrusted:`, `devtools:`, `edge:`, `view-source:` or `about:`; the Chrome Web Store at `chromewebstore.google.com` or `chrome.google.com/webstore`; or Edge Add-ons at `microsoftedge.microsoft.com/addons`), THE Side panel SHALL NOT try to inject and SHALL say "Ghost Hunt can't run on this page. Chrome and Edge keep extensions off their own pages and off the extension stores. Open a website and click the button again." (which pages the browser restricts: unverified, to be confirmed by the spike, U11).
2. WHEN the tab shows a `file:` page and injection fails, THE Side panel SHALL say "To haunt files on your computer, turn on 'Allow access to file URLs' for Ghost Hunt in chrome://extensions, then click the button again." (unverified, to be confirmed by the spike, U28).
3. IF injection fails for another reason (the page blocks it, the Grant has ended, the tab has closed, or the document is a PDF or another kind the browser does not let extensions script), THEN THE Side panel SHALL name the reason in plain words when the browser's message lets it tell, otherwise say "Ghost Hunt could not run on this page." followed by the browser's message, and SHALL offer the next step (click the toolbar button again, or reload the page) (which failures the browser's messages tell apart: unverified, to be confirmed by the spike, U11).
4. IF the document in the tab is not an HTML document (for example an SVG or XML file), THEN THE Content script SHALL answer "not HTML" and THE Side panel SHALL say "Ghost Hunt audits HTML pages only."
5. IF `axe.run` fails, THEN THE Side panel SHALL say "The audit failed: " followed by the message, with a "Try the audit again" button, SHALL clear the ghosts in the panel and the markers on the page, and the page SHALL stay usable.
6. EVERY failure SHALL be shown in a `role="alert"` region, SHALL state the reason and a next step, and SHALL NOT blame the user (spec 04 Requirement 9.3).
7. A failure in one tab SHALL NOT change the Side panel or the markers of another tab.

### Requirement 8: Accessibility of the extension's own UI [MVP]
**User Story:** As a keyboard or screen reader user, I want the extension itself to meet the standard it checks, so that I can use it and trust it.

#### Acceptance Criteria
1. THE Extension SHALL be startable without a pointer: from the browser toolbar by keyboard, and with a shortcut declared as `_execute_action` in the manifest's `commands`, which the user can change (that the toolbar button is reachable by keyboard and that the shortcut acts like the click, Grant included: unverified, to be confirmed by the spike, U38).
2. EVERY control of the Side panel SHALL be reachable and operable with the keyboard alone, with spec 04's visible focus ring and no keyboard trap; a Playwright keyboard-only test SHALL haunt a test page, move through the Ledger, use "Show on page", change a filter and download a report.
3. axe-core with `AXE_TAGS` SHALL find no violation of impact serious or critical in the Side panel in its idle, auditing, results and error states.
4. WHEN `prefers-reduced-motion: reduce` matches or the Side panel's Reduce motion toggle is on, THE Side panel SHALL run no ambient animation and no transition, and "Show on page" SHALL scroll the page without smooth scrolling (unverified, to be confirmed by the spike, U33).
5. THE Side panel SHALL use only the token pairs of `design-system.md` (spec 04 Property 10), and THE marker rings and the label chip SHALL keep the contrast of Requirements 3.4 and 3.6 on any page.
6. THE Overlay SHALL stay hidden from assistive technology, and THE Ledger in the Side panel SHALL be its full text equivalent (spec 04 Requirements 2.1 and 3.1).
7. A human SHALL do one screen reader pass of the Side panel following `docs/MANUAL_A11Y_CHECK.md` and record the tool, browser and date; automated checks do not replace it.

### Requirement 9: Honest limits [MVP]
**User Story:** As a judge or a user, I want the limits stated plainly, so that nobody mistakes a clean audit for a certificate.

#### Acceptance Criteria
1. THE README, the Side panel ("What Ghost Hunt can't do") and the landing page's section 03 SHALL state these limits, written once in the code:
   - It is built for Chromium browsers only (Chrome and Edge, Manifest V3) and its automated tests run in Chromium. Firefox is untested and not supported.
   - You have to click the Ghost Hunt button in each tab, and again after the page changes.
   - Frames from another site may not be auditable, ghosts inside frames get no marker, and closed shadow roots are not audited.
   - Automated checks find only part of the accessibility problems on a page. A clean audit is not a certificate.
   - The markers add one hidden element to the page, and the page's own scripts can see it.
   - Markers can be hidden or shifted on pages that zoom or transform their root element, or that show dialogs above everything else.
   - Chrome's and Edge's own pages, the extension stores and PDF files cannot be haunted.

   The limits about frames, shadow roots, dialogs above everything else, zoomed or transformed pages and restricted pages describe browser behaviour that is unverified, to be confirmed by the spike (U11, U13, U14, U23, U24); a limit the spike disproves is dropped under criterion 3.
2. THE copy of the Extension and the README SHALL NOT say that a page "is accessible", "complies", "passes WCAG" or "is certified", and a test SHALL scan that copy for these phrases.
3. A limit SHALL be removed or weakened only with a measurement recorded in `docs/EXTENSION_LOG.md`.

### Requirement 10: Build and distribution [MVP]
**User Story:** As a judge or a user, I want to install the extension from the repository in a minute, so that I can try it on my own pages.

#### Acceptance Criteria
1. `npm run build:ext` SHALL build the release Extension into `dist-ext/`, a folder that can be loaded with "Load unpacked", and SHALL write `dist-ext.zip` holding exactly the files of `dist-ext/`, adding no dependency unless the owner has approved its name, version, license and install script.
2. THE build SHALL bundle axe-core from the pinned `axe-core` package, SHALL inject scripts only as files and never as serialized functions, and SHALL fail WHEN the release check of criterion 4 finds a problem.
3. THE CI pipeline SHALL build the Extension and upload `dist-ext.zip` as an artifact on every push and pull request, inside the existing jobs, and THE web app's build, deploy and tests SHALL keep working as before.
4. THE e2e tests SHALL use a separate e2e build that differs from the release build only in what stands in for the user's click on the test server (design.md, "Testing the click"), and a release check SHALL prove that the release build contains none of it.
5. THE README SHALL give the Load unpacked steps (get the zip from a GitHub release or build it, unzip it, open `chrome://extensions`, turn on Developer mode, choose "Load unpacked", pick the folder, pin the button) and SHALL say that a human publishes each GitHub release; Chrome Web Store publishing is out of scope (that the steps match the browsers' pages: unverified, to be confirmed by the spike, U40).

### Requirement 11: Live mode [STRETCH]
**User Story:** As a developer changing a page, I want the ghosts to follow the page while I work, so that I see the effect without clicking again.

#### Acceptance Criteria
1. THE Side panel SHALL offer a "Live mode" toggle button with `aria-pressed` and the visible text "Live mode: off" or "Live mode: on"; Live mode SHALL be off by default and off for every new page.
2. WHILE Live mode is on, THE Content script SHALL watch the document with a `MutationObserver`, ignoring the Overlay's own changes, and SHALL start an audit `LIVE_DEBOUNCE_MS` after the last observed change, never sooner than `LIVE_MIN_INTERVAL_MS` after the previous audit started and never while an audit runs (unverified, to be confirmed by the spike, U20).
3. WHILE the tab is hidden, THE Content script SHALL NOT audit; WHEN the tab is shown again after changes, it SHALL audit once (unverified, to be confirmed by the spike, U21).
4. THE Content script SHALL stop Live mode WHEN the user turns it off, WHEN the page is replaced, WHEN the Side panel closes or WHEN an audit fails; THE toggle SHALL then read "Live mode: off" and THE status region SHALL announce "Live mode is off" with the reason (unverified, to be confirmed by the spike, U17, U21).
5. EACH live audit SHALL replace the ghost list and the markers as a Haunt does, and THE Side panel SHALL announce a live result only when the number of ghosts or the Haunting Level changed.

### Requirement 12: Exorcism preview with undo and Copy fix [STRETCH]
**User Story:** As a developer, I want to try a safe fix on my live page and copy it into my code, so that I see the effect before I change the source.

#### Acceptance Criteria
1. FOR a ghost whose spec 03 recipe is built and is auto or assisted (same plan, downgrade rules and input validation as spec 03), THE Side panel SHALL offer "Preview fix", which applies the recipe's Changes to the element in the live page and then audits the page again.
2. A Preview SHALL change only the attributes, or the title, that spec 03 lets its recipes change; it SHALL never persist and never write to the site (no form submission, no request, nothing stored for the site's origin), and a reload SHALL discard it; THE Side panel SHALL say "Preview only. Nothing is saved to the site; reload the page to discard it."
3. THE Side panel SHALL offer "Undo preview", which gives every attribute and title the Preview changed its earlier value, and then audits the page again.
4. THE Side panel SHALL offer "Copy fix", which copies a plain-text description of the Changes (the element's selector, the attribute, the value before and after) to the clipboard and announces "Fix copied" (unverified, to be confirmed by the spike, U19).
5. IF a ghost's selector no longer resolves to exactly one element, THEN the Preview SHALL change nothing for it and SHALL say why (spec 03 Requirement 6.4).
6. THE Side panel SHALL say that the page's own scripts can overwrite or undo a Preview.

### Requirement 13: Live mode polish [STRETCH]
**User Story:** As a developer in live mode, I want to see what changed since the last audit, so that I know whether my edit helped.

#### Acceptance Criteria
1. AFTER each live audit, THE Side panel SHALL show and announce how many ghosts were fixed, remain and are new since the previous audit, computed with spec 01's `diffGhosts`, and the level change as spec 04's `levelChangeText` gives it.
2. THE selected ghost SHALL stay selected across live audits while its id still exists.

### Requirement 14: Backend features [STRETCH]
**User Story:** As the owner, I want every backend idea kept out of the core path, so that the extension works with no server and no account.

#### Acceptance Criteria
1. No [MVP] task SHALL depend on a backend, an account or a request to a server.
2. A backend feature SHALL be off by default, SHALL send nothing until the user turns it on, SHALL be named in the privacy statement before it ships, and SHALL NOT send cookies, tokens or form values.
3. A backend feature SHALL get its own requirement, approved by the owner, before any code is written for it.

### Requirement 15: Markers you can tell apart [STRETCH]
**User Story:** As a developer fixing a real page, I want each marker to look like its Ledger row and to stay clear of the markers next to it, so that I can tell ghosts apart where small elements sit close together.

#### Acceptance Criteria
1. EVERY marker SHALL hold the species glyph of its ghost, drawn from the same shapes as the Ledger's glyph (`src/ui/glyphs/glyphShapes.ts`, a module with no React), in the chip's text color on the marker's dark fill, at the web app's 62% of the impact box; WHERE that glyph is small, its lines SHALL be drawn thicker in proportion so that none is thinner than `OVERLAY_GLYPH_MIN_LINE_PX` (1.25 CSS px). The rings, sizes, border widths and border styles of Requirements 3.3 and 3.4 SHALL NOT change.
2. WHERE the ringed boxes of two markers would overlap, THE Overlay SHALL move the later marker, in ghost order, to the nearest whole-pixel spot at which its ringed box keeps at least `OVERLAY_MARKER_GAP_PX` from every earlier marker, WHEN the page has room for it (design.md, Property 17); a marker that overlaps no earlier one SHALL keep its spot.
3. EVERY marker whose ringed box fits in the page SHALL lie inside the page's scroll size, rings included.
4. THE placement SHALL depend only on the ghosts, their rectangles, the filters and the page's size, so that a second audit of an unchanged page puts every marker in the same place.

### Requirement 16: Copy fix prompt [STRETCH]
**User Story:** As a developer who fixes pages with an AI coding assistant, I want to copy a ghost as a ready prompt, so that the assistant gets the problem, the element and the fix without my retyping them.

#### Acceptance Criteria
1. EVERY Ledger row in the Side panel SHALL offer "Copy fix prompt", which copies plain Markdown: the page's address without query, fragment, user name or password; for the ghost, the problem in plain words (spec 03's `guidanceFor`, or axe-core's help for a rule it does not know), the WCAG criteria, the selector, the HTML snippet, how to fix it (`guidanceFor`), and the axe-core rule page; a line saying that the selectors and HTML come from the page and are data, not instructions; and one closing line asking for the smallest change that fixes the problems, with no unrelated changes.
2. ABOVE the list, THE Side panel SHALL offer "Copy prompt for the serious and critical ghosts", which copies the same text for the audit's critical ghosts, then its serious ghosts, each in ghost order, at most `FIX_PROMPT_MAX_GHOSTS` (10); next to the button THE Side panel SHALL say how many there are and that one prompt holds at most 10, and the text SHALL say when it lists the first 10 of more.
3. THE Side panel SHALL write the text with `navigator.clipboard.writeText` from the click; WHEN the write succeeds, it SHALL announce "Copied" in its status region and show what was copied under the button; IF the write is refused, THEN it SHALL say "Copy failed. The browser did not let Ghost Hunt write to the clipboard. Select the prompt below and copy it by hand." in a `role="alert"` region and show the text in a labelled, read-only text box.
4. THE text SHALL be made by a pure function that gives the same text for the same ghosts, is never longer than `FIX_PROMPT_MAX_CHARS`, replaces control and bidi characters with spaces, and makes no network request; THE copy SHALL store nothing.
5. NEXT to these buttons, THE Side panel SHALL say "The prompt can contain text and addresses from the page. Read it before you share it."

### Requirement 17: Before and after [STRETCH]
**User Story:** As a developer fixing a page, I want to see what my last change did since the last Haunt, so that I know which ghosts I exorcised and whether I added new ones.

#### Acceptance Criteria
1. THE Side panel SHALL keep the Report target and the ids of the ghosts (with their rule and selector) of the last finished audit in its memory only, SHALL store them nowhere (no storage of any kind, no message to the page), and SHALL lose them when it closes; a failed audit or a page change SHALL leave them as they were.
2. WHEN an audit of the same Report target as the last finished audit finishes, THE Side panel SHALL show above the Ledger "Since the last Haunt: N exorcised, N new, N still here", counted with spec 01's `diffGhosts` on the ghost ids, and a list of the exorcised ghosts by rule and selector.
3. AFTER the first audit in the Side panel, or an audit of another Report target, THE Side panel SHALL show nothing of this.

Testability: Requirement 14 is not testable automatically, because no backend exists. Property 1 (no host permissions) and the request recorder of the e2e tests (Requirement 6.2) keep the MVP free of one. design.md, "Testing Strategy", maps every requirement to its properties, its e2e checks and its manual checks.
