# Implementation Plan: Audit Engine

Tasks marked with `*` are optional property-based tests; do them in the same session as the code they test, they are the project's main correctness tool. Commit message format: `feat(core): <what> [01-R<n>]`.

- [ ] 1. Scaffold the project
  - Vite + React 18 + TypeScript (strict), Vitest, fast-check, jsdom, zod, `diff`, ESLint with `eslint-plugin-jsx-a11y`, Prettier. Install `axe-core` with `--save-exact` (latest 4.x). Commit the lockfile.
  - Create the npm scripts from `.kiro/steering/tech.md` (stubs are fine for `test:e2e`, `audit:*`, `cli` until later specs).
  - Create the folders from `.kiro/steering/structure.md`, `src/core/constants.ts` (copy from design.md) and an empty `tests/arbitraries.ts`.
  - Configure `vite.config.ts` with `base: process.env.VITE_BASE ?? '/'` and make `?raw` imports type-check.

- [ ] 2. Types, species and WCAG extraction
  - [ ] 2.1 Write `src/core/types.ts` from design.md.
    - _Requirements: 3.1_
  - [ ] 2.2 Write `src/core/species.ts` with the lookup table from `axe-rules-cheatsheet.md`, the `aria-` fallback and the Wisp default.
    - _Requirements: 3.3_
  - [ ]* 2.3 Write property test for species assignment.
    - **Property 7: Species assignment is total**
    - **Validates: Requirements 3.3**
  - [ ] 2.4 Write `src/core/wcag.ts` (`extractWcag`).
    - _Requirements: 3.4_
  - [ ]* 2.5 Write property test for WCAG extraction.
    - **Property 8: WCAG extraction**
    - **Validates: Requirements 3.4**

- [ ] 3. Ghost mapper
  - [ ] 3.1 Write `flattenTarget`, `ghostId`, `compareGhosts`, `mapResults` in `src/core/ghosts.ts`, including snippet truncation, null impact to minor, contrast extraction and Shadows.
    - Add `axeNode` and `axeResults` generators to `tests/arbitraries.ts`.
    - _Requirements: 3.1, 3.2, 3.5, 3.6_
  - [ ] 3.2 Write property test for one node, one ghost.
    - **Property 5: One node, one ghost, bounded snippet**
    - **Validates: Requirements 3.1, 3.6**
  - [ ] 3.3 Write property test for ghost ids.
    - **Property 6: Ghost ids are deterministic and unique per (rule, target)**
    - **Validates: Requirements 3.2**
  - [ ]* 3.4 Write property test for ordering.
    - **Property 9: Ordering**
    - **Validates: Requirements 3.5**

- [ ] 4. Haunting Level
  - [ ] 4.1 Write `src/core/level.ts` (`hauntingLevel`, `levelLabel`, `levelSentence`) using only constants.
    - _Requirements: 4.1, 4.2, 4.3_
  - [ ] 4.2 Write property tests for bounds and monotonicity.
    - **Property 10: Level bounds**
    - **Property 11: Level is monotone**
    - **Validates: Requirements 4.1, 4.2**
  - [ ]* 4.3 Write property test for labels, plus unit tests for the boundary values 0, 1, 19, 20, 49, 50, 79, 80, 100.
    - **Property 12: Label is total and matches the bands**
    - **Validates: Requirements 4.3**

- [ ] 5. Ghost diff
  - [ ] 5.1 Write `src/core/diff.ts`.
    - _Requirements: 6.1, 6.2, 6.3_
  - [ ]* 5.2 Write property test for the partition and identity.
    - **Property 15: Diff partitions the ids and is an identity on equal input**
    - **Validates: Requirements 6.1, 6.2, 6.3**

- [ ] 6. Sandbox spike, then input validation and sanitizer
  - [ ] 6.0 Sandbox spike (do this first, time-box 2 hours; it de-risks tasks 6-9)
    - Install `@playwright/test` and Chromium. Write the smallest versions of `sanitizeHtml`, `buildSrcdoc`, the runner and an iframe host that can run end to end; tasks 6.1 to 8.2 replace them with the specified ones and must keep this test green.
    - Write `tests/fixtures/hostile.html` (`<script>`, `<img onerror>`, a `javascript:` link, `<meta http-equiv="refresh">`, an SVG `<animate attributeName="href" values="javascript:...">`) and `tests/e2e/sandbox-spike.spec.ts` as described in design.md (Testing Strategy, "Sandbox spike"): audited inside `<iframe sandbox="allow-scripts">`, ghosts with rects reach the parent, every canary stays unset, the app's DOM and storage are untouched, also with the unsanitized test-only path.
    - If anything fails (axe blocked by the CSP, zero-size frame, message dropped), fix the design here before task 6.1 and record what happened in `docs/KIRO_USAGE.md`.
    - _Requirements: 1.3, 1.4, 1.9, 2.1, 2.2, 2.3, 2.4, 2.10_
  - [ ] 6.1 Write `validateInput` and its unit tests (empty, whitespace, 512 KB boundary, `.html`, `.htm`, `.txt`, no extension).
    - _Requirements: 1.1, 1.2_
  - [ ] 6.2 Write `sanitizeHtml` in `src/core/sanitize.ts` following design.md (inert parse, top-down removal, `on*`, `javascript:`/`vbscript:` to `#`, doctype preserved, external resource count).
    - Add `htmlWithInjections` to `tests/arbitraries.ts` with the nasty cases listed in `testing.md`.
    - Include the SMIL rule (`animate`/`set` with `attributeName` `href` or `xlink:href`, counted as `smilHref`).
    - _Requirements: 1.3, 1.4, 1.5, 1.7, 1.8, 1.9_
  - [ ] 6.3 Write property test for sanitizer safety (raise `numRuns` to 1000).
    - **Property 1: Sanitizer output is safe**
    - **Validates: Requirements 1.3, 1.4, 1.9**
  - [ ] 6.4 Write property test for idempotence.
    - **Property 2: Sanitizer is idempotent**
    - **Validates: Requirements 1.6**
  - [ ] 6.5 Write property test for content preservation and honest counts.
    - **Property 3: Sanitizer preserves content and counts honestly**
    - **Validates: Requirements 1.5, 1.7**
  - If a property fails on exotic markup (`<template>`, SVG, foreign content), fix the sanitizer or document the exclusion in design.md before narrowing the generator.

- [ ] 7. srcdoc builder and message acceptance
  - [ ] 7.1 Write `src/core/srcdoc.ts` (`buildSrcdoc`) as specified, including the `</script` escape.
    - _Requirements: 2.1, 2.2_
  - [ ] 7.2 Write property test for srcdoc structure.
    - **Property 4: srcdoc leaves the body alone and puts scripts last in the head**
    - **Validates: Requirements 2.1, 2.2**
  - [ ] 7.3 Write `src/core/acceptMessage.ts` with the zod `RunnerMessageSchema`.
    - _Requirements: 2.4_
  - [ ] 7.4 Write property test for message acceptance.
    - **Property 16: Only authentic messages are accepted**
    - **Validates: Requirements 2.4**
  - [ ] 7.5 Write `buildAuditDocument` and `stripInjected` in `src/core/srcdoc.ts`, mark inserted nodes with `data-ghost-hunt-injected`, and implement `buildSrcdoc` on top of `buildAuditDocument`. Unit test: on a head with several `<meta>` elements, `head > meta:nth-child(3)` resolves to the same element in the parsed srcdoc and in the audit document.
    - _Requirements: 2.2, 2.9_
  - [ ] 7.6 Write property test for the audit document.
    - **Property 17: The audited document matches the srcdoc and strips back to the input**
    - **Validates: Requirements 2.9**

- [ ] 8. Runner and AuditFrame
  - [ ] 8.1 Write `src/runner/runner.js` (plain JS, no imports) as specified: axe run, rect collection, document height, navigation cancel, error message.
    - _Requirements: 2.3, 2.8_
  - [ ] 8.2 Write `useAudit` and `AuditFrame`: nonce via `crypto.getRandomValues`, 10 s timeout, widths 375/768/1280 with re-audit on change, polite live-region status, Haunt button disabled while auditing, iframe `title`, height from `documentHeight`.
    - _Requirements: 2.1, 2.5, 2.6, 2.7_
  - [ ] 8.3 Write the first Playwright test: paste a tiny fixture with an image missing `alt` and low-contrast text, click Haunt, expect ghosts for `image-alt` and `color-contrast`.
    - _Requirements: 2.3, 3.1_

- [ ] 9. Minimal intake UI
  - [ ] 9.1 Write `IntakePanel`: demo selector (placeholder until spec 04 adds pages), textarea, file input, rejection messages in a `role="alert"` region, sanitize notice ("Removed 2 scripts, 1 inline handler") and the external resources notice.
    - _Requirements: 1.1, 1.2, 1.5, 1.8_
  - [ ] 9.2 Write the hostile-fixture Playwright test: scripts, `onerror`, `javascript:` links, SMIL `href` animation and an iframe are all neutralized, a canary stays unset, notice lists the removals. Extend the spike fixture from task 6.0 rather than starting a new one.
    - _Requirements: 1.3, 1.4, 1.9, 2.1, 2.2, 2.10_

- [ ] 10. Report and export
  - [ ] 10.1 Write `src/core/report.ts` (`ReportSchema`, `buildReport`, `serializeReport`, `parseReport`, `reportToMarkdown`, `mdCell`).
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  - [ ] 10.2 Write property test for the round trip.
    - **Property 13: Report round trip**
    - **Validates: Requirements 5.1, 5.3, 7.1**
  - [ ]* 10.3 Write property test for Markdown escaping.
    - **Property 14: Markdown cells cannot break the table**
    - **Validates: Requirements 5.2**
  - [ ] 10.4 Add "Download JSON" and "Download Markdown" buttons wired to the current result.
    - _Requirements: 5.2_

- [ ] 11. Checkpoint
  - Run `npm run lint`, `npm run typecheck`, `npm run test`; all green.
  - Playwright: audit the same fixture twice and assert byte-identical Report JSON, and audit each bundled demo (once spec 04 provides them) asserting it finishes within `AUDIT_TIMEOUT_MS`.
    - _Requirements: 7.1, 7.2_
  - Record in `docs/KIRO_USAGE.md` what Kiro got right or wrong in this spec (honestly, with an example).
