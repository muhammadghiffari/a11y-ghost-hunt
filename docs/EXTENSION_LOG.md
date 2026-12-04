# Extension log (spec 07)

Measurements, proposals and decisions for the browser extension. Spec 07 (`.kiro/specs/07-browser-extension/`) stays the source of truth; nothing here changes it. A limit in Requirement 9.1 may be removed or weakened only with a measurement recorded here (07-R9.3).

## Spike results (task 0)

Run on Thu 3 Dec 2026, 23:00 to 23:22 UTC (Fri 4 Dec, 06:00 to 06:22 WIB), branch `feat/ext-skeleton`, by Kiro in the cloud sandbox.

- Command: `npx playwright test tests/e2e/extension/spike.spec.ts` (10 tests, all passed, 18.5 s). Each test prints what it measured on a line that starts with `[spike Sn]`; the values below are copied from those lines.
- Browser: Chrome for Testing 159.0.8154.6 (Playwright 1.65.1, `chromium` revision 1255), headless, launched with `chromium.launchPersistentContext('', { channel: 'chromium', headless: true })` and `--disable-extensions-except` and `--load-extension` pointing at the unpacked extension. Linux x86_64 (Amazon Linux 2023; Playwright installed its fallback build for Ubuntu 24.04).
- The extension under test: the throwaway extension of `tests/e2e/extension/spikeExtension.ts`, with the release manifest of design.md and an e2e variant that adds `host_permissions: ["http://127.0.0.1/*"]` and " (e2e)" to the name. Fixture pages are served with `context.route` on `http://127.0.0.1:41731`, `http://127.0.0.1:41732` and `http://localhost:41733`; no server and no internet.
- Headed mode was not tried: headless worked.
- Two sandbox workarounds, measured before the spike could run, are in `tests/e2e/extension/browser.ts` and are used in every run, CI included:
  - Without `--disable-crashpad-for-testing` the full Chromium build exits at start with SIGTRAP (exit code 133) after `chrome_crashpad_handler: --database is required`.
  - Without `--enable-features=...,NetworkServiceInProcess2` the network service process crashes ("Crashing due to FD ownership violation", then "Network service crashed or was terminated, restarting service"), and no page loads: `page.goto` of a `data:` URL and of a routed `http://127.0.0.1` URL both time out, and the route handler is never called. With the network service in the browser process, both load. `--single-process` also worked; it was not used. All results below were measured with the network service in the browser process; the default process model was not measured.
- In this first run the user agent the pages report is the one of Playwright's "Desktop Chrome" device (`Chrome/159.0.8154.6`, Windows), which the `chromium` test project applies to every context. It says nothing about the real browser. The re-run below uses the `extension` project, which has no device descriptor.

| Question | Result | What was measured |
|---|---|---|
| S1 Playwright and the side panel | pass | The extension loads in a persistent context only with `channel: 'chromium'` (the full build in new headless mode): its service worker `chrome-extension://kehlimcmphdnbcmljinkjgpakkhbcbkh/background.js` was there at once. With the default headless shell, no service worker appeared within 5 s. `chrome.sidePanel.setOptions({ tabId, path: 'panel.html?tab=<id>', enabled: true })` from `serviceWorker.evaluate` resolved, and `getOptions({ tabId })` returned that path with its query. `chrome.sidePanel.open({ tabId })` without a user gesture rejected with "`sidePanel.open()` may only be called in response to a user gesture." `panel.html?tab=<id>` opened as a tab injected `axe.min.js` and the probe with `executeScript({ files })`, connected a port to frame 0, and received 2 ghosts (`color-contrast`, `image-alt`) from axe-core 4.14.1, answered by the top frame (`http://127.0.0.1:41731/spike.html`); the panel printed "Ghosts: 2". |
| S2 strict CSP | pass | On a page with `default-src 'none'; script-src 'none'; style-src 'none'; img-src 'none'; require-trusted-types-for 'script'`, once as a response header and once in a `<meta>`: injection succeeded (frame 0), axe-core returned `image-alt` for the one `<img>` (target `img`), and a marker drawn in a closed shadow root with `style.setProperty` only was on screen at the image's center: at (47, 164) and (49, 164) the screenshot showed white before and `rgb(11, 10, 18)` (the `--bg-0` ring) and `rgb(255, 107, 129)` (the critical border) after. An init script in the page's own world recorded no `securitypolicyviolation` event before or after. Playwright's aria snapshot of `<html>` was the same before and after the marker, and a second audit with the marker on the page gave the same violations. |
| S3 `activeTab` in tests | pass | (a) With the e2e build, `executeScript` into `http://127.0.0.1:41731` and `http://127.0.0.1:41732` succeeded with no click. (b) With the release build the same call failed: "Cannot access contents of the page. Extension manifest must request permission to access the respective host."; `chrome.tabs.get` gave no `url`. (c) The first `checkReleaseBundle` found nothing in the release build and found `host_permissions: ["http://127.0.0.1/*"]`, `name: A11y Ghost Hunt (e2e)` and "manifest.json contains http://127.0.0.1/*" in the e2e build. (d) `chrome.tabs.query({ url: 'http://127.0.0.1/*' })` in the e2e build's service worker returned both test tabs; in the release build it returned none. The real click and Grant: not measured (no way to click the toolbar from Playwright); they stay with manual check M1. |
| S4 frames and shadow roots | pass | Page on `http://127.0.0.1:41731` with four `<img>` without `alt`. `executeScript({ allFrames: true })` did not reject; it ran in frames 0 and 3 (the top frame and the same-origin frame) and skipped the frame from `http://localhost:41733`. axe-core with the options of design.md found `image-alt` at `["#same", "#in-frame"]` (same-origin frame) and `[["#open-host", "#in-open"]]` (open shadow root), not the one in the closed shadow root, and not the one in the cross-origin frame. `frame-tested` was the only incomplete rule, with target `["#cross"]`. The audit took 514 ms inside axe-core and 519 ms from the panel, most of it `pingWaitTime` (500 ms). |
| S5 (extra) browser messages | pass, in part | With the e2e build and with a spike-only variant that has `<all_urls>`: `chrome://version/` gave "Cannot access a chrome:// URL"; `about:blank` gave "Cannot access contents of the page. Extension manifest must request permission to access the respective host." with both. A PDF served as `application/pdf` from `http://127.0.0.1:41731` was **not** refused: injection into frame 0 succeeded, and the document's `contentType` was `application/pdf` (its `documentElement` is an HTML `<html>` with an empty body in this headless setup). The Chrome Web Store: not measured, because navigating a tab to a local stand-in for `https://chromewebstore.google.com/` (served with `context.route`) closed the whole browser in the sandbox. Edge Add-ons: not measured. |
| S6 (extra) download | pass | From `panel.html` opened as a tab, a link with `download` and a Blob URL started a download: suggested name `ghost-hunt-spike.json`, URL `blob:chrome-extension://<id>/<uuid>`, content as written. In the real side panel: not measured. |
| S7 (extra) port disconnect | pass | Closing the panel page (a tab) fired `port.onDisconnect` in the content script: its Overlay host was gone 13 ms after `page.close()`. Reloading the test page fired `port.onDisconnect` in the panel. In the real side panel: not measured. |

### Re-run on the real builds (task 1)

Thu 3 Dec 2026, about 23:45 UTC. Task 1 replaced the throwaway manifest, service worker and panel with the real ones: the `extension-setup` Playwright project runs `scripts/build-ext.mjs` for the e2e build (`node_modules/.cache/ext-e2e/`) and a release build (`node_modules/.cache/ext-release/`), and the spike loads copies of them with the probe content script added (`tests/e2e/extension/spikeProbe.ts`, a stand-in for `content.js` until task 2.6). The test drives the real panel page through a small driver that makes the `chrome.*` calls task 2.9 will make. `npx playwright test tests/e2e/extension/spike.spec.ts` ran the setup and the 10 spike tests: 11 passed (20.5 s), with the same values as above, plus:

- U30, the real React panel: the bundle ran, the self-hosted fonts reached `loaded` (first Newsreader, Geist and Geist Mono; after merging `main` with brand v2 of PR #16, Barlow Condensed in the weight the heading uses, Geist and Geist Mono, while the unused Barlow weight stays `unloaded`), an inline `style` attribute applied, and no `securitypolicyviolation` fired. One finding: Chrome gives extension pages a body font of its own (the computed body font was `"Noto Sans", Arial, sans-serif`, from no stylesheet the page can see), which beat the font `base.css` sets on `<html>`; `panel.css` sets the interface face on `<body>`.
- U31, the real code path: clicking "Reduce motion" stored `reduced` under `ghost-hunt-motion` in the panel's `localStorage` and set `html[data-motion="reduced"]`.
- The `extension` project applies no device descriptor, so pages now report the browser's own user agent: `HeadlessChrome/159.0.0.0` on Linux x86_64.
- The release build (no Grant, no permission) gives the panel no URL from `chrome.tabs.get`, so the panel shows no "Page:" line.
- The release check of the build (`checkReleaseBundle` in `src/extension/release.ts`) found nothing in the real release build and found the host permission, the "(e2e)" name, the URL in the manifest and the host pattern in `manifest.json` in the real e2e build.

### CI run (GitHub Actions, PR #20)

Run 47231709430 on commit 66e0f87, Fri 4 Dec 2026 about 00:15 UTC, `ubuntu-latest`: all six jobs passed. The `e2e` job ran `extension-setup` and the 10 spike tests inside `npm run test:e2e` (202 passed, 20 skipped, the skips being the `SAVE_SCREENSHOTS`-gated media tests from `main`), and printed the same S1 to S7 values as the sandbox: no extension in the headless shell, `sidePanel.open()` refused without a gesture, the strict-CSP marker pixels, the release build's permission message, the frame and shadow-root targets, and the PDF tab injected with `contentType` `application/pdf`. The `build` job wrote `dist-ext.zip` with sha256 `a721e95c83da6763d21ed8b6b02c29b05deefb2b043179ffbb3c4cccb3d3db9d`, the same bytes as the sandbox build of that commit, and uploaded it as the artifact `extension`. Whether CI needs the two sandbox workarounds was not measured; it runs with them.

### What each answer settles (design.md, "Unverified browser behaviour")

| Id | Status after the spike | Evidence |
|---|---|---|
| U1 | confirmed, with a condition | Loads headless only with `channel: 'chromium'`; the default headless shell does not load it (S1). In this sandbox it also needs the two workarounds above. |
| U2 | confirmed | `sidePanel.open()` without a gesture rejects with the message above; `panel.html?tab=<id>` as a tab runs the pipeline (S1). |
| U5 | path confirmed; the rest not measured | `setOptions` keeps `?tab=<id>` in `path` (S1). That the panel shows only for its tab: not measured (M2). |
| U8 | confirmed | `executeScript({ files })` ran axe-core and the probe under a policy that forbids every script, header and meta (S2). |
| U9 | confirmed | CSSOM-only styles in a closed shadow root drew under `style-src 'none'`, with no violation event (S2). |
| U11 | partly; one part disproved | `chrome://` and `about:blank` are refused with the messages above (S5). **A PDF is not refused in this setup** (S5). The stores: not measured. Headed Chrome with the real PDF viewer: not measured. |
| U12 | confirmed | axe-core in the top frame's isolated world got results from axe-core injected into the same-origin frame (S4). |
| U13 | confirmed with the e2e host permission | `allFrames: true` reached the same-origin frame, skipped the cross-origin one, and did not reject (S4). With the real Grant: not measured (M1). |
| U14 | confirmed | Open shadow root audited, closed one not (S4). |
| U15 | confirmed | The cross-origin frame without axe-core is a `frame-tested` Shadow with target `#cross` (S4). |
| U16 | partly | The port to frame 0 reached the top frame's content script both ways (S1, S4). The page's own world has no `chrome.runtime.connect` (`typeof` is `"undefined"`, S1). Another extension posting on the port: not measured. |
| U17 | partly | Panel page as a tab: the content script sees the disconnect when it closes, and the panel sees it when the page reloads (S7). Real side panel: not measured (M2). |
| U18 | partly | Blob download works from the panel page as a tab (S6). Real side panel: not measured (M2). |
| U22 | partly | Aria snapshot unchanged and same violations on a second audit with the marker on the page (S2). The real Overlay: task 3 e2e. |
| U29 | partly | The panel injects and audits without asking the service worker (S1). Stopping the worker was tried with CDP `ServiceWorker.enable` and `ServiceWorker.stopAllWorkers` from the panel's session: the call returned, but Playwright saw no close of the extension's worker within 3 s, so "works while the worker is stopped" is not measured. |
| U30 | confirmed, panel page as a tab | Spike panel and then the real React panel: the bundle ran, an inline `style` attribute applied (`rgb(1, 2, 3)`), the self-hosted fonts loaded, and no `securitypolicyviolation` fired (S1, task 1 re-run). Chrome's own body font for extension pages has to be overridden. In the real side panel: not measured. |
| U31 | partly | `localStorage` works in the panel page opened as a tab, and the Reduce motion choice is stored there (S1, task 1 re-run). Real side panel: not measured. |
| U34 | partly | With the e2e host permission `chrome.tabs.get` returned the tab's URL; with the release build (no Grant) it returned no `url` (S1, S3). Under the real Grant: not measured (M1). |
| U39 | confirmed | `http://127.0.0.1/*` covered ports 41731 and 41732, and `tabs.query({ url })` returned both test tabs (S3). |
| U3, U4, U6, U7, U38 | not measured | Playwright cannot click the toolbar or press the shortcut; manual checks M1 and M3. |

Not measured by this spike: U10, U19 to U21, U23 to U28, U32, U33, U35 to U37, U40.

## Audit of a real tab (tasks 2.6 and 2.9)

Fri 4 Dec 2026, about 01:20 to 01:40 UTC, branch `feat/ext-audit` (on top of `feat/ext-skeleton`), by Kiro in the cloud sandbox. Same browser and flags as the spike. `npx playwright test --project=extension` ran `extension-setup`, the 10 spike tests and the 6 tests of `tests/e2e/extension/audit.spec.ts`: 17 passed (20.8 s). `npm run test:e2e` (all projects) afterwards: 208 passed, 20 skipped (the `SAVE_SCREENSHOTS`-gated media tests of `main`), 3.1 min. In these tests the real panel (`panel.html?tab=<id>` opened as a page of the context) injects `axe.min.js` and the real `content.js` and shows the Ledger; nothing stands in for the content script. The values below are copied from the `[audit ...]` lines.

| Test | What was measured |
|---|---|
| Cursed Bakery on `http://127.0.0.1:41731/cursed-bakery.html` | 13 Ledger rows; the downloaded JSON report passed `parseReport` with `counts.total` 13 (3 critical, 10 serious) and 2 Shadows; rules `color-contrast`, `image-alt`, `link-in-text-block`, `list`; level 96, Cursed; target `{ name: "http://127.0.0.1:41731/cursed-bakery.html", width: 1280 }`, the tab's `innerWidth`. Status region: "Audit finished: 13 ghosts. Haunting level 96 of 100: Cursed." No `securitypolicyviolation` in the panel. |
| Page served only with a session cookie the test set | The route saw one request for the page, with the cookie, when the tab loaded, and none on the test host during the audit. The audit found `image-alt` at `#avatar`, which only the signed-in page has. The report does not contain the cookie value. |
| Haunt again on the same page | 1 `image-alt` ghost, then the test added an `<img>` from the page's world and clicked Haunt: 2 ghosts (`#first`, `#second`). The status region showed exactly "Auditing..." then "Audit finished: 2 ghosts. Haunting level 50 of 100: Haunted.". Same document (a marker set on `window` before was still there); the host served the page once. |
| PDF (`application/pdf`) and SVG (`image/svg+xml`) tabs | Both injected; `content.js` answered `NOT_HTML`; the alert read "Ghost Hunt audits HTML pages only. Open a web page in this tab and click the Ghost Hunt button again." No Ledger, no retry button. |
| Same-origin and cross-origin frames | `image-alt` at `["#same", "#in-frame"]`, so `allFrames: true` reached the same-origin frame (a frame-0 fallback would have left it untested); a `frame-tested` Shadow at `["#cross"]`; the notice "Some frames on this page could not be audited." came from that Shadow. |

Also measured, with throwaway tests that are not committed:

- zod 4 tests for eval with `new Function('')` when it builds an object schema. In the panel this fired two `script-src eval` violations (spike S1 failed on `cspViolations` once the panel parsed messages). In the content script's isolated world `new Function('')` threw "EvalError: ... 'unsafe-eval' is not an allowed source of script: script-src 'self' 'wasm-unsafe-eval' 'inline-speculation-rules' http://localhost:* http://127.0.0.1:* chrome-extension://...". On a page whose policy had a `report-uri` on the test host, the page's own world saw no violation event and the host got no report request. `src/extension/panel/zodConfig.ts` now sets `z.config({ jitless: true })`, imported first by `panel/main.tsx` and `content/main.ts`; after that, S1 passed with no violation.
- `content.js` on a page with the strict policy of S2 in a header: a result with `image-alt` and no violation event in the page.
- `content.js` is 742,696 bytes (esbuild, not minified), most of it zod.

Not measured: the real toolbar click and Grant, the real side panel container, and whether Haunt again works under the Grant (U6). Every test above used the e2e host permission.

## Build hardening (proposals 9 and 14)

Fri 4 Dec 2026, about 04:10 to 04:30 UTC, branch `feat/ext-hardening` (from `main` at 0cd33b9), by Kiro in the cloud sandbox. Node 22.23.4, esbuild 0.28.2, Vite 8.4.0.

- `scripts/build-ext.mjs` bundles `background.js` and `content.js` with `SCRIPT_BUILD_OPTIONS` from `src/extension/release.ts`: `minify: true` and `define: { 'process.env.NODE_ENV': '"production"' }`, plus the e2e flag as before. The panel was already a minified production build (Vite, with `NODE_ENV=production` set at the top of the script).
- `content.js` is required. With `src/extension/content/main.ts` deleted (in a scratch worktree, not in this tree), the build printed "build-ext: src/extension/content/main.ts is missing, so there is no content.js to build (spec 07 task 2.6)", exited 1 and wrote no zip.
- Each build prints the raw and gzip sizes (`node:zlib` `gzipSync`, level 9) of `content.js`, `background.js`, `panel.html`, every file in `assets/` and, for the release, the zip.

Release build, in bytes, raw / gzip level 9. "Before" is `main` at 0cd33b9, built in this tree with its own `build-ext.mjs`.

| File | Before | After |
|---|---|---|
| `content.js` | 742,696 / 121,196 | 393,008 / 95,212 |
| `background.js` | 399 / 264 | 205 / 173 |
| `panel.html` | 561 / 341 | unchanged |
| `assets/panel-DmPgAKEY.js` | 267,619 / 82,336 | unchanged |
| `assets/panel-B69jV_-_.css` | 33,704 / 7,136 | unchanged |
| the four font files | 97,436 raw in all | unchanged |
| `dist-ext.zip` | 503,277, sha256 `f92c146b…` | 477,202, sha256 `7fabcbb0…` |

`content.js` is still mostly zod (proposal 19).

The release check after the change:

- It passes on the release build. Property 12 (`tests/extension/releaseBuilds.test.ts`) still finds the host permission and the "(e2e)" name in the e2e build, the two builds' other files are byte-identical, and two release builds give byte-identical zips.
- It can still fail after minifying. A unit test bundles code holding `onMessageExternal`, `onConnectExternal`, the e2e host (imported from `manifest.ts`) and a `__GHOST_HUNT_E2E__` read that the define does not reach, with `SCRIPT_BUILD_OPTIONS`; `checkReleaseBundle` reports all four. In a scratch worktree, a planted `chrome.runtime.onMessageExternal.addListener(() => true)` in `background.ts` made `node scripts/build-ext.mjs` exit 1 with "background.js contains onMessageExternal" and no zip.
- React's development build cannot ship. A unit test bundles `react/jsx-runtime` and `react-dom/client` with `SCRIPT_BUILD_OPTIONS` and finds no "Each child in a list should have a unique" (a warning only React's development builds contain); with `NODE_ENV` "development" the text is there (positive control). A build test checks every script of the release build for that text, for `process.env.NODE_ENV` and for esbuild's unminified module comments. Setting `minify: false` and an empty define by hand failed 4 tests.
- Also seen: `main`'s unminified `content.js` depended on the checkout path. Built in a worktree whose `node_modules` is a symlink to this tree's, it was 744,501 bytes and the zip had another sha256 (`3ffcb029…`), because esbuild writes each module's path in a comment. The minified build gave sha256 `7fabcbb0…` in both places.
- `npx playwright test --project=extension`: 25 passed with the minified scripts. The audit tests inject the real `content.js`.

## Injection errors (tasks 5.1 and 5.2)

`src/extension/injectionErrors.ts` exports `classifyInjectionError(message, tabClass)`, its texts and `INJECTION_ERROR_PATTERNS`. Nothing calls it yet (proposal 21). The table holds only the messages this log records; nothing new was measured for it.

| The browser's message contains | Code | Measured in |
|---|---|---|
| "Cannot access a chrome:// URL" | `RESTRICTED` (the 07-R7.1 text) | S5: `chrome://version/`, with the e2e build and with `<all_urls>` |
| "Cannot access contents of the page. Extension manifest must request permission to access the respective host." | `NO_GRANT` | S3 (b): the release build on `http://127.0.0.1` with no click; S5: `about:blank`, also with `<all_urls>` |

- A `file` tab always gets `FILE_ACCESS` (07-R7.2), whatever the message.
- Any other message is `UNKNOWN`: "Ghost Hunt could not run on this page.", at most 300 characters of the browser's message as one sentence (controls and bidi overrides become spaces, a surrogate pair is never cut in half), then "Click the Ghost Hunt button in the toolbar again, or reload the page."
- The fragments match case and all. A recased or reworded message falls back to `UNKNOWN`, which still shows the browser's words.
- PDF: not in the table. The browser does not refuse a PDF tab (S5), so injection succeeds and `content.js` answers `NOT_HTML`. The panel then says "Ghost Hunt audits HTML pages only." (07-R7.4, the `audit.spec.ts` PDF test).
- `TAB_GONE`: in the type and with a text, but no measured message maps to it. The panel learns of a closed tab when `chrome.tabs.get` fails, before it injects.
- Not measured, so not in the table: the stores, Edge's own pages, a closed tab's `executeScript` message, a `file:` page without file access, and anything under the real Grant (M4).
- Property 10 (`tests/extension/injectionErrors.test.ts`, 200 runs, random seeds) uses the `browserErrorMessage` generator: the measured messages, wrapped and recased; unmeasured strings of the same kind; junk with lone surrogates; messages of 280 to 2,000 characters with a surrogate pair around unit 300; controls, bidi overrides and markup. Three runs and one with `FC_NUM_RUNS=5000` passed. Four mutations by hand failed it: no 300-character cut, the `file` rule after the table, no next step, and bidi marks kept.

## Side panel accessibility (tasks 7.1, 7.3 and 7.4)

Fri 4 Dec 2026, about 04:45 to 05:20 UTC, branch `feat/ext-hardening`, by Kiro in the cloud sandbox. Same browser and flags as the spike (Playwright 1.65.1, Chromium revision 1255, headless, `channel: 'chromium'`). Each test loads the e2e build and opens `panel.html?tab=<id>` as a page, as `audit.spec.ts` does; the real side panel container is not measured. Values are copied from the `[panel ...]` lines.

### Task 7.1: axe-core in four states (`tests/e2e/extension/panelAxe.spec.ts`)

axe-core 4.14.1 runs inside the panel from the build's own `axe.min.js`, loaded as a script file (so the panel's `script-src 'self'` applies to it), with `AXE_TAGS`, at 320 × 800 CSS px, after every finite animation has ended.

| State | How the test reaches it | Findings, any impact |
|---|---|---|
| results | the Cursed Bakery audited: 13 ghosts, after the reveal | none |
| auditing | Haunt pressed while the tab's own script kept its main thread busy for 8 s, so the content script could not answer; the Haunt button was still `aria-disabled` after the axe run | none |
| idle | the tab reloaded: the port closed, the results went, the page-changed text showed and Haunt was ready again | none |
| error: not HTML | an SVG tab: "Ghost Hunt audits HTML pages only. …" | none |
| error: injection refused | the tab on `about:blank`: "Ghost Hunt could not run on this page. Cannot access contents of the page. … reload the page." with "Try the audit again" | none |
| error: no tab | `panel.html` without `?tab=`: "Open Ghost Hunt from its toolbar button." | none |

- Positive control: an `<img>` without `alt` that the test added to the panel gave `image-alt (critical)`.
- For a valid tab the panel never rests in its `idle` status: it audits as soon as it opens (07-R1.2). The test's idle state is the page-changed state: nothing runs, no results, Haunt ready.
- Not covered: the timeout error (it takes 30 s) and `AXE_FAILED` (no fixture makes axe-core fail).
- Seen on the way (U37, in part): the content script shares the page's main thread. While the page's own script ran a busy loop, the content script did not answer, and the panel, in another process, stayed responsive. Whether a long audit makes the page itself slow was not measured.

### Task 7.3: reduced motion (`tests/e2e/extension/panelMotion.spec.ts`)

A recorder in the panel logs every `transitionrun`, `transitionstart` and `animationstart` event from the panel's first script on, and the test samples `document.getAnimations()` four times. The steps after the first results: hover the Haunt button, hover and press the "Critical" filter, Haunt again while the tab is busy for 1.5 s (the busy ring), and the new results' reveal.

- `page.emulateMedia({ reducedMotion: 'reduce' })` before the panel loads: no event and no running animation, through the first results and all the steps. `html[data-motion]` was `reduced` and the Haunt button's `transition-duration` was `0s`. So the panel's `matchMedia` follows Playwright's emulation (U33, the panel's half; `overlay.spec.ts` measured the content script's half). The operating system's own setting was not measured.
- The panel's Reduce motion toggle, pressed by keyboard after the first results (no emulation): `aria-pressed="true"`, and the same steps afterwards gave no event and no running animation. Before the toggle, the first results had started `busy-turn`, `level-rise`, `meter-fill` and `ledger-row-in`.
- Positive control, full motion, same steps: `transitionrun transform` 9 times (hover and press on buttons), `animationstart` for `busy-turn`, `level-rise`, `verdict-in`, `meter-fill` and `ledger-row-in`, and `getAnimations()` listed them running.
- Not tested: that "Show on page" jumps under reduced motion (the last clause of 07-R8.4). The panel on `main` does not send `show` yet; another branch wires it. `overlay.spec.ts` measured the Overlay's own jump.

### Task 7.4: 320 CSS px, 200% text, the shortcut (`tests/e2e/extension/panelReflowShortcut.spec.ts`)

- **Reflow at 320 × 800 CSS px.** The Cursed Bakery was served at a path of 189 characters with no break opportunity, so the "Page:" line is as long as it gets. In the results, idle (after a reload) and error (the `about:blank` refusal, the longest alert) states: `scrollWidth − clientWidth` of the root was 0, no box larger than 1 px reached past either edge, and no box with `overflow-x` hidden or clip cut its content off. Positive control: a 600 px box the test added gave a sideways scroll of 296 px and was found past the edge, and a 100 px `nowrap` box with `overflow: hidden` was found cutting its text.
- **200% text at 320 CSS px.** CDP `Page.setFontSizes` set the default font sizes to 32 px and 26 px (monospace), as the browser's font size setting does, and the root's computed font size became `32px`. After the first results and again with the "Critical" filter on: the same three checks found nothing. The filter announced "Showing N of 13 ghosts", "Download JSON" downloaded a `.json` file, and Haunt again ended with "Audit finished: 13 ghosts. Haunting level 96 of 100: Cursed." This is the narrowest width; wider panels were not measured separately.
- **The shortcut (07-R8.1).** The release manifest (`node_modules/.cache/ext-release/manifest.json`, built by `extension-setup`) has `commands._execute_action` with `suggested_key.default` "Alt+Shift+G" and the description "Haunt this page". In the release build's service worker, `chrome.commands.getAll()` returned `[{"description":"","name":"_execute_action","shortcut":"Alt+Shift+G"}]`: the browser registered the command with the suggested key, headless on Linux. The description comes back empty for this command. That the key reaches the extension, acts like a click and gives the Grant: not measured (U38, manual check M1).

## Manual checks written (task 7.5)

`docs/MANUAL_EXTENSION_CHECK.md` holds M1 to M5 of design.md, M1 first, in Chrome and in Edge, with the build, Load unpacked steps and what to write down, and empty records. `docs/MANUAL_A11Y_CHECK.md` has a new "Side panel" section for the screen reader pass of 07-R8.7, with its own empty record. Nobody has run either yet. The checks serve the demo pages with `npx vite preview --outDir src/demo --port 5199 --strictPort`; Vite's `preview()` API with the same options (and the project's `vite.config.ts`) served the three demo pages with status 200, byte for byte as in `src/demo/` (measured in the sandbox, which does not allow a long-running server command).

## Request recorder (task 6.5): U25 measured

**U25 ("with `preload: false`, an audit makes no network request"): measured, in the setup below.** The test is `tests/e2e/extension/requests.spec.ts`, written on `feat/ext-wire` (PR #23) and run there in the sandbox and in CI run 47269270089 (commit d2ad926). It was run again on Fri 4 Dec 2026 about 10:40 UTC on `feat/ext-final`, in the sandbox: 1 passed. The values below are copied from that run's `[requests]` line. Browser and flags as in the spike (Chrome for Testing 159.0.8154.6, headless, `channel: 'chromium'`, the two sandbox flags), the e2e build, the panel opened as a page (`panel.html?tab=<id>`).

What the test did:

- Two recorders ran side by side: the context's `request` events (pages and, in Playwright 1.65.1, service workers) and one `context.route` on every `http(s)` and `ws(s)` URL. The tab and the panel also logged `websocket` events.
- The fixture `http://127.0.0.1:41731/requests.html` links a cross-origin stylesheet, `http://localhost:41733/requests.css`, served with `Cache-Control: no-store`, so a second fetch of it would reach the route.
- The measured phases were: opening the panel (injection, the audit and the markers), "Show on page", a filter change ("Critical"), "Clear ghosts from the page", and both downloads.

What was observed:

- Before the panel opened, the tab loaded the page (`document`) and its stylesheet (`stylesheet`), once each.
- In the measured phases there were 0 network request events, 0 routed requests, 0 WebSockets and no favicon request. The only loads were 6 `chrome-extension:` files of the panel itself. The downloads were `http-127.0.0.1-41731-requests-report.json` and `http-127.0.0.1-41731-requests-report.md`.
- Positive controls, after the measured phases. Each was seen by both recorders, from the right context:
  - a `fetch` from the service worker returned 204 (attributed to "service worker");
  - a `fetch` from the panel returned 204 ("panel");
  - a `fetch` run in the extension's isolated world of the tab, injected by the test with `func`, returned 204 ("tab");
  - axe-core run again in the tab with `AXE_RUN_OPTIONS` but `preload: true` found 2 violations and fetched the stylesheet again ("tab").
- So the recorders do see the extension's requests, and `preload: false` is what kept the audit from fetching the stylesheet.

What was not observed, so it is not claimed:

- the real side panel container, the release build and the real Grant (the e2e build's host permission stood in for the click);
- requests the browser makes for itself outside any page or worker, and DNS prefetch or preconnect, which raise no request event;
- pages unlike the fixture: frames with their own resources, and media that the `preload`-marked rule `no-autoplay-audio` would load;
- Edge.

## Failure states, keyboard, motion and the marker cap (feat/ext-final)

Fri 4 Dec 2026, about 10:00 to 10:45 UTC, branch `feat/ext-final` (from `main` at 4deed4e), by Kiro in the cloud sandbox. Same browser and flags as the spike, the e2e build, the panel opened as a page. Values are copied from the `[failures ...]`, `[panel keyboard]`, `[panel show motion ...]` and `[markers cap show]` lines.

### Task 5.3: the panel's failure states (`tests/e2e/extension/failures.spec.ts`)

The panel now calls `classifyInjectionError` (proposal 21). "Try the audit again" is offered for `FILE_ACCESS`, `NO_GRANT` and `UNKNOWN`, and not for `RESTRICTED` or `TAB_GONE`.

| State | How the test made it | What the browser said | What the panel showed |
|---|---|---|---|
| No access | The tab on `http://localhost:41733/no-access.html`, a host the e2e build has no permission for | "Cannot access contents of the page. Extension manifest must request permission to access the respective host." | The `NO_GRANT` text, with the retry focused. A retry gave the same answer. After the tab went to a page on `127.0.0.1`, a retry audited it (1 ghost). |
| `chrome://version/` | The tab navigated there | "Cannot access a chrome:// URL" | The 07-R7.1 text, no retry, Haunt ready |
| `about:blank` | The tab navigated there | The same words as "no access" | The `NO_GRANT` text, with a retry. The e2e build cannot see this tab's address, so the panel cannot call it restricted before it injects. With the real Grant the panel should see `about:blank` and give the 07-R7.1 text without injecting; that is not measured (U34, M4). |
| Tab closed | The test closed the tab after an audit, then pressed Haunt | `tabs.get`: "No tab with id: 615727675."; `executeScript` (all frames and frame 0): "No tab with id: 615727675" | First the page-changed text (the port closed), then on Haunt the `TAB_GONE` text, no retry |
| Error page | `route.abort('connectionrefused')`; `page.goto` failed with `net::ERR_CONNECTION_REFUSED` | "Frame with ID 0 is showing error page" (all frames and frame 0) | The fallback: "Ghost Hunt could not run on this page. Frame with ID 0 is showing error page. Click the Ghost Hunt button in the toolbar again, or reload the page." with the retry focused |
| Timeout, late result, BUSY | The tab's own script blocked its main thread for 45 s; the test pressed Haunt, waited for the timeout, then pressed "Try the audit again" | none | The timeout text 30,063 ms after Haunt, with the retry focused. The retry was pressed at 30,119 ms. The BUSY text came at 42,494 ms, when the page was free, and had a retry. Five seconds later there was still no Ledger and the alert still showed BUSY, so the first audit's late result was ignored. A last retry audited the page: 13 ghosts. |

- New pattern, measured here: "No tab with id: " gives `TAB_GONE`. It covers a tab that closes between the panel's read and its injection. The test asserts that `classifyInjectionError` maps all three closed-tab messages it saw to `TAB_GONE`.
- The block was meant to last 34 s at first. In a throwaway run, the page's `Date.now()` at the start of the loop was 3,002 ms before the test's `Date.now()` right after `evaluate` returned. So a 34 s block ended only 31 s after the click, and the retry at 30.1 s beat the end of the block by under a second. The test now blocks for 45 s.
- Not produced here: `FILE_ACCESS` (the e2e build cannot see a `file:` tab's address, which that text depends on), `AXE_FAILED` (no page can make axe-core fail from outside the isolated world), PDF and SVG (`NOT_HTML`, already in `audit.spec.ts`). Unit tests cover all three with a fake browser and a fake port.

### Task 7.2: keyboard only (`tests/e2e/extension/panelKeyboard.spec.ts`)

- Without a pointer, the test went through the panel: skip link to `#main`, Haunt, then the "Critical" filter (3 of 13), back to "All", the third row's "Show on page", Shift+Tab back to "Clear ghosts from the page", and "Download JSON". The report had 13 ghosts and was named `http-127.0.0.1-41731-cursed-bakery-report.json`. Then Tab went on to "Read the limits", and Shift+Tab went back to the skip link.
- There were 78 focus stops, on `A`, `BUTTON`, `SELECT` and `SUMMARY` elements. Every one had the ring `solid 3px 3px`, and none was on `<body>`.
- The tab logged no `focus`, `blur`, `focusin` or `focusout` event, and its focused element was still its "Menu" link at the end. The panel logged no `pointerdown`, `pointerup`, `mousedown`, `mouseup` or `mousemove` event.
- Positive controls afterwards: focusing a link in the tab gave 4 entries in its focus log, and a mouse move and click in the panel gave 5 pointer entries.
- `src/extension/panel` was already under the `jsx-a11y` rules. A planted `<img>` without `alt` in `panel/components` failed `eslint` with `jsx-a11y/alt-text`; the file was then removed.

### Task 7.3: "Show on page" under Reduce motion (`tests/e2e/extension/panelMotion.spec.ts`)

- The fixture asks for `scroll-behavior: smooth`, and the tab's own media were not emulated (`matchMedia` reduced: `false`). The tab logged `scrollY` at every scroll event, and was in front while it scrolled.
- With the panel's toggle on, and with `prefers-reduced-motion: reduce` emulated in the panel only, the log was `[2060]`: one scroll event, at the target.
- Positive control, full motion: 45 scroll events from 2 to 2060.
- Each case passed 3 times in a row.

### "Show on page" past the cap (`tests/e2e/extension/markers.spec.ts`)

- The 70-ghost grid. The last Ledger row, `#g9` (ghost order is by target), is past the cap of 60.
- Its "Show on page" announced "The page is scrolled to this ghost. It has no marker, because only the first 60 ghosts get one." and gave the row `aria-current`. The four sample pixels at its spot were the fixture's gray `119,119,119`.
- Control: `#g0` announced "Shown on the page: Nameless: image-alt (Critical)", and its marker was in the pixels.
- "Shown on the page" was announced once in all, for `#g0`. The panel still said "60 ghosts marked on the page." throughout.

## Proposals

Changes the spike suggests. Specs and steering are not edited from this branch; each item is for the owner and the integration task.

1. **PDF tabs (U11, 07-R7.3, R7.4, R9.1).** The browser let the extension script a PDF tab (S5). The content script's check "`document.documentElement` is not an HTML `<html>` element" does not catch it: the PDF document has an HTML root. Proposal: `content/main.ts` answers `NOT_HTML` when `document.contentType` is neither `text/html` nor `application/xhtml+xml`, so a PDF gets "Ghost Hunt audits HTML pages only." (R7.4) instead of an audit of an empty viewer page. The limit "PDF files cannot be haunted" (R9.1) stays true for the user, but the reason becomes the extension's own check, so R7.3 should not list PDF among the documents the browser refuses.
2. **Playwright `extension` project (U1).** It must launch with `channel: 'chromium'`; the headless shell that Playwright uses by default does not load extensions. The sandbox workarounds stay in one place (`tests/e2e/extension/browser.ts`).
3. **Injection fallback (U13).** `allFrames: true` did not reject when a frame could not be injected; it skipped that frame. So "frames were not included" (design.md, panel step 2) is not learned from a rejection in this case; the "Some frames on this page could not be audited." notice comes from the `frame-tested` Shadows, as design.md also says. Keep the frame-0 fallback for a rejection that was not observed.
4. **Pattern table for `classifyInjectionError` (task 5.1).** Measured messages: "Cannot access a chrome:// URL" (a `chrome://` page) and "Cannot access contents of the page. Extension manifest must request permission to access the respective host." (no Grant and no permission; also `about:blank`, even with `<all_urls>`). `about:` pages never reach injection, because `classifyTab` marks them restricted first.
5. **Constants.** Task 1.1 says to add the constants of design.md to `src/core/constants.ts`. This prompt gave that file and `src/extension/constants.ts` to the parallel session, so this branch defines the constants it needs locally with the comment "moved to constants.ts by the integration task".
6. **`.kiro/steering/testing.md` heading.** The new spec 07 row lists Properties 1, 2, 3, 4, 6, 7, 8, 9, 11 and 12 (their tasks carry no `*`). The heading still says "Properties required for the MVP (27)"; with the row it is 37. Only the row was approved, so the count is left for the owner.
7. **Body font in extension pages (U30, task 1 re-run).** Chrome's own body font for extension pages beats the font `base.css` sets on `<html>`, so `src/extension/panel/panel.css` sets `font-family: var(--font-ui)` on `<body>`. If `base.css` set the font on `<body>` as well, the override could go; that is a `src/ui` change for the owner (07-R4.1).
8. **Lint ignores `dist-ext/`.** `eslint .` linted the built panel bundle in `dist-ext/` after `npm run build:ext` and failed (`eslint.config.js` ignores `dist/` and `dist-cli/` only); Prettier already skips it through `.gitignore`. `eslint.config.js` belongs to the parallel session, so this branch adds `--ignore-pattern "dist-ext/**"` to the `lint` script in `package.json`. Proposal: move it into the `ignores` of `eslint.config.js` and drop it from the script.
9. **For the integration task.** `scripts/build-ext.mjs` builds `content.js` only when `src/extension/content/main.ts` exists, because the parallel session writes it; once it lands, make it required. Then: the spike's probe gives way to `content.js` (the spike's driver posts the `haunt` message of `messages.ts`); `EXTENSION_PERMISSIONS` moves from `manifest.ts` to `constants.ts`; `pageName` in `panel/state/usePanelTab.ts` gives way to `reportTarget` of `tabTarget.ts`; and `NOTICES` in the build already lists `zod`, which the panel and content script will bundle.

Done on `feat/ext-audit`: proposal 1 (`content/main.ts` answers `NOT_HTML` from `document.contentType`), proposal 3 (the frames notice comes from `frame-tested` Shadows, with the frame-0 fallback kept), proposal 8 (`dist-ext/**` is in the ignores of `eslint.config.js`; the lint script has no `--ignore-pattern`), and of proposal 9: `EXTENSION_PERMISSIONS` is in `constants.ts`, and `pageName` gave way to `tabPageName`, which calls `reportTarget` only for auditable and file tabs. Not done: `scripts/build-ext.mjs` still builds `content.js` only when `main.ts` exists (the build script is not this branch's file), and the spike keeps its probe (proposal 15 below).

10. **Report note (07-R5.4).** By the owner's privacy decision the panel says, next to the download buttons, "The report can contain text and addresses from the page. Read it before you share it." R5.4 still has "Reports include short HTML snippets, selectors and the page's address without its query. Check a report before you share it." Proposal: R5.4 takes the owner's line. The privacy statement of R6.3 ("reports include HTML snippets, selectors and the page's address without its query") may need the same change; that text belongs to the parallel session.
11. **Next steps the spec texts lack (07-R7.6).** R7.6 asks every failure for a next step, but two texts in design.md's Error Handling table have none. The panel adds one: "Ghost Hunt audits HTML pages only. Open a web page in this tab and click the Ghost Hunt button again." and "The tab was closed. Open a page and click the Ghost Hunt button in the toolbar." Proposal: put these in the table.
12. **BUSY after a retry.** design.md says a `BUSY` answer changes nothing in the panel, because its Haunt button is disabled during an audit. One path still reaches it: the panel times out, the user presses "Try the audit again" while axe-core is still running in the page, and the content script answers `BUSY`. The panel then waits for a second timeout. Proposal: on `BUSY`, show "The page is still finishing the last audit. Try again in a moment." with the retry button. Not built.
13. **No ping message.** This session's prompt asked the content script to "answer the ping", but `messages.ts` has no ping message and the prompt also said messages follow `messages.ts` exactly, so no ping was added. Sub-frames return at once and leave axe-core's own frame ping to axe-core. If a liveness check before `haunt` is wanted, it needs a schema change in `messages.ts`.
14. **`content.js` size and the build.** `content.js` is 742,696 bytes because esbuild does not minify it and `import { z } from 'zod'` keeps all of zod; the panel injects it into every frame. Proposal for `scripts/build-ext.mjs`: `minify: true` for the content script, make `content.js` required now that `main.ts` exists (proposal 9), and consider `zod/mini` in `messages.ts`.
15. **The spike keeps its probe.** The real panel audits its tab as soon as it opens, and `content.js` listens on the same port name as the probe, so both would answer the spike's `haunt` and two axe-core runs would share the page. `probeCopy` therefore leaves `content.js` out of the spike's copies; the panel's own injection then fails there and the spike measures what it measured before. The probe can go once the Overlay (task 3.4) draws the marker that S2 and S7 look at; the real `content.js` is covered by `audit.spec.ts`.
16. **Shared components (07-R4.1).** Two optional props were added in `src/ui`, with no change for the web app: `Ledger` takes `downloadNote` (rendered after the download buttons, for proposal 10), and `HauntButton` takes `disabled` (sets `aria-disabled="true"`, so the button keeps focus while an audit runs, 07-R2.7).
17. **Left for task 3.4.** "Show on page" in the panel does nothing yet, a filter change is not sent to the page, and there is no "Clear ghosts from the page" or marker count: they need the Overlay. The content script keeps the element map for them and ignores `filters`, `show` and `clear` until then.
18. **Injection failures before task 5.1.** Until `classifyInjectionError` exists, the panel says "Ghost Hunt could not run on this page." with the browser's message and "Click the Ghost Hunt button in the toolbar again, or reload the page.", or the file-access text of R7.2 for a `file:` tab (`panel/state/panelText.ts`). A port that disconnects at once (no content script listening) is shown as a page change; this case was not observed.

Done on `feat/ext-hardening`: proposal 14's minify and proposal 9's "make `content.js` required" (section "Build hardening" above). Not done: `zod/mini` (proposal 19).

19. **zod in `content.js`.** After minifying, `content.js` is 393,008 bytes, and most of it is zod: `messages.ts` imports `{ z } from 'zod'`, which keeps the whole namespace. As a stand-in (not the real `messages.ts`), one small object schema bundled with `SCRIPT_BUILD_OPTIONS` came to 453,957 bytes with `import { z } from 'zod'` and 15,173 bytes with `zod/mini`. Proposal: `messages.ts` (and `RunnerPayloadSchema`, if it is bundled through it) moves to `zod/mini`, and Properties 2 and 3 confirm that nothing else changes. `messages.ts` belongs to the parallel session.
20. **A reason in the `NO_GRANT` text (07-R7.6).** design.md's Error Handling table gives `NO_GRANT` only "Click the Ghost Hunt button in the toolbar to haunt this page.", a next step with no reason. `injectionErrors.ts` puts the reason first: "Ghost Hunt reads a page only after you click its button in that tab." (the wording of the privacy statement). `TAB_GONE` gets the next step of proposal 11. Proposal: put both texts in the table.
21. **Where to call `classifyInjectionError` (task 5.3, the panel's files).** In `panel/state/usePanelAudit.ts`, `prepare()`: when the frame-0 retry rejects too, use `classifyInjectionError(messageOf(error), tabClass)` instead of `injectionFailure(messageOf(error), tabClass === 'file')`; and in `haunt()`, the rejection handler of `prepare(gen)` can use `classifyInjectionError(messageOf(error), 'unknown')`. The panel keeps its `retry` flag: no retry for `RESTRICTED` and `TAB_GONE`, a retry for `FILE_ACCESS` and `UNKNOWN`; for `NO_GRANT` a retry repeats the same refusal until the user clicks the toolbar button, so the button may be left out. `panelText.ts`'s `RESTRICTED_FAILURE`, `TAB_GONE_FAILURE` and `injectionFailure` hold the same texts today; they can take them from `injectionErrors.ts`, so there is one copy.

Done on `feat/ext-final` (Fri 4 Dec 2026):

- In the code:
  - Proposal 21: the panel calls `classifyInjectionError`, and `panelText.ts` takes its texts from `injectionErrors.ts`. `NO_GRANT` also gets a retry, because a retry works once a click on the toolbar button has given the Grant.
  - PR #23's proposal 3: `shown` carries `marker`.
  - The last step of proposal 8: the lint script's `--ignore-pattern` is gone.
  - The unused `panel/state/usePanelTab.ts` (PR #23, noticed) is deleted.
- Folded into the spec files on the same day, each with a dated entry in `docs/SPEC_CHANGES.md`:
  - PR #19's colour numbers (design.md, and 07-R3.4 and R3.6);
  - proposal 12 (the BUSY row);
  - the `TAB_GONE` half of proposal 11;
  - proposal 20;
  - PR #23's proposal 3 (design.md "Messages" and step 7).
- Proposal 13 was checked: `messages.ts` still has no ping message, so there was nothing to fold.
- Still open:
  - proposal 6 (the `testing.md` count; `.kiro/steering` is outside that branch);
  - the `NOT_HTML` half of proposal 11;
  - proposals 10 and 19;
  - PR #23's proposal 2 (a failed audit posts `clear`; built, but not in the spec).

22. **`about:blank` with the real Grant (U34, M4).** In the e2e build the panel cannot see `about:blank`'s address, and the browser refuses it with the same words as a page without access (S5). So the panel says the `NO_GRANT` text there and offers a retry that cannot work. With the real click the panel should see the address and give the 07-R7.1 text without injecting. Proposal: M4 records what the panel says on `about:blank` after a real click.
23. **A tab that closes while the panel is open.** The port's disconnect shows the page-changed text ("This tab shows a new page. ..."), which is wrong for a closed tab. Only the next Haunt says "The tab was closed. ...". A tab's real side panel may close with its tab (U5, not measured). Proposal: on a disconnect, the panel reads the tab once with `chrome.tabs.get` and shows `TAB_GONE` when it is gone. Not built: it is not an injection failure.

## Gate decision

Recorded from the owner's prompt for this session: at Fri 4 Dec 2026 06:00 WIB (Thu 3 Dec 23:00 UTC), tasks 0 to 3 had not started. The owner decided that the stretch tasks (9 to 12: live mode, the Exorcism preview, live mode polish, backend proposals) are cut, that the core continues, and that the new hard stop for the extension core is Fri 4 Dec 2026 15:00 WIB (08:00 UTC).

## Markers you can tell apart (task 13, branch feat/ext-useful)

Fri 4 Dec 2026, about 14:00 to 14:20 UTC, by Kiro in the cloud sandbox. Same browser and flags as the spike: Chrome for Testing 159.0.8154.6, headless, `channel: 'chromium'`, the two sandbox flags, the e2e build. `tests/e2e/extension/markerShapes.spec.ts` drives the real Overlay through `overlayHarness.ts` in the extension's isolated world, with real axe-core results for the stack fixture. Marker boxes come from the new `Overlay.markerBoxes()`, which measures the drawn ringed boxes with `getBoundingClientRect` inside the closed shadow root. Values are copied from the `[marker-shapes ...]` lines. "Before" is the same spec run on this branch's code with the glyph change or the spread taken out by hand; the spread itself has no switch in the code.

### Species glyphs at the smallest marker

- Fixture: ten made-up minor ghosts, one per species, 120 px apart on a gray page. A minor marker is 28 px (36 px with its rings); its glyph is 17 px.
- Measure: from the screenshot, each impact box inside its rings and border, as a black and white picture (red channel above 160), and its count of light pixels.

| | Distinct pictures of 10 | Light pixels per glyph |
|---|---|---|
| Before: the silhouette for every species | 1 | 8 each |
| Species glyphs with the sprite's 1.75-unit lines (0.93 px at 17 px) | 10 | 11 to 36 |
| Species glyphs with lines at least 1.25 px (`OVERLAY_GLYPH_MIN_LINE_PX`) | 10 | 26 to 60 |

- With 0.93 px lines the glyphs were distinct but faint in a 6x crop of the screenshot. At 1.25 px the cues (dotted hem, name tag, compass, sparks, horns, hexagon, speech bubble, two ghosts, chain, wisp) read in that crop. That reading is a human look at one screenshot, not a measurement; the pixel counts above are.
- Critical markers (25 px glyphs, 1.37 px lines) keep the sprite's line width. Serious (22 px, 1.20 px), moderate (20 px, 1.09 px) and minor (17 px, 0.93 px) markers get lines of 1.25 px.

### The owner's two cases: overlapping markers

- Fixture: a vertical list of six links, 12 px text on 16 px lines, failing color contrast, and a row of five 10 px buttons, 16 px apart, with no name. axe-core gave 22 ghosts: 6 `color-contrast`, 5 `button-name` and 11 `target-size` (each link and dot is also too small to hit). So there are two markers per element: 12 for the links, 10 for the dots. Page scroll size 1280 by 916.
- Overlap: a pair overlaps when their ringed boxes share area. "Worst" is the largest share of the smaller box that another box covers.

| | Link markers: overlapping pairs | Dot markers: overlapping pairs | All 22: pairs, worst |
|---|---|---|---|
| Before (spec 04's `layoutMarkers` only) | 41 of 66 | 35 of 45 | 76, 75.5% |
| After (`spreadMarkers`) | 0 | 0 | 0, 0% |

- After: every box was inside the page. The markers moved 0 to 92 px from their element's center; the first marker of each group (`button-name` on dot 0, `color-contrast` on link 0) kept its spot (moved 0 px). A second audit with the markers on the page gave the same 22 ghosts and the same 22 boxes.
- In the screenshot the dots' markers form a 3-row cluster around the row and the links' markers a cluster beside the list, each with its own glyph (Imp for `target-size`, Nameless for `button-name`, Faded for `color-contrast`). The cluster covers the small elements themselves.
- Not measured: Brave, w3.org and president.ac.id themselves. The fixture imitates the owner's description; the real pages were not opened (no network use beyond package registries).

### Cost

- In Node, 60 markers that all want one spot took 5 to 18 ms per layout (pages 200 by 200, 1366 by 4000 and 320 by 640), after the candidate search was bounded; the first version took 11 to 52 ms. Pages of spread-out markers cost almost nothing, because a marker with a free spot is not searched.
- `overlay.ts` now reuses the last layout while the measured rectangles, the page size, the filters and the selection are the same, so a scroll of the window lays nothing out again. Scrolling an inner container still does, because its elements' rectangles move.
- `content.js`: 405,346 bytes on `main`, 409,562 bytes here (the glyph shapes and the spread). The string `react` appears 0 times in it.

## Copy fix prompt (task 14): U19 measured in the panel page

Fri 4 Dec 2026, about 14:40 UTC, branch `feat/ext-useful`, by Kiro in the cloud sandbox. Same browser and flags as the spike, the e2e build, the panel opened as a page. Values from the `[copy ...]` lines of `tests/e2e/extension/copyPrompt.spec.ts`.

**U19 ("`navigator.clipboard.writeText` works in the side panel after a click, without the `clipboardWrite` permission"): measured for the panel page opened as a tab; not for the real side panel.**

- The tab was `http://127.0.0.1:41731/shop/cart.html?session=qtoken7f3a#ftoken91c2`, with an image without `alt` and a button without a name.
- Before the click, `navigator.permissions.query({ name: 'clipboard-write' })` in the panel said `granted`. The manifest has no `clipboardWrite` permission.
- A Playwright click on a row's "Copy fix prompt" wrote the clipboard: the test pasted it (Ctrl+V) into a text box in another tab of the same browser and got the 21-line prompt, starting "# Accessibility fix for `http://127.0.0.1:41731/shop/cart.html`". The serious-and-critical button gave a prompt with two sections, "Buttons must have discernible text (Critical)" and "Images must have alternative text (Critical)". Neither token of the address was in either text.
- The status region showed "Copied" twice. The context saw no request from any page or worker between the click and the panel's "Copied the prompt for ..." line.
- The refusal state was made by the test, not by the browser: an init script in the extension's pages replaced `Clipboard.prototype.writeText` with one that rejects with `NotAllowedError`. The panel then showed the alert "Copy failed. The browser did not let Ghost Hunt write to the clipboard. Select the prompt below and copy it by hand." and the prompt in a read-only text box, and announced nothing. When the browser itself refuses (a real side panel without focus, a policy) was not measured.
- Accessibility of the new controls, in the existing specs: axe-core found nothing of any impact in the panel's copied and refused states (`panelAxe.spec.ts`); at 320 CSS px and at 200% text with the refusal shown, nothing scrolled sideways or was cut off (`panelReflowShortcut.spec.ts`); the keyboard-only flow reached both copy buttons, pressed them with Enter, heard "Copied" twice and kept focus on each button (`panelKeyboard.spec.ts`).
- Not measured: the real side panel container, Edge, and paste into an AI assistant.

## Before and after (task 15)

Fri 4 Dec 2026, about 15:00 UTC, branch `feat/ext-useful`, by Kiro in the cloud sandbox. Same browser and flags, the e2e build, the panel opened as a page. Values from the `[since ...]` lines of `tests/e2e/extension/sinceLastHaunt.spec.ts`.

| Step | What the panel showed above the Ledger |
|---|---|
| First Haunt of `before-after.html` (images `#a`, `#b`) | nothing |
| The page's own script removed `#a` and added `#c`; Haunt (same document, same port) | "Since the last Haunt: 1 exorcised, 1 new, 1 still here." and the list "image-alt on #a" |
| Reload of the tab (a new document of the same page, so `#a`, `#b` again); the panel showed the page-changed state; Haunt (new injection) | "Since the last Haunt: 1 exorcised, 1 new, 1 still here." and "image-alt on #c" |
| The tab went to `another-page.html`; Haunt | nothing (1 Ledger row) |

- The section came between the Séance Table and the Ledger in `#main`.
- After the run the panel's `localStorage` and `sessionStorage` held no key. That shows the audit left nothing there; other storage (IndexedDB, `chrome.storage`) was not read by the test, and the code calls none of it.
- Found on the way: the section and the Ledger first shared one React key, and after the reload the panel showed the old section and the new one at once. They have separate keys now; the test would fail on two sections (Playwright's strict mode).
- axe-core found nothing in the panel with the section shown (`panelAxe.spec.ts`), and at 320 CSS px nothing scrolled sideways or was cut off (`panelReflowShortcut.spec.ts`).
- Not measured: the real side panel, and whether the real toolbar click reloads an open panel (which would empty the memory).
