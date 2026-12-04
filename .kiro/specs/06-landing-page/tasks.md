# Implementation Plan: Landing Page

Time box: one working day. Start only after the app's vertical slice works (one demo: audit, ghost, lens, auto Exorcism, re-audit on the live URL; target Tue Dec 1). Depends on spec 04 tasks 1-7 (tokens, fonts, markers, Ledger rows), spec 02 task 3 (lens filters), spec 03 tasks 6-7 (apply, diff), spec 05 tasks 5 and 6.1 (audit host, demo baseline). Cut order (`product.md`): task 9 (section 04) is dropped before any other MVP task. Task 8.1 (section 03's lens samples) is stretch; tasks 6.2 and 8.2 (the extension first) are MVP and wait for spec 07 task 6 (the privacy and limits texts and the README steps). `*` = optional property-based test. Commit format: `feat(landing): <what> [06-R<n>]`.

- [ ] 1. Entry points
  - [ ] 1.1 Add the root `index.html` (landing) next to `app/index.html` (tool, spec 04 task 1.2), set `build.rollupOptions.input` and `build.manifest` in `vite.config.ts`, and build the Primary CTA href from `import.meta.env.BASE_URL`. No router library.
    - _Requirements: 1.1, 1.3, 1.4_
  - [ ] 1.2 Playwright against `vite preview` built with `VITE_BASE=/<repo>/`: both URLs load directly and after reload with status 200; the CTA opens the tool.
    - _Requirements: 1.2, 1.3_

- [ ] 2. Snapshot
  - [ ] 2.1 Write `src/landing/snapshot.ts` (`LandingSnapshotSchema`, `parseSnapshot`) and add the `landingSnapshot` generator to `tests/arbitraries.ts`.
    - _Requirements: 8.3_
  - [ ] 2.2 Write `scripts/landing-snapshot.ts` and the `snapshot:landing` npm script as in design.md; run it, review, commit `src/landing/snapshot/cursed-bakery.json` and `cursed-bakery.jpg`.
    - _Requirements: 2.2, 3.2, 3.4_
  - [ ] 2.3 Freshness unit test: the committed snapshot parses and its ghost ids equal the Cursed Bakery entry of `baseline/demos.json`.
    - _Requirements: 8.3_

- [ ] 3. Preview model (pure)
  - [ ] 3.1 Write `src/landing/previewModel.ts` (`toPreviewModel`, `heroAltText`).
    - _Requirements: 2.3, 3.2, 3.4_
  - [ ]* 3.2 Write property test for the model.
    - **Property 1: The preview model is faithful to the snapshot and fully recorded**
    - **Validates: Requirements 3.2, 3.4, 8.3**
  - [ ]* 3.3 Write property test for the text alternative.
    - **Property 2: The hero text alternative states the snapshot's numbers**
    - **Validates: Requirements 2.3**

- [ ] 4. Logo
  - [ ] 4.1 Draw the single-path ghost logo (dashed hem), write `src/ui/components/Logo.tsx` (decorative next to the wordmark, named alone) and `public/favicon.svg`; check legibility at 16 px and 200 px.
    - _Requirements: 7.3_

- [ ] 5. Landing shell and styles
  - [ ] 5.1 Write `src/landing/main.tsx`, `LandingApp`, `LandingHeader` (skip link, logo, wordmark) and `landing.css` (section rhythm, framed grid, display size, the one reveal with its reduced-motion final state). Put the headline, support text, CTA links and footer in the static `index.html` markup so the page works without JavaScript.
    - _Requirements: 7.1, 7.2, 9.2, 9.3, 9.4_

- [ ] 6. Section 01, hero
  - [ ] 6.1 Write `Hero`: headline, support line, Primary CTA, "See how it works" (scroll only), the snapshot screenshot in a named focusable scroll region with markers from `layoutMarkers`, `RecordedLabel`, and `heroAltText` as the text alternative.
    - _Requirements: 2.1, 2.2, 2.3_
  - [ ] 6.2 Put the Extension action before the Primary CTA (DOM and visual order), leading to section 03, and say next to the Primary CTA that the Tool is the demo that needs no install.
    - _Requirements: 2.4, 11.4_

- [ ] 7. Section 02, hunt, investigate, exorcise
  - [ ] 7.1 Write `PreviewSection`: three numbered steps; ghost selection with `GhostRow` and a polite live region; live Low vision and Color vision toggles on the screenshot through `LensFilters` (built lenses only); recorded `DiffView`, change list and level change, each labelled "Recorded". No timers or fake progress.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [ ] 8. Section 03, the extension first, then lens samples (do 8.2 first; 8.1 waits for spec 02's lenses)
  - [ ] 8.1 [STRETCH] Write `LensesSection`: one sample per built lens and per color-vision type, each under its real filter, with a one-sentence explanation and the "simulation, not a diagnosis" caption, after the extension part.
    - _Requirements: 4.1, 4.2, 4.3, 4.4_
  - [ ] 8.2 Write the extension part of section 03: heading, what the extension does, the link to the Tool as the no-install demo, the Load unpacked steps, the privacy statement and the limits imported from `src/extension/`, and the release link from one constant that stays `null` (with "not released yet") until a human publishes a release.
    - _Requirements: 11.1, 11.2, 11.3, 11.4_

- [ ] 9. Section 04, built to be checked (cut second if time runs out)
  - [ ] 9.1 Write `CheckedSection`: stack, the sandbox diagram with a text equivalent, the CI stages in order, links to the repository, the latest self-audit output, the license and the axe-core credit. Facts only; no counts.
    - _Requirements: 5.1, 5.2, 5.3_

- [ ] 10. Section 05, final call to action and footer
  - [ ] 10.1 Write `FinalCta` and `LandingFooter` (repository, documentation, about, licenses for code, fonts, icons and axe-core; the in-browser privacy sentence). Add the copy scan unit test for forbidden claims.
    - _Requirements: 6.1, 6.2, 8.1, 8.2_

- [ ] 11. Quality gates
  - [ ] 11.1 Add `/` to `npm run audit:self` (spec 04 task 10.1) with the same tags and failure rule.
    - _Requirements: 9.1_
  - [ ] 11.2 Playwright: keyboard-only walkthrough of every landing control; reduced motion shows the final state at once; no horizontal scroll at 320 px; the viewport meta allows zoom; the request recorder sees only same-origin requests.
    - _Requirements: 9.2, 9.3, 9.4, 9.5_
  - [ ] 11.3 Bundle check script: from `dist/.vite/manifest.json`, assert the landing chunks contain no axe-core or runner code; print gzipped JavaScript and font sizes against the targets as warnings, and write the measured numbers into the checkpoint note.
    - _Requirements: 9.6, 9.7_

- [ ] 12. Checkpoint
  - `npm run verify`, `npm run test:e2e`, `npm run audit:self` green; the deployed `/` and `app/` both load in a private window.
  - Screenshot the landing page at 1280 px and 375 px into `docs/media/`.
  - Record in `docs/KIRO_USAGE.md` how this spec was written from the external review and what Kiro changed.

- [ ] 13. [STRETCH] Forced colors on the landing page
  - [ ] 13.1 Add the landing rules to `forced-colors.css` and a Playwright run with `forcedColors: 'active'` checking the hairlines, focus ring, frame and marker outlines.
    - _Requirements: 10.1_

- [x] 14. [STRETCH] Opt-in motion, effects and sound (2026-12-04, branch `feat/landing-motion`)
  - [x] 14.1 The answers, the first-visit question and the header's Effects panel: stored in try/catch, not a modal, Escape closes, reduced motion says why.
    - _Requirements: 12.1, 12.2, 12.5_
  - [x] 14.2 The glass header from 1024 by 480 px: 92% night, solid fallback, scroll margin under it, the skip link above it; the contrast proof over white.
    - _Requirements: 12.3_
  - [x] 14.3 The Effects runtime as a lazy chunk: the lantern inside the paintings, the spirits, the hover lift, the ring limit, the parallax layers, the 3D lean, smooth scrolling for section links.
    - _Requirements: 12.4, 12.7_
  - [x] 14.3.1 Write **Property 3: No layer travels more than 32 px, and a scaled layer never shows its edge**
    - _Requirements: 12.4_
  - [x] 14.3.2 Write **Property 4: Click rings never exceed three in any second, however fast the clicks**
    - _Requirements: 12.4, 12.7_
  - [x] 14.3.3 Write **Property 5: The pointer lean never brings the camera nearer and turns it at most 3 degrees**
    - _Requirements: 12.4_
  - [x] 14.4 The ambient sound as a lazy chunk: Web Audio only, started in the press, faded in, paused while hidden; its level measured in the e2e test.
    - _Requirements: 12.6, 12.7_
  - [x] 14.5 Icons from lucide-react on the new controls and the install steps; the install section's line on the demo that needs no install.
    - _Requirements: 11.1, 12.2_
  - [x] 14.6 `tests/e2e/landing-effects.spec.ts`, and the record in `docs/SPEC_CHANGES.md`.
    - _Requirements: 9.1, 9.2, 9.3, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_
