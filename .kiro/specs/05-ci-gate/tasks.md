# Implementation Plan: CI Gate

Tasks marked with `*` are optional property-based tests. The pure modules (tasks 1-4) come first and need no browser; the Playwright part (task 5) comes after. Commit message format: `feat(cli): <what> [05-R<n>]` or `ci: <what> [05-R<n>]`.

- [ ] 1. Argument parsing
  - [ ] 1.1 Write `cli/args.ts` (`parseCliArgs`, `UsageError`) with `util.parseArgs` in strict mode and the cross-option checks from design.md. Add `cliArgv` to `tests/arbitraries.ts`.
    - _Requirements: 1.1, 1.2, 1.4_
  - [ ]* 1.2 Write property test for argument parsing.
    - **Property 9: Argument parsing never crashes**
    - **Validates: Requirements 1.2, 1.4**
  - [ ] 1.3 Unit tests for each invalid combination (`--allow-growth` alone, `--exact` without `--baseline`, `--max-level 101`, `--width 500`, no target).
    - _Requirements: 1.2_

- [ ] 2. Baseline
  - [ ] 2.1 Write `cli/baseline.ts` (`parseBaseline`, `serializeBaseline`, `compareToBaseline`, `ratchet`) with a zod schema and `BaselineError`. Add `baselineArb` to `tests/arbitraries.ts`.
    - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - [ ]* 2.2 Write property test for the partition.
    - **Property 3: Baseline comparison is a partition**
    - **Validates: Requirements 2.1, 3.2**
  - [ ] 2.3 Write property test for the ratchet.
    - **Property 4: The ratchet never grows**
    - **Validates: Requirements 3.3**
  - [ ]* 2.4 Write property test for the round trip and bad input.
    - **Property 5: Baseline files round-trip**
    - **Validates: Requirements 3.1, 3.4**
  - [ ] 2.5 Add the axe version check (exit 2 with the exact message from Requirement 3.6) and a unit test for it.
    - _Requirements: 3.6_

- [ ] 3. Gate
  - [ ] 3.1 Write `cli/gate.ts` (`evaluateGate`, `exitCode`) following design.md. Add `targetResult` to `tests/arbitraries.ts`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 1.4_
  - [ ] 3.2 Write property test for impact monotonicity.
    - **Property 1: The impact gate is monotone**
    - **Validates: Requirements 2.2**
  - [ ] 3.3 Write property test for the level gate.
    - **Property 2: The level gate is exact and monotone**
    - **Validates: Requirements 2.3**
  - [ ]* 3.4 Write property test for exit codes.
    - **Property 8: Exit codes are total and consistent**
    - **Validates: Requirements 1.4, 2.5**
  - [ ] 3.5 Unit tests for `--exact` (new ghost fails, fixed ghost fails, identical passes) and for a target missing from the baseline.
    - _Requirements: 2.1, 2.4_

- [ ] 4. Reports
  - [ ] 4.1 Write `cli/format.ts` (`formatText`, `formatJson`, `formatMarkdown`, `escapeCell`) and `cli/summary.ts` (append to `GITHUB_STEP_SUMMARY` when set). Add `nastyText` to `tests/arbitraries.ts`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [ ]* 4.2 Write property test for determinism and order independence.
    - **Property 6: Reports are deterministic and order-independent**
    - **Validates: Requirements 4.4**
  - [ ]* 4.3 Write property test for markdown cell safety.
    - **Property 7: Markdown cells cannot break the table**
    - **Validates: Requirements 4.3**

- [ ] 5. The audit host (Playwright)
  - [ ] 5.1 Write `cli/browserEntry.ts` and `cli/audit.ts`: glob expansion, size check, esbuild in-memory bundle of the core, sanitize and `buildSrcdoc` inside the Playwright page with the browser's `DOMParser` (no jsdom in the CLI), one Chromium instance for all targets, iframe host page, `acceptMessage`, `mapResults`, `buildReport`, cleanup in `finally`.
    - _Requirements: 1.1, 1.3, 1.5, 1.6_
  - [ ] 5.2 Write `cli/index.ts` (wire everything, exit codes, stderr one-liners, `--help`, `--out`, `--write-baseline`). Add the `bin` entry to `package.json` and the `cli` and `audit:demos` npm scripts (`audit:demos` runs the command from Requirement 6.2). Implement record mode (`--write-baseline` writes the file and exits 0 without evaluating the gate).
    - _Requirements: 1.2, 1.4, 3.3, 3.5_
  - [ ] 5.3 Integration test: run the CLI as a child process on tiny fixtures; assert exit codes 0, 1, 2 and the JSON shape.
    - _Requirements: 1.4, 4.2_

- [ ] 6. Demo golden and parity
  - [ ] 6.1 After the demos are final (spec 04, task 9): `npm run cli -- audit "src/demo/*.html" --write-baseline baseline/demos.json --allow-growth`, review the file, commit it.
    - _Requirements: 6.2_
  - [ ] 6.2 Playwright parity test: for each demo, ghost ids from the app equal ghost ids from the CLI's JSON.
    - _Requirements: 6.3_
  - [ ] 6.3 Write `tests/fixtures/parity-odd.html` (`<template>`, inline SVG with `xlink:href`, unclosed `<p>`, `<li>`, `<td>`) and extend the parity test: same sanitized HTML and same ghost ids from the app and the CLI.
    - _Requirements: 6.5_

- [ ] 7. The pipeline
  - [ ] 7.1 Finish `.github/workflows/gate.yml` (the skeleton is `docs/ci/gate.reference.yml`): jobs, `needs` order, minimal `permissions`, Node 22 and npm cache, Chromium only except Firefox in `e2e` for the lens tests, artifacts with `if: always()`, `concurrency`, deploy only from `main` with `VITE_BASE=/<repo>/`. Replace `<REPO>` placeholders.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_
  - [ ] 7.2 Enable GitHub Pages (Settings, Pages, Source: GitHub Actions), push, and confirm every job is green and the live URL works with no login.
    - _Requirements: 5.5_
  - [ ] 7.3 On a throwaway branch, break one gate on purpose (for example a token color), confirm the right job fails and later jobs are skipped; screenshot the run for README and video; delete the branch.
    - _Requirements: 5.1, 6.1_
  - [ ] 7.4 Add the README badge, the pipeline screenshot and the three-line "add the gate to your project" snippet.
    - _Requirements: 6.4_
  - [ ] 7.5 Add the baseline limitation to the README: ids are rule plus selector, so inserting or removing a sibling can rename positional selectors and show known ghosts as new and fixed; use `--exact` only for static pages such as the demos.
    - _Requirements: 3.7_

- [ ] 8. Checkpoint
  - Full pipeline green on `main`; live URL opens; `npm run audit:demos` passes locally.
  - Note in `docs/KIRO_USAGE.md` how the pipeline was built (spec task by task, hooks that kept it green) and what Kiro got wrong, if anything.

- [ ] 9. [STRETCH] Kiro headless review job
  - [ ] 9.1 Uncomment and adapt the `kiro-review` job in `gate.yml` (same-repo pull requests only, `KIRO_API_KEY` secret present, read-only tools, advisory, output to the step summary). Verify the CLI flags against the current Kiro docs first; Kiro CLI headless mode may need a paid plan.
    - _Requirements: 7.1, 7.2, 7.3_

- [ ] 10. [STRETCH] MCP server
  - [ ] 10.1 Write `mcp/ghost-hunt-server.ts` with `audit_html` and `plan_exorcism` using the official MCP TypeScript SDK (check the package name and version in its README before installing), zod validation and the size limit; register it in `.kiro/settings/mcp.json`.
    - _Requirements: 8.1, 8.2, 8.3_

- [ ] 11. [STRETCH] Localhost URL targets
  - [ ] 11.1 Accept `localhost` and `127.0.0.1` URLs only; refuse other hosts with exit code 2; note in the report that scripts run unsanitized.
    - _Requirements: 9.1, 9.2_
