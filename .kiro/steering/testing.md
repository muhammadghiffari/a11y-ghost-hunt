---
inclusion: fileMatch
fileMatchPattern: ["tests/**", "**/*.test.ts", "**/*.test.tsx"]
---
# Testing steering

## Layers
1. **Unit**: example-based, for specific behaviors and regressions.
2. **Property-based (fast-check)**: one test per `Property N` in each spec's `design.md`. This is the main correctness tool.
3. **E2E (Playwright)**: demo flows, self-audit of our own UI, privacy (no unexpected network), keyboard-only walkthrough.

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
