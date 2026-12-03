# Implementation Plan: Lenses

Depends on spec 01 tasks 1-8 (scaffold, types, runner, AuditFrame). `*` = optional property-based test. Tasks tagged [STRETCH] (flashlight and keyboard candles, tasks 4, 5, 6.4, 6.5, 8.2, 9, 10) wait until every MVP task in specs 01-06 is green; see the cut order in `product.md`. Since 2026-12-03 (spec 07, the browser extension, is the primary product) every lens task is [STRETCH] too: tasks 2, 3, 6, 7, 8 and 11 wait for spec 07's gate. Only task 1, the color utilities that Exorcism uses, stays MVP. Commit format: `feat(lenses): <what> [02-R<n>]`.

- [ ] 1. Color utilities
  - [ ] 1.1 Write `src/core/color.ts` (`parseColor`, `toHex`, `relativeLuminance`, `contrastRatio`).
    - Add `rgb` and `hexColor` generators to `tests/arbitraries.ts` (hexColor must also yield invalid strings).
    - _Requirements: 9.1, 9.2, 9.3_
  - [ ] 1.2 Write property test for formatting and parsing.
    - **Property 9: Color formatting round trip**
    - **Validates: Requirements 9.1, 9.3**
  - [ ] 1.3 Write property tests for contrast and luminance.
    - **Property 7: Contrast ratio laws**
    - **Property 8: Luminance bounds and monotonicity**
    - **Validates: Requirements 9.2**

- [ ] 2. [STRETCH] Lens state
  - [ ] 2.1 Add the lens limits to `src/core/constants.ts` and write `src/lenses/lensState.ts` (`DEFAULT_LENS_STATE`, `clamp`, `normalizeLensState`, `describeLenses`).
    - _Requirements: 1.3, 1.4, 2.3, 4.4_
  - [ ]* 2.2 Write property test for clamping.
    - **Property 1: Clamping keeps every lens value in range**
    - **Validates: Requirements 2.3, 4.4**

- [ ] 3. [STRETCH] Color vision simulation
  - [ ] 3.1 Write `src/lenses/cvd.ts` (`MATRICES`, `simulateColor`, `matrixToSvgValues`, `contrastUnderSimulation`) using the matrices in design.md, applied in linear RGB.
    - _Requirements: 3.1, 3.3, 3.4, 3.5, 3.6_
  - [ ]* 3.2 Write property tests for the matrices and simulation.
    - **Property 2: Matrix rows sum to one**
    - **Property 3: Neutral grays stay neutral**
    - **Property 4: Simulated colors are valid**
    - **Property 5: Achromatopsia is gray**
    - **Validates: Requirements 3.3, 3.4, 3.5**
  - [ ]* 3.3 Write property test for the contrast helper.
    - **Property 13: Contrast under simulation is well-formed**
    - **Validates: Requirements 3.6**
  - [ ] 3.4 Write `LensFilters` (hidden SVG with one filter per type, `color-interpolation-filters="linearRGB"`, no `display: none`) generated from `matrixToSvgValues`.
    - _Requirements: 3.2_
  - [ ]* 3.5 Write property test for the SVG values.
    - **Property 6: The SVG filter is generated from the matrices**
    - **Validates: Requirements 3.2**

- [ ] 4. [STRETCH] Runner extension for tabbables (keyboard candles lens)
  - [ ] 4.1 Extend `src/runner/runner.js` to collect `tabbables` as described in design.md and add the optional field to the zod `RunnerMessageSchema`.
    - Spec 01 tests must still pass unchanged.
    - _Requirements: 5.2_

- [ ] 5. [STRETCH] Tab order (keyboard candles lens)
  - [ ] 5.1 Write `src/core/tabOrder.ts` (`orderTabbables`, `keyboardNotes`).
    - Add the `tabbableList` generator (duplicate tabindex values, negatives, nulls, distinct docIndex).
    - _Requirements: 5.1, 5.4_
  - [ ]* 5.2 Write property tests for ordering.
    - **Property 10: Tab order shape**
    - **Property 11: Tab order ignores input order and is stable**
    - **Validates: Requirements 5.1**
  - [ ]* 5.3 Write property test for notes.
    - **Property 12: One note per positive tabindex**
    - **Validates: Requirements 5.4**

- [ ] 6. [STRETCH] Lens UI
  - [ ] 6.1 Write `LensBar` (one toggle button with `aria-pressed` per built lens, summary line, "Reset lenses"), wired to one `LensState` in `src/ui/state`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_
  - [ ] 6.2 Write `LowVisionControls` (two labelled ranges with visible values) and apply `filter: blur() contrast()` to the iframe element; add the caption.
    - _Requirements: 2.1, 2.2, 2.4_
  - [ ] 6.3 Write `CvdSelect` (radio group) and apply `filter: url(#ghost-cvd-<type>)` to the iframe element; show a notice if the filter cannot apply.
    - _Requirements: 3.1, 3.2_
  - [ ] 6.4 [STRETCH] Write `Flashlight` (overlay with CSS variables, pointer tracking on the Stage wrapper, X/Y/radius range inputs, `pointer-events: none`).
    - _Requirements: 4.1, 4.2, 4.3, 4.4_
  - [ ] 6.5 [STRETCH] Write `CandleLayer` (SVG trail and numbered candles, `aria-hidden`, not focusable) and `KeyboardList` (`<ol>` with position, tag or role, name; notes for positive tabindex; the markup-versus-browser caveat; the 200 cap message).
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.7_

- [ ] 7. [STRETCH] Ledger swatch data
  - [ ] 7.1 Expose a `swatchesFor(ghost, cvdType)` helper that returns fg/bg colors, `normal` and `simulated` ratios (or an "unavailable" value) for `color-contrast` ghosts, for spec 04's Ledger to render.
    - _Requirements: 3.6_

- [ ] 8. [STRETCH] E2E
  - [ ] 8.1 Playwright: toggles and `aria-pressed`; the CVD filter reference on the iframe; the lens bar has no serious or critical axe violations.
    - _Requirements: 1.1, 3.2_
  - [ ] 8.2 [STRETCH] Playwright, once tasks 6.4 and 6.5 are done: flashlight X input changes the CSS variable; fixture with N tabbables and one `tabindex="5"` gives N candles, N list items and one note.
    - _Requirements: 4.2, 5.3, 5.4, 5.5_
  - [ ] 8.3 Add a Firefox project to `playwright.config.ts` limited to the lens tests, and a pixel-sample test: a solid color block under each color-vision filter matches `simulateColor` within the recorded tolerance in Chromium and Firefox. Name the supported browsers (current Chrome, Edge, Firefox; Safari best effort) in the About section.
    - _Requirements: 3.7_

- [ ] 9. [STRETCH] Focus visibility and phantom ghosts
  - [ ] 9.1 Write `src/lenses/focusVisibility.ts` and the runner snapshot step.
    - _Requirements: 6.1, 6.2, 6.3_
  - [ ]* 9.2 Write property test.
    - **Property 14: Focus indicator comparison**
    - **Validates: Requirements 6.1**
  - [ ] 9.3 Add the "Detect missing focus indicators" option, the phantom ghosts (`heuristic: true`) and the Ledger and Report labels.
    - _Requirements: 7.1, 7.2, 7.3_

- [ ] 10. [STRETCH] Shareable lens link
  - [ ] 10.1 Write `src/lenses/lensHash.ts` and apply the hash on load.
    - _Requirements: 8.1, 8.2, 8.3_
  - [ ]* 10.2 Write property test.
    - **Property 15: Lens hash round trip**
    - **Validates: Requirements 8.1, 8.2**

- [ ] 11. [STRETCH] Checkpoint
  - `npm run lint`, `npm run typecheck`, `npm run test` green; record a 20-second screen capture of each lens for the demo video (see `docs/DEMO_SCRIPT.md`).
