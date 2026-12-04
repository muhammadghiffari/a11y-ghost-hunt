# Implementation Plan: Browser Extension

Depends on spec 01 (core, `RunnerPayloadSchema`, `mapResults`, `buildReport`), spec 04 (`Ledger`, `layoutMarkers`, tokens and styles) and spec 05 (the CI jobs). Task 0 runs before anything else. The tasks are ordered so that something can be demonstrated after each one; each task ends with its demo and its verification command. Task 4 is the gate, a decision point at a fixed time. Every top-level task carries a tag: [MVP] tasks (0 to 8) must ship; [STRETCH] tasks (9 to 12) start only if the gate passes.

`*` = optional property-based test. Commit format: `feat(ext): <what> [07-R<n>]`, with `Spec 07 task <M>` in the body. Ground rules that bite here: no new dependency without the owner's approval of its name, version, license and install script (task 1.1); `.gitignore` is edited only with the owner's go-ahead; read the relevant `SKILL.md` in `.kiro/skills` (`modern-web-guidance`, `motion-design`) before the panel's UI and motion work; specs are not edited from a build branch, so design changes go to `docs/SPEC_CHANGES.md` as proposals, and spike results and the gate decision go to `docs/EXTENSION_LOG.md`.

- [ ] 0. [MVP] Spike: measure the four risky parts first (time box about 1 hour)
  - Install Chromium for Playwright (`npx playwright install chromium`). Build the smallest throwaway extension that can answer the questions below: a manifest with `activeTab`, `scripting` and `sidePanel`; the service worker of design.md; a `panel.html` that injects `axe.min.js` and a small content script into a tab, connects a port, runs axe-core and prints the ghost count; and an e2e variant with `host_permissions: ["http://127.0.0.1/*"]`. Write `tests/e2e/extension/spike.spec.ts`. Tasks 1 to 3 replace the throwaway code and keep this test green, as spec 01 task 6.0 did for the sandbox.
  - For each question, write pass or fail and what was measured (the command, the browser version, headless or headed, the output seen) in `docs/EXTENSION_LOG.md` under "Spike results", and list the U ids of design.md ("Unverified browser behaviour") that the answer settles. Write "not measured" for anything not measured. If an answer changes the design, write the change as a proposal in `docs/SPEC_CHANGES.md` before task 1.
  - **S1. Can Playwright load the unpacked extension in a persistent context, and how does an e2e test open the side panel?**
    - Measure: launch `chromium.launchPersistentContext` with `--disable-extensions-except=<e2e build>` and `--load-extension=<e2e build>`, headless first (with and without `channel: 'chromium'`), headed only if headless fails; wait for the service worker and read the extension id from its URL. Open `chrome-extension://<id>/panel.html?tab=<tabId>` as a page, with `<tabId>` from `chrome.tabs.query` run in the service worker. From `serviceWorker.evaluate`, call `chrome.sidePanel.setOptions` with a query string in `path`, then `chrome.sidePanel.open({ tabId })`, and record both outcomes. From the panel page, inject into the test tab, connect the port and run axe-core.
    - Pass: the extension loads in this sandbox (record the mode that worked) and the panel page, opened as a tab, audits the test tab. Fail: otherwise. Either way, record the exact error of `sidePanel.open` without a user gesture.
    - Settles: U1, U2, U5 (the path only), U16, U29, U30, U31.
  - **S2. Does injection work on a page with a strict Content-Security-Policy?**
    - Measure: with `context.route`, serve one page whose response header is `Content-Security-Policy: default-src 'none'; script-src 'none'; style-src 'none'; img-src 'none'; require-trusted-types-for 'script'` and one page with the same policy in a `<meta>`. In each, an init script in the page's own world records `securitypolicyviolation` events. Inject `axe.min.js` and the content script, run axe-core, draw one marker in a closed shadow root styled only with `style.setProperty`, take Playwright's aria snapshot of the page before and after, and screenshot the marker.
    - Pass: axe-core returns results on both pages, the marker's pixels show at the expected place, the Extension causes no violation event, and the aria snapshot is unchanged. Fail: otherwise.
    - Settles: U8, U9, U22 (partly).
  - **S3. How does an automated test satisfy `activeTab`, which needs a user gesture?**
    - Strategy to confirm: the e2e build of design.md, "Testing the click": the release manifest plus `host_permissions: ["http://127.0.0.1/*"]` and an " (e2e)" name, with no code difference. Tests open the panel page as a tab.
    - Measure: (a) with the e2e build, `executeScript` into pages on `http://127.0.0.1` at two different ports succeeds with no click; (b) with the release build, the same call fails, and its message is recorded, which shows that the release needs the user's click; (c) a first version of `checkReleaseBundle` reports nothing for the release build and reports the host permission and the name for the e2e build, so the check proves the hook is absent from the release bundle and can fail; (d) `chrome.tabs.query({ url: 'http://127.0.0.1/*' })` in the service worker returns the test tab.
    - Pass: (a) to (d) hold. Fail: any of them does not. Record the real click and Grant as "not measured", because the spike has no expected way to click the browser's toolbar (U2); they move to manual check M1 (task 7.5).
    - Settles: U39. Records U3 and U6 as not measured.
  - **S4. What are the limits for same-origin iframes, cross-origin iframes and open and closed shadow roots?**
    - Measure: a page on `http://127.0.0.1` with four `<img>` elements without `alt`: one in a same-origin `<iframe>`, one in a cross-origin `<iframe>` from `http://localhost` (another origin, with no permission in the e2e build), one in an open shadow root and one in a closed shadow root. Inject with `allFrames: true` and record whether the call rejects; if it does, inject into frame 0 only. Run axe-core with `AXE_RUN_OPTIONS`. Record which of the four `image-alt` ghosts appear and their targets, whether `frame-tested` lists the cross-origin frame as needing review, and how long the audit took.
    - Pass: the same-origin frame and the open shadow root are audited, the cross-origin frame shows as a `frame-tested` Shadow, and the audit ends within `EXT_AUDIT_TIMEOUT_MS`; a missed closed shadow root is the expected limit, not a failure. Fail: anything else (record what happened).
    - Settles: U12, U13 (with a host permission standing in for the Grant), U14, U15.
  - Extra, only if the hour allows; otherwise write "not measured": **S5** the browser's error messages for `chrome://version`, `about:blank` and a PDF (U11); **S6** a Blob download from the panel page opened as a tab (U18); **S7** whether the content script sees the port disconnect when the panel page closes (U17).
  - Result table. The spike writes its results in `docs/EXTENSION_LOG.md`; until it has run, every row here reads "not measured".

    | Question | Result | What was measured |
    |---|---|---|
    | S1 Playwright and the side panel | not measured (the spike has not run) | not measured |
    | S2 strict CSP | not measured (the spike has not run) | not measured |
    | S3 `activeTab` in tests | not measured (the spike has not run) | not measured |
    | S4 frames and shadow roots | not measured (the spike has not run) | not measured |
    | S5, S6, S7 (extra) | not measured (the spike has not run) | not measured |

  - Demo: the throwaway extension prints a real ghost count for a page. Verify: `npx playwright test tests/e2e/extension/spike.spec.ts`.
  - _Requirements: 1.1, 2.1, 2.2, 2.9, 3.5, 10.4_

- [ ] 1. [MVP] Extension skeleton, build and CI artifact
  - [ ] 1.1 Ask the owner to approve `@types/chrome` 0.3.9 (design.md, "Release check and build", item 7) and the `.gitignore` lines `dist-ext/` and `dist-ext.zip`. Without the approval, write `src/extension/chrome.d.ts` for the calls used, and leave `.gitignore` to the owner. Add the constants of design.md to `src/core/constants.ts`.
    - _Requirements: 10.1_
  - [ ] 1.2 Write `src/extension/manifest.ts` (release and e2e variants), `src/extension/release.ts` (`checkReleaseBundle`) and `scripts/build-ext.mjs` as in design.md: the panel with Vite, the service worker and content script with esbuild, the axe-core copy, `NOTICES.txt` and `LICENSE`, the manifest, the release check, and the deterministic zip written with `node:zlib`. Add the npm scripts `build:ext` and `build:ext:e2e`. Unit test for the zip writer (entries, CRC, fixed timestamps, two builds byte-identical).
    - _Requirements: 1.1, 6.1, 10.1, 10.2, 10.4_
  - [ ] 1.3 Write the example-based test for the manifest.
    - **Property 1: The release manifest asks for exactly the allowed permissions**
    - **Validates: Requirements 1.1, 6.1, 10.2**
  - [ ] 1.4 Write the example-based test over both builds.
    - **Property 12: The release build carries no e2e hook**
    - **Validates: Requirements 10.2, 10.4**
  - [ ] 1.5 Write `background.ts` as in design.md, and the panel shell: `panel.html`, `main.tsx` and `PanelApp` with the skip link, the header (the wordmark as the `<h1>`, `MotionToggle`), `<main id="main">` with the Séance Table region ("Page: " and the Report target when the tab's URL is visible), and the footer; tokens, fonts and the shared styles.
    - _Requirements: 1.2, 4.1, 4.2_
  - [ ] 1.6 CI: in the existing `build` job, run `npm run build:ext` and upload `dist-ext.zip` as the artifact `extension`; in the existing `e2e` job, run the `extension` Playwright project (persistent context, e2e build). Add no job, so the six required jobs stay the same; the web app's jobs keep passing.
    - _Requirements: 10.3_
  - Demo (by hand): Load unpacked from `dist-ext/` and click the button; the side panel should open for that tab (U3 to U5). Verify: `npm run verify && npm run build:ext && npx playwright test --project=extension`.

- [ ] 2. [MVP] Audit the active tab and show the Ledger
  - [ ] 2.1 Write `src/extension/tabTarget.ts` (`classifyTab`, `reportTarget`), the `pageUrl` generator and the unit cases of design.md.
    - _Requirements: 1.6, 5.2, 7.1_
  - [ ] 2.2 Write property test for the report target.
    - **Property 7: The report target is origin plus path at a positive whole width**
    - **Validates: Requirements 5.2**
  - [ ] 2.3 Write property test for tab classification.
    - **Property 9: Restricted pages are never injected**
    - **Validates: Requirements 7.1**
  - [ ] 2.4 Write `src/extension/messages.ts` (both schemas, `acceptContentMessage`).
    - _Requirements: 2.4, 2.8_
  - [ ] 2.5 Write property test for message acceptance (`numRuns` 1000).
    - **Property 3: Only the panel's own port, with the current Run id, is heard**
    - **Validates: Requirements 2.4, 2.8**
  - [ ] 2.6 Write `content/main.ts` and `content/audit.ts` (`AXE_RUN_OPTIONS`, `AXE_CONTEXT`, `toRunnerPayload`, the element map, busy, not HTML) and the `axeLikeResults` generator.
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6, 2.9, 7.4_
  - [ ] 2.7 Write property test for the payload (`numRuns` 1000).
    - **Property 2: The payload carries only what the Report needs**
    - **Validates: Requirements 2.3, 6.2**
  - [ ] 2.8 Write property test for ghost ids.
    - **Property 4: Ghost ids agree between the page and the panel**
    - **Validates: Requirements 2.5, 3.6**
  - [ ] 2.9 Write `usePanelAudit` (tab, inject, connect, run, accept, map, report, timeout, page changed) and render spec 04's `Ledger` in the panel, with the status announcements and the frames notice. e2e: haunting the Cursed Bakery demo served on `127.0.0.1` lists `image-alt` and `color-contrast` ghosts and a count equal to `report.counts.total`; a page that serves its content only with a session cookie set by the test is audited; the Haunt button audits again on the same page.
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 2.4, 2.5, 2.7, 2.8, 2.9, 4.1, 4.3, 4.4_
  - Demo: click the button on a website; the side panel lists its ghosts with the Haunting Level (in the e2e build, on the test host, without the click). Verify: `npm run verify && npm run build:ext && npx playwright test --project=extension`.

- [ ] 3. [MVP] Ghost markers on the page
  - [ ] 3.1 Write `content/overlayModel.ts`.
    - _Requirements: 3.3, 3.8, 4.4_
  - [ ]* 3.2 Write property test for the overlay model.
    - **Property 5: Markers follow layoutMarkers and the filters**
    - **Validates: Requirements 3.3, 3.8, 4.4**
  - [ ] 3.3 Write property test for the rings, with the check that every overlay color equals its token in `tokens.css`.
    - **Property 6: Marker rings stay visible on any background**
    - **Validates: Requirements 3.4, 8.5**
  - [ ] 3.4 Write `content/overlay.ts` (host, closed shadow root, CSSOM only, rings, ghost silhouette, chip, re-measure, show, clear, removal on disconnect) and wire the filters, "Show on page" and "Clear ghosts from the page" from the panel. Export the `GHOST` path from `GlyphSprite.tsx` without changing the web app's rendering.
    - _Requirements: 3.1, 3.2, 3.5, 3.6, 3.7, 3.9, 3.10, 3.11, 4.5_
  - [ ] 3.5 e2e: markers drawn (the panel's count and a screenshot); the fixture's aria snapshot is the same with and without markers; a second audit with markers on the page gives the same ids; "Show on page" scrolls without moving focus and the row gets `aria-current`; markers follow an inner scroll container; a fixture with more than 60 ghosts shows the cap notice.
    - _Requirements: 3.2, 3.6, 3.7, 3.8, 3.11, 4.5_
  - Demo: the ghosts appear on the live page, and "Show on page" takes you to one. Verify: `npm run verify && npm run build:ext && npx playwright test --project=extension`.

- [ ] 4. [MVP] GATE: decision point at Fri 4 Dec 2026 06:00 WIB (Thu 3 Dec 23:00 UTC)
  - This happens at a fixed time, not after task 3. At that time check: tasks 0 to 3 are done (the extension core: audit, overlay, side panel), their verification commands passed, and the six CI jobs are green on the pull request.
  - Green: continue with tasks 5 to 8, then the stretch tasks 9 and 10, then 11.
  - Not green: cut live mode and the Exorcism preview (tasks 9 to 11 are not started); finish tasks 5 to 8 as far as time allows; ship the Extension as an alpha beside the web app (the README and the landing page call it "alpha", and the web app stays the demo).
  - Record the time, the state of tasks 0 to 3 and the decision in `docs/EXTENSION_LOG.md` under "Gate decision". The hackathon deadline is Fri 4 Dec 2026 2:00 PM PT (Sat 5 Dec 05:00 WIB).

- [ ] 5. [MVP] Failure handling
  - [ ] 5.1 Write `src/extension/injectionErrors.ts` (`classifyInjectionError` with the pattern table from the spike's S5 answer, or only the fallback if S5 was not measured) and the `browserErrorMessage` generator.
    - _Requirements: 7.2, 7.3_
  - [ ]* 5.2 Write property test for failure messages.
    - **Property 10: Every injection failure gets a plain message**
    - **Validates: Requirements 7.2, 7.3, 7.6**
  - [ ] 5.3 Panel states for every row of design.md's Error Handling table (alert region, next step, "Try the audit again"). Unit tests with a fake port: `AXE_FAILED`, `BUSY`, timeout, disconnect. e2e: a restricted URL, the strict-CSP fixture, an SVG document.
    - _Requirements: 2.8, 7.1, 7.3, 7.4, 7.5, 7.6, 7.7_
  - Demo: `chrome://extensions` gives the plain message instead of an error. Verify: `npm run verify && npm run build:ext && npx playwright test --project=extension`.

- [ ] 6. [MVP] Export, privacy statement, limits and README
  - [ ] 6.1 Export from the panel (the Ledger's downloads with the Extension's Report target) and the note of Requirement 5.4. e2e: download both files, `parseReport` passes, the target name has no query.
    - _Requirements: 5.1, 5.3, 5.4_
  - [ ] 6.2 Write `privacyText.ts`, `limitsText.ts`, `PrivacySection` and `LimitsSection`, and the README sections "Browser extension" (the Load unpacked steps of design.md and who publishes releases), "Privacy and permissions" and the limits.
    - _Requirements: 6.3, 6.4, 9.1, 9.3, 10.5_
  - [ ] 6.3 Write the example-based test for the statement.
    - **Property 8: The privacy statement matches the manifest and the README**
    - **Validates: Requirements 6.3, 6.4**
  - [ ] 6.4 Write the example-based test for the copy.
    - **Property 11: The copy states the limits and claims no compliance**
    - **Validates: Requirements 9.1, 9.2**
  - [ ] 6.5 e2e request recorder: haunting, "Show on page", a filter change and both downloads make no request from the Extension (U25).
    - _Requirements: 2.2, 6.2_
  - After this task, spec 06 tasks 6.2 and 8.2 can point the landing page at the Extension.
  - Demo: export the report of a live page, and read the statement in the panel. Verify: `npm run verify && npm run build:ext && npx playwright test --project=extension`.

- [ ] 7. [MVP] Accessibility of the extension's own UI
  - [ ] 7.1 e2e: axe-core with `AXE_TAGS` on the panel in its idle, auditing, results and error states finds nothing serious or critical.
    - _Requirements: 8.3_
  - [ ] 7.2 e2e keyboard only: haunt, move through the Ledger, "Show on page", change a filter, download a report; no keyboard trap. Put `src/extension/panel` under the jsx-a11y lint rules.
    - _Requirements: 8.2, 8.6_
  - [ ] 7.3 e2e with `reducedMotion: 'reduce'` and with the panel's toggle: no transition runs, and "Show on page" jumps.
    - _Requirements: 8.4_
  - [ ] 7.4 e2e: the panel reflows at 320 CSS px and works at 200% text zoom; the manifest declares the `_execute_action` command.
    - _Requirements: 4.6, 8.1, 8.5_
  - [ ] 7.5 Write `docs/MANUAL_EXTENSION_CHECK.md` with the checks M1 to M5 of design.md, and add the Side panel to `docs/MANUAL_A11Y_CHECK.md`. A human runs both and records the tool, browser and date; do not fill in the records for them.
    - _Requirements: 8.7, 9.3_
  - Demo: the whole flow by keyboard. Verify: `npm run verify && npm run build:ext && npx playwright test --project=extension`.

- [ ] 8. [MVP] Checkpoint and release
  - `npm run verify`, `npm run build:ext` and `npm run test:e2e` green, the six CI jobs green, and the `extension` artifact holds `dist-ext.zip`.
  - A human runs `docs/MANUAL_EXTENSION_CHECK.md`, then publishes a GitHub release with `dist-ext.zip` (marked alpha if the gate cut anything). The agent does not publish releases.
  - Record in `docs/KIRO_USAGE.md` how this spec was used and what the spike changed.

- [ ] 9. [STRETCH] Live mode
  - [ ] 9.1 Write `content/liveSchedule.ts` and the `liveEvents` generator.
    - _Requirements: 11.2, 11.3, 11.4_
  - [ ]* 9.2 Write property test for the scheduler.
    - **Property 13: Live audits respect the debounce, the interval, visibility and stops**
    - **Validates: Requirements 11.2, 11.3, 11.4**
  - [ ] 9.3 Write `content/live.ts` and the panel's Live mode toggle. e2e: Live mode is off by default and after a reload; with it on, a fixture that adds an image without `alt` after load gets a new ghost.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

- [ ] 10. [STRETCH] Exorcism preview with undo and Copy fix
  - [ ] 10.1 Write `content/preview.ts` (`previewOnPage`, `undoOnPage`) and the panel's "Preview fix" and "Undo preview" with the notes of Requirements 12.2 and 12.6. e2e: preview, undo, and a reload that discards a preview.
    - _Requirements: 12.1, 12.2, 12.3, 12.5, 12.6_
  - [ ]* 10.2 Write property test for undo.
    - **Property 14: Undo restores every attribute a preview changed**
    - **Validates: Requirements 12.2, 12.3, 12.5**
  - [ ] 10.3 Write `copyFixText` and "Copy fix", with the clipboard failure state.
    - _Requirements: 12.4_
  - [ ]* 10.4 Write property test for the copied text.
    - **Property 15: Copy fix text names the element and both values**
    - **Validates: Requirements 12.4**

- [ ] 11. [STRETCH] Live mode polish
  - [ ] 11.1 Show and announce the fixed, remaining and new counts and the level change after each live audit; keep the selected ghost while its id exists.
    - _Requirements: 13.1, 13.2_
  - [ ]* 11.2 Write property test for the summary.
    - **Property 16: The live summary matches the diff**
    - **Validates: Requirements 13.1**

- [ ] 12. [STRETCH] Backend ideas, as proposals only
  - Write each backend idea as a proposal in `docs/SPEC_CHANGES.md`: what it would send, why, and how it stays off by default. No code until the owner approves a requirement for it.
    - _Requirements: 14.1, 14.2, 14.3_

- [x] 13. [STRETCH] Markers you can tell apart (the owner's request of 2026-12-04)
  - [x] 13.1 Move the species shapes into `src/ui/glyphs/glyphShapes.ts` (plain data, no React); `GlyphSprite.tsx` draws from it with byte-identical markup, so the web app does not change.
    - _Requirements: 15.1_
  - [x] 13.2 `overlay.ts` draws each marker's species glyph from those shapes, with lines at least `OVERLAY_GLYPH_MIN_LINE_PX` wide; rings, sizes and borders unchanged (Property 6 stays green).
    - _Requirements: 15.1, 3.3, 3.4_
  - [x] 13.3 `spreadMarkers` in `overlayModel.ts`, and Property 5 updated for it.
    - _Requirements: 15.2, 15.3, 15.4_
  - [x] 13.4 Write property test for the spread.
    - **Property 17: Markers do not overlap when the page has room**
    - **Validates: Requirements 15.2, 15.3, 15.4**
  - [x] 13.5 e2e (`markerShapes.spec.ts`): ten species at the minor size give ten different pictures; a list of six small links and a row of five 10 px dots give no overlapping markers, all inside the page, in the same places on a second audit. Record the overlap numbers before and after in `docs/EXTENSION_LOG.md`.
    - _Requirements: 15.1, 15.2, 15.3, 15.4_
  - Demo: the owner's two cases look like the Ledger, one marker per ghost, none on top of another. Verify: `npm run verify && npm run build:ext && npx playwright test --project=extension`.

- [x] 14. [STRETCH] Copy fix prompt (the owner's request of 2026-12-04)
  - [x] 14.1 Write `src/extension/fixPrompt.ts` (`fixPromptText`, `severeGhosts`, `promptAddress`) and its unit tests.
    - _Requirements: 16.1, 16.2, 16.4_
  - [x] 14.2 Write property test for the prompt.
    - **Property 18: The fix prompt names the page without its query and stays under the cap**
    - **Validates: Requirements 16.1, 16.2, 16.4**
  - [x] 14.3 The panel: `useCopyPrompt`, `CopyPromptButton` in each row and `SeverePromptControls` above the list, through optional props of `Ledger` and `GhostRow`; "Copied" in the status region; the refusal in an alert with the text shown; the note of 16.5. Unit tests with a fake clipboard.
    - _Requirements: 16.1, 16.2, 16.3, 16.5_
  - [x] 14.4 e2e: both buttons write the clipboard (read back by pasting), no request while copying, the refusal state; the panel's axe, 320 px, 200% text and keyboard-only specs cover the new controls.
    - _Requirements: 16.3, 8.2, 8.3, 4.6_
  - Demo: copy a ghost's prompt from the panel and paste it into an assistant. Verify: `npm run verify && npm run build:ext && npx playwright test --project=extension`.

- [x] 15. [STRETCH] Before and after (the owner's request of 2026-12-04)
  - [x] 15.1 Write `src/extension/sinceLastHaunt.ts` (`hauntMemory`, `sinceLastHaunt`, `sinceLastHauntText`) and its unit tests.
    - _Requirements: 17.2, 17.3_
  - [x] 15.2 Write property test for the comparison.
    - **Property 19: Since the last Haunt matches the diff of the same page**
    - **Validates: Requirements 17.2, 17.3**
  - [x] 15.3 The panel: the memory in `usePanelAudit`'s controller only, `since` in the result, `SinceLastHauntSection` above the Ledger. Unit tests with a fake port.
    - _Requirements: 17.1, 17.2, 17.3_
  - [x] 15.4 e2e: a fixture whose DOM is changed between two Haunts, a reload of the same page, another page; the panel axe and 320 px specs include the section.
    - _Requirements: 17.1, 17.2, 17.3_
  - Demo: fix one ghost in the page, Haunt again, and read "Since the last Haunt: 1 exorcised". Verify: `npm run verify && npm run build:ext && npx playwright test --project=extension`.
