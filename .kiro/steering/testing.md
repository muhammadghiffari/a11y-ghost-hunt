---
inclusion: fileMatch
fileMatchPattern: ["tests/**", "**/*.test.ts", "**/*.test.tsx"]
---
# Testing steering

## Layers
1. **Unit**: example-based, for specific behaviors and regressions.
2. **Property-based (fast-check)**: one test per `Property N` in each spec's `design.md`. This is the main correctness tool.
3. **E2E (Playwright)**: demo flows, self-audit of our own UI, privacy (no unexpected network), keyboard-only walkthrough.

## Properties required for the MVP (27)
These guard security and correctness. They must exist and pass before the MVP counts as green, so their tasks carry no `*` in `tasks.md`. Every other property is optional: write it in the same session as its code if time allows. Numbers are the real `Property N` numbers in each spec's `design.md`.

| Spec | Area | Properties |
|---|---|---|
| 01-audit-engine | Sanitizer | 1 (output is safe), 2 (idempotent), 3 (preserves content, counts honestly) |
| 01-audit-engine | srcdoc and audit document | 4 (body untouched, scripts last), 17 (audit document matches srcdoc, strips back) |
| 01-audit-engine | Ghost mapping and ids | 5 (one node, one ghost), 6 (ids deterministic and unique) |
| 01-audit-engine | Haunting Level | 10 (bounds and formula), 11 (monotone) |
| 01-audit-engine | Report | 13 (round trip, byte-identical) |
| 01-audit-engine | Message trust boundary | 16 (only authentic messages accepted) |
| 02-lenses | Color math | 7 (contrast ratio laws), 9 (parse/format round trip) |
| 03-exorcism | Selector safety | 2 (unresolvable selectors never edited) |
| 03-exorcism | Contrast fix | 3 (meets the target), 4 (identity when passing, idempotent) |
| 03-exorcism | Safety invariants | 10 (attributes only), 11 (idempotent apply), 12 (changes revert exactly), 13 (deterministic) |
| 03-exorcism | History | 16 (undo, redo, undo restores byte for byte) |
| 04-haunted-ui | Marker layout | 1 (inside the Stage), 3 (no shared position) |
| 04-haunted-ui | Palette | 10 (token pairs meet contrast; already a required task) |
| 05-ci-gate | Gate and ratchet | 1 (impact gate monotone), 2 (level gate exact and monotone), 4 (ratchet never grows) |
| 07-browser-extension | Permissions, trust boundary, privacy and copy | 1 (release asks for exactly the allowed permissions), 2 (payload carries only what the Report needs), 3 (only the panel's port with the current run id is heard), 4 (ghost ids agree between page and panel), 6 (marker rings visible on any background), 7 (report target is origin plus path), 8 (privacy statement matches manifest and README), 9 (restricted pages never injected), 11 (limits stated, no compliance claim), 12 (release build carries no e2e hook) |

Optional on purpose, with the reason: 03 Property 5 (implied by 3 and 4), 02 Property 8 (luminance bounds; Property 7 already pins black on white at 21, which a broken luminance formula fails), 04 Property 4 (a counting check that the e2e "Showing 60 of N" test also covers). Properties of STRETCH features are never required. When one task holds a required and an optional property (02 task 1.3, 03 tasks 1.2 and 3.2), the task is required and the optional property in it may be skipped. `node scripts/check-specs.mjs` checks that every property listed here exists in its design.md.

## Property test conventions
- Title: `Property N: <statement>`. First lines of the test: `// Feature: <spec folder>, Property N` and `// Validates: Requirements x.y`.
- Default `numRuns: 200` for core logic (set once with `fc.configureGlobal`). Raise it for sanitizer and contrast tests.
- On failure, keep fast-check's printed `seed` and counterexample in the test as a regression example (`fc.assert(..., { examples: [...] })`).
- All generators live in `tests/arbitraries.ts` and are reused: `hexColor`, `rgb`, `viewportContent`, `htmlWithInjections`, `axeNode`, `axeResults`, `ghostList`, `tabbableList`.
- Generators must produce the nasty cases on purpose: obfuscated `javascript:` schemes (mixed case, tabs, newlines), empty strings, very long strings, pipes and backticks in text, duplicate ids, unicode.
- Do not mock the thing under test. Pure functions get real inputs.

## E2E conventions
- Playwright serves the built app with `vite preview` (see `playwright.config.ts` `webServer`).
- The app's own accessibility is asserted with `@axe-core/playwright` using the same tag set as the product (`src/core/constants.ts`).
- Record demo budgets (min ghosts before, max remaining after) in `tests/e2e/budgets.json` from the first real run, then assert ranges, never exact counts.
- Save screenshots for the README and video into `docs/media/`.

## When a test fails
Fix the code, or if the spec was wrong, fix the spec first and say so. Never weaken a property to make it pass without recording why.
