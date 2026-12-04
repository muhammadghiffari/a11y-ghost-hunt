# Implementation Plan: Exorcism

Depends on spec 01 (tasks 1-8, 10) and spec 02 task 1 (`core/color.ts`). `*` = optional property-based test. Commit format: `feat(exorcism): <what> [03-R<n>]`.

- [ ] 1. Types and contrast math
  - [ ] 1.1 Write `src/exorcism/types.ts` and `src/exorcism/contrast.ts` (`rgbToHsl`, `hslToRgb`, `fixForeground` with the 0.5-step scan).
    - _Requirements: 2.1_
  - [ ] 1.2 Write property tests for the contrast fix.
    - **Property 3: Contrast fix meets the target**
    - **Property 4: Contrast fix is the identity when passing, and idempotent**
    - **Property 5: Contrast fix never lowers contrast**
    - **Validates: Requirements 2.1, 6.2**

- [ ] 2. Selector resolution, validation and guidance
  - [ ] 2.1 Write `src/exorcism/select.ts` (`resolveSingle`, `headSelectorProblem`), always on the audit document from spec 01's `buildAuditDocument`.
    - _Requirements: 1.3, 6.4_
  - [ ] 2.2 Write `src/exorcism/validate.ts` (`validateInput`).
    - _Requirements: 3.2, 3.3, 3.4_
  - [ ]* 2.3 Write property tests for input validation.
    - **Property 8: Blank input is rejected, valid input is written verbatim**
    - **Property 9: Language and length validation**
    - **Validates: Requirements 3.2, 3.3, 3.4**
  - [ ] 2.4 Write `src/exorcism/guidance.ts` covering every rule id in `axe-rules-cheatsheet.md` plus the fallback; unit test that every cheatsheet rule id has an entry.
    - _Requirements: 4.1, 4.2_
  - [ ] 2.5 Unit test for selector drift: a page whose head has several `<meta>` elements and a `meta-viewport` ghost with a positional selector; the plan resolves it against the audit document and the viewport recipe fixes the right element. A head selector that matches two elements is manual with a reason.
    - _Requirements: 1.3_

- [ ] 3. Plan
  - [ ] 3.1 Write the recipe table and `planExorcism` in `src/exorcism/plan.ts` including downgrade reasons and prefill.
    - Add the `exorcismScenario` generator to `tests/arbitraries.ts`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 3.5_
  - [ ] 3.2 Write property tests for the plan.
    - **Property 1: The plan has one item per ghost, in order, with the table's mode**
    - **Property 2: Selectors that do not resolve to one element are never edited**
    - **Validates: Requirements 1.1, 1.2, 1.3, 6.4**

- [ ] 4. Auto recipes
  - [ ] 4.1 Write the inline-style helper and the recipes `contrastFg`, `linkUnderline`, `viewportZoom`, `tabindexFix`, `scrollableFocus` in `src/exorcism/recipes/`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - [ ]* 4.2 Write property tests for the viewport and tabindex recipes.
    - **Property 6: Viewport fix removes only the blocking declarations**
    - **Property 7: Tabindex fix never leaves a positive value**
    - **Validates: Requirements 2.3, 2.4**
  - [ ] 4.3 Table-driven unit tests with a concrete before/after for each recipe.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [ ] 5. Assisted recipes
  - [ ] 5.1 Write `htmlLang`, `docTitle` (adds or fills `<title>`), `imgAlt` (decorative or text) and `ariaLabel` recipes using only validated user input.
    - _Requirements: 3.1, 3.3_

- [ ] 6. Apply and revert
  - [ ] 6.1 Write `applyPlan` and `revertChanges` in `src/exorcism/apply.ts` (single parse, re-resolve each element, collect changes and skipped items, serialize with spec 01's serializer).
    - _Requirements: 5.1, 6.1, 6.2, 6.3, 6.4, 6.5_
  - [ ] 6.2 Write property tests for the safety invariants.
    - **Property 10: Recipes change attributes only**
    - **Property 11: Applying twice changes nothing more**
    - **Property 12: Changes revert exactly**
    - **Property 13: Apply is deterministic**
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.5**
  - [ ] 6.3 Write `src/exorcism/history.ts` (`createHistory`, `push`, `undo`, `redo`, `reset`, `current`, `canUndo`, `canRedo`) and add `HISTORY_MAX = 50` to `src/core/constants.ts`.
    - _Requirements: 5.4, 5.7, 5.8_
  - [ ] 6.4 Write property test for the history.
    - **Property 16: Undo, redo, undo restores the same source byte for byte**
    - **Validates: Requirements 5.4, 5.7, 5.8**
  - [ ] 6.5 Write `previewItem` in `src/exorcism/apply.ts` (single-item `applyPlan`, no history change).
    - _Requirements: 7.5_
  - [ ]* 6.6 Write property test for the preview.
    - **Property 17: The preview equals the apply**
    - **Validates: Requirements 7.5**

- [ ] 7. HTML diff
  - [ ] 7.1 Write `src/exorcism/htmlDiff.ts` (`tokenizeForDiff`, `diffTokens` using `diffArrays`, `collapseUnchanged`).
    - _Requirements: 7.2, 7.4_
  - [ ]* 7.2 Write property tests for the diff.
    - **Property 14: Tokenization is lossless**
    - **Property 15: Diff operations reconstruct both sides**
    - **Validates: Requirements 7.2, 7.4**

- [ ] 8. Exorcism UI
  - [ ] 8.1 Write `useExorcism` (history from `history.ts`, inputs, applied set, pre-apply snapshot) and wire it to `useAudit` so a new source triggers a re-audit.
    - _Requirements: 5.2, 5.4, 5.6, 5.7_
  - [ ] 8.2 Write `ExorcismPanel`, `PlanItemCard`, `AssistedForm` (inline errors with `aria-describedby`), manual guidance cards, "Exorcise", "Exorcise all auto fixes", "Exorcise all ready fixes".
    - _Requirements: 1.5, 3.1, 3.2, 4.1, 5.1_
  - [ ] 8.3 Write `ExorcismSummary` (polite live region with fixed/remaining/new and level before/after; explicit text when new ghosts appear), the "Applied, still haunted" label, `HistoryControls`.
    - _Requirements: 5.2, 5.3, 5.4, 5.5_
  - [ ] 8.4 Write `ChangeList`, `DiffView` (`+`/`-` prefixes, collapsed unchanged runs) and the "Download fixed HTML" button (`<name>-exorcised.html`).
    - _Requirements: 7.1, 7.2, 7.3_
  - [ ] 8.5 Add "Redo" and the 49-change limit note to `HistoryControls`, and write `FixPreview` (before/after Changes, contrast swatches with text values and both ratios) shown before "Exorcise" on assisted and contrast items.
    - _Requirements: 5.7, 5.8, 7.5_

- [ ] 9. E2E
  - [ ] 9.1 Playwright: "Exorcise all auto fixes" lowers the level and adds no new ghosts; blank alt shows an inline error; valid alt fixes `image-alt`; "Undo last" restores the exact original source; the summary text is announced.
    - _Requirements: 3.2, 5.2, 5.4, 5.5_
  - [ ] 9.2 Playwright: apply, undo, redo, undo leaves the source textarea byte-identical to the state after the first undo; the contrast preview shows the same color that the apply then writes.
    - _Requirements: 5.7, 7.5_

- [ ] 10. Checkpoint
  - `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:e2e` green.
  - Capture the before/after for the demo video: demo page, level before, "Exorcise all auto fixes", level after, the diff, then one assisted fix by hand.
  - Record in `docs/KIRO_USAGE.md` how the safety invariants were found (did a property test catch a real bug? write down the counterexample).

- [ ] 11. Detailed fix guides (added 2026-12-04, see docs/SPEC_CHANGES.md)
  - [ ] 11.1 Write `src/core/wcag22.ts` (the WCAG 2.2 criteria, 4.1.1 apart as obsolete) and its unit test.
    - _Requirements: 4.4_
  - [ ] 11.2 Write `src/exorcism/guidanceSources.ts` and `src/exorcism/guidanceDetail.ts` with guides in the priority order of the change, only for rules axe can report as violations; unit tests for shape, criteria and sources.
    - _Requirements: 4.3, 4.4, 4.6_
  - [ ] 11.3 Write property tests for the lookup and the URLs.
    - **Property 18: The guide lookup is total**
    - **Property 20: No guide text carries a URL outside its sources**
    - **Validates: Requirements 4.2, 4.3, 4.4**
  - [ ] 11.4 Check every example with axe-core: in jsdom (browser-only rules skipped with their reason) and in Chromium (all).
    - _Requirements: 4.5_
  - [ ] 11.5 Show the guide in `GuidanceBlock` (summary, then Steps, Examples, Verify and Sources as `details`), with the fallback sentence; unit tests and an axe check of the opened guide in the app.
    - _Requirements: 4.1, 4.3_
  - [ ] 11.6 Write the property test for the fallback.
    - **Property 19: The fallback is shown exactly when there is no guide**
    - **Validates: Requirements 4.3**
  - [ ] 11.7 Record in `docs/SOURCES.md` where the WCAG table came from and which source URLs were checked, with the date, or that they were not.
    - _Requirements: 4.4_
