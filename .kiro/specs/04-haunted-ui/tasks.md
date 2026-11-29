# Implementation Plan: Haunted UI

Tasks marked with `*` are optional property-based tests. Do the pure modules (tasks 2-4) before any component, so the components only render. Commit message format: `feat(ui): <what> [04-R<n>]`.

- [ ] 1. Tokens, base styles and shell
  - [ ] 1.1 Write `src/ui/styles/tokens.css` exactly as in `design-system.md`, plus `base.css` (reset, typography, `:focus-visible` ring, 44 px targets, skip link, visually-hidden class, `color-scheme: dark`).
    - _Requirements: 5.1, 5.2, 5.5_
  - [ ] 1.2 Write the shell: `App`, `SkipLink`, `SiteHeader`, `PageNav`, `SiteFooter`, headings and landmarks; `app/index.html` (the tool's entry point; the root `index.html` belongs to the landing page, spec 06) with `lang="en"` and a descriptive `<title>`.
    - _Requirements: 1.1, 1.2_
  - [ ] 1.3 Write `layout.css` (two columns from 1024 px, stacked below, Stage as a named focusable scroll region, no horizontal page scroll at 320 px).
    - _Requirements: 1.3, 1.4, 5.3_
  - [ ] 1.4 Write the token contrast unit test over the "Contrast pairs" list in `design-system.md`, including the added pairs: `--text-muted` (fg-2) on the three surfaces, `--border-control` (line-strong) on the three surfaces as a UI pair, `--action-fg` on `--action-bg-hover` (accent-hover), and `--border-decor` (line) recorded as exempt. The test reads `tokens.css` so a changed hex value is caught.
    - **Property 10: The palette meets contrast**
    - **Validates: Requirements 5.1**
  - [ ] 1.5 Font and icon setup: install `@fontsource-variable/newsreader`, `@fontsource-variable/geist`, `@fontsource-variable/geist-mono` and `lucide-react`; confirm each license in the installed package and add the notices to the credits; write `src/ui/styles/fonts.css` (Latin `wght` files only, `font-display: swap`, as in `design-system.md`); add the added primitives and semantic roles to `tokens.css`; switch components to the semantic names. Check in the Playwright request log that every font request is same-origin, and record the built font size against the ~150 KB target.
    - _Requirements: 5.1, 5.5, 10.1_

- [ ] 2. Marker layout (pure)
  - [ ] 2.1 Write `src/ui/state/markers.ts` (`MARKER_STYLE`, `layoutMarkers`) following the algorithm in design.md. Add `ghostList` and `stageSize` generators to `tests/arbitraries.ts`.
    - _Requirements: 2.2, 2.4, 2.6, 2.7_
  - [ ] 2.2 Write property test for bounds.
    - **Property 1: Markers stay inside the Stage**
    - **Validates: Requirements 2.1, 2.6**
  - [ ]* 2.3 Write property test for determinism.
    - **Property 2: Layout is deterministic**
    - **Validates: Requirements 2.6**
  - [ ] 2.4 Write property test for distinct positions (include 60 ghosts with identical rects).
    - **Property 3: No two markers share a position**
    - **Validates: Requirements 2.6**
  - [ ]* 2.5 Write property test for the cap and counts.
    - **Property 4: The cap is honest**
    - **Validates: Requirements 2.4, 2.7**

- [ ] 3. Filters and announcements (pure)
  - [ ] 3.1 Write `src/ui/state/filters.ts` (`applyFilters`, `announcementText`).
    - _Requirements: 3.2, 3.3_
  - [ ]* 3.2 Write property tests for sub-list, AND/commute/idempotent and identity.
    - **Property 5: Filtering returns an ordered sub-list**
    - **Property 6: Filters combine as AND, are idempotent and commute**
    - **Property 7: "All" is the identity**
    - **Validates: Requirements 3.2**
  - [ ]* 3.3 Write property test for the announcement text.
    - **Property 8: The announcement matches the counts**
    - **Validates: Requirements 3.3**

- [ ] 4. Meter text (pure)
  - [ ] 4.1 Write `src/ui/state/meterText.ts` (`meterText`, `levelChangeText`) using `levelLabel` from spec 01.
    - _Requirements: 4.1, 4.2, 4.3_
  - [ ]* 4.2 Write property test for consistency.
    - **Property 9: Meter text is consistent**
    - **Validates: Requirements 4.1, 4.2, 4.3**

- [ ] 5. Séance Table
  - [ ] 5.1 Write `SeanceTable`, `DemoButtons`, `PasteBox`, `FileInput`, `WidthRadios`, `HauntButton`, with inline validation (`aria-describedby`, `aria-invalid`). Reuse `validateInput` from spec 01. Wire the existing lens bar from spec 02 into this region.
    - _Requirements: 1.5, 9.3_
  - [ ] 5.2 Write `FirstRun` (two sentences, one primary button "Haunt the Cursed Bakery") and `Notices` (sanitizer and external resources).
    - _Requirements: 9.1, 9.6_
  - [ ] 5.3 Write `StatusRegion` and `announce()`; route audit status and filter results through it.
    - _Requirements: 9.2, 3.3_
  - [ ] 5.4 Write `ErrorMessage` and the Retry state for timeout and runner errors.
    - _Requirements: 9.3_

- [ ] 6. Stage, markers and glyphs
  - [ ] 6.1 Build the SVG sprite for the 10 species glyphs (`src/ui/glyphs/`, one `<symbol>` each, as in design-system.md) and the `Glyph` component.
    - _Requirements: 2.2_
  - [ ] 6.2 Write `Stage`, `GhostOverlay` (`aria-hidden`, pointer-events none) and `GhostMarker` (`<button tabindex={-1}>`, label on hover and selection, Escape dismisses, label hoverable and persistent).
    - _Requirements: 2.1, 2.2, 2.3, 2.5_
  - [ ] 6.3 Write `MarkerNotice` ("Showing 60 of N ghosts...") and the "No position on the page" Ledger state.
    - _Requirements: 2.4, 2.7_

- [ ] 7. Ledger and meter
  - [ ] 7.1 (Never color alone: pressed filters also change border and show a check glyph.) Write `Ledger`, `GhostRow` (`<li>`, `<h3 tabindex="-1">`, impact text, WCAG, target, `<code>` snippet, "Show on page"), `LedgerFilters` (`aria-pressed` buttons plus species `<select>`), `ShadowList` (`<details>`), the empty state.
    - _Requirements: 3.1, 3.2, 3.4, 3.5, 3.6, 3.7, 5.4_
  - [ ] 7.2 Wire selection both ways (marker click to row focus, "Show on page" to marker scroll and selected style) with `aria-current` on one row only.
    - _Requirements: 2.3, 3.4_
  - [ ] 7.3 Write `HauntMeter` (`role="meter"` with name, min, max, now, valuetext; visible text; change text after Exorcism; fill transition off under reduced motion).
    - _Requirements: 4.1, 4.2, 4.3_

- [ ] 8. Motion
  - [ ] 8.1 Write `motion.css` (fog drift, ghost bob, meter fill; transform and opacity only, at most three layers) and `MotionToggle` (`aria-pressed`, default from `prefers-reduced-motion`, `localStorage` in `try/catch`, sets `html[data-motion]`).
    - _Requirements: 6.1, 6.2, 6.3_
  - [ ] 8.2 Add the "What automated testing can and can't do" `About` section and the footer privacy sentence.
    - _Requirements: 9.4, 9.5, 10.3_

- [ ] 9. Demo pages
  - [ ] 9.1 Write `cursed-bakery.html`, `haunted-hotel.html` and `seance-blog.html` in `src/demo/` (inline CSS, no scripts, under 20 KB, fictional brands, readable copy). Include on purpose per page: at least one auto-fixable, one assisted and one manual-only ghost.
    - _Requirements: 8.1, 8.2, 8.3, 8.5_
  - [ ] 9.2 Run the audit on each demo (in the app and with the CLI once spec 05 exists), then write the measured ranges into `tests/e2e/budgets.json`. Do not guess them. Check the Sanitizer reports zero removals.
    - _Requirements: 8.2, 8.4, 8.6_

- [ ] 10. Self-audit, privacy and keyboard
  - [ ] 10.1 Write `scripts/audit-self.ts` (or a Playwright spec) that audits the built app (served at `app/` under the base path) in the three states with `AXE_TAGS`, excludes the iframe content, prints every violation, and exits non-zero on serious or critical. Wire `npm run audit:self`. Spec 06 adds the landing page (`/`) to the same script.
    - _Requirements: 7.1, 7.2_
  - [ ] 10.2 Fix every violation found. If a moderate or minor violation stays, write it with the reason in `docs/KNOWN_ISSUES.md`.
    - _Requirements: 7.2_
  - [ ] 10.3 Turn on the `jsx-a11y` recommended rules as errors for `src/ui` and fix them.
    - _Requirements: 7.3_
  - [ ] 10.4 Playwright keyboard-only test of the full flow; write `docs/KEYBOARD.md` (tab order, Escape).
    - _Requirements: 7.4_
  - [ ] 10.5 Playwright privacy test: record all requests during demo, paste, Exorcism and download; fail on any non-same-origin request.
    - _Requirements: 10.1, 10.2_
  - [ ] 10.6 Create `docs/MANUAL_A11Y_CHECK.md` with a short script (open, Haunt a demo, read the meter, move through the Ledger, apply a fix, hear the summary). A human runs it once and records tool, browser and date. Do not fill the record in for them.
    - _Requirements: 7.5_

- [ ] 11. Checkpoint
  - `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:e2e`, `npm run audit:self` green.
  - Take screenshots to `docs/media/`: first-run, Haunted Cursed Bakery with markers, Ledger, meter before and after, color-vision lens (flashlight only if its stretch task shipped).
  - Zoom to 200% and 400% and check by hand. Check the Escape behavior on a marker label.
  - Record in `docs/KIRO_USAGE.md` how the UI specs and the design-system steering file were used (did Kiro follow the tokens without being told again?).

- [ ] 12. [STRETCH] Forced colors
  - [ ] 12.1 Write `forced-colors.css` and a Playwright run with `forcedColors: 'active'`.
    - _Requirements: 11.1, 11.2_

- [ ] 13. [STRETCH] Deep links
  - [ ] 13.1 Write `src/ui/state/urlState.ts` (`formatHash`, `parseHash`) and wire it to demo, width and selected ghost.
    - _Requirements: 12.1, 12.2_
  - [ ]* 13.2 Write property test for the round trip and garbage input.
    - **Property 11: Deep links round-trip**
    - **Validates: Requirements 12.1**

- [ ] 14. [STRETCH] Dissolve animation
  - [ ] 14.1 Dissolve a marker when its ghost disappears after an Exorcism (opacity and transform, at most 400 ms, skipped when motion is reduced); announce "N ghosts exorcised".
    - _Requirements: 13.1, 13.2_
