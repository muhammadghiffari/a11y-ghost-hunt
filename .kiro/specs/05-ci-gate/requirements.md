# Requirements Document: CI Gate

## Introduction
The CI gate turns A11y Ghost Hunt from a demo into a tool a team could really use: a command line audit that fails the build when new accessibility problems appear, plus the repository's own staged pipeline that proves, on every push, that the app is correct and accessible. One of the judges said that tests and CI gates built in steps are what he looks for, so the pipeline is also part of the pitch.

The CLI reuses the same core modules and the same runner as the app (`src/core`, `src/runner`), so both give the same ghosts for the same page. Only the host differs: the app uses a browser tab, the CLI uses Playwright.

Priority tags: **[MVP]** must ship; **[STRETCH]** only after every MVP item in specs 01-05 is green.

## Glossary
- **Target**: a local HTML file given to the CLI.
- **Gate**: the pass/fail decision for a run.
- **Baseline**: a committed JSON file listing the ghost ids a project has accepted for now, per target.
- **Ratchet**: the rule that the baseline may shrink but never silently grow.
- **Golden**: an exact baseline: the demos must produce exactly the recorded ghosts.
- **Impact rank**: critical > serious > moderate > minor.

## Requirements

### Requirement 1: Command line audit [MVP]
**User Story:** As a developer, I want to audit HTML files from a terminal or CI job, so that accessibility regressions are caught before merge.

#### Acceptance Criteria
1. THE CLI SHALL be invoked as `ghost-hunt audit <target...> [options]` (and as `npm run cli -- audit ...` in the repo), where each target is a path or a glob to local `.html` or `.htm` files, and SHALL exit with an error and no audit WHEN no target matches.
2. THE CLI SHALL support the options `--fail-on <minor|moderate|serious|critical|none>` (default `serious`), `--max-level <0-100>`, `--baseline <file>`, `--write-baseline <file>`, `--allow-growth`, `--exact`, `--format <text|json|md>` (default `text`), `--out <file>`, `--width <375|768|1280>` (default 1280) and `--help`, parsed with Node's `util.parseArgs` in strict mode.
3. FOR each target THE CLI SHALL read the file (rejecting files over `MAX_INPUT_BYTES`), sanitize it with the same `sanitizeHtml` and build the same srcdoc inside the Playwright Chromium page using the browser's own `DOMParser` (the `src/core` code is bundled with esbuild and injected into the page; the CLI SHALL NOT depend on jsdom), run the same runner in a sandboxed iframe in that page, validate the message with the same schema and nonce rules, and map it with the same `mapResults`.
4. THE CLI SHALL exit with code 0 WHEN the gate passes, 1 WHEN the gate fails, and 2 WHEN there is a usage or runtime error (unknown option, bad value, unreadable file, browser failure, audit timeout, baseline problem). Errors SHALL print one clear sentence to stderr and SHALL NOT print a stack trace unless `GHOST_HUNT_DEBUG=1`.
5. THE CLI SHALL NOT make any network request and SHALL only read the targets and the baseline, and write only the `--out` and `--write-baseline` files (and append to `GITHUB_STEP_SUMMARY` when set).
6. THE CLI SHALL print the Sanitizer's removal counts per target, so a user knows when their file had scripts stripped before auditing.

### Requirement 2: The gate [MVP]
**User Story:** As a team lead, I want to choose how strict the build is, so that adoption can be gradual.

#### Acceptance Criteria
1. THE Gate SHALL consider, for each target, the ghosts that are not listed in that target's baseline entry (all ghosts WHEN no baseline is given or the baseline has no entry for the target).
2. WHEN `--fail-on` is not `none`, THE Gate SHALL fail a target IF any considered ghost has an impact at or above the chosen impact rank.
3. WHEN `--max-level` is given, THE Gate SHALL fail a target IF the Haunting Level of all its ghosts (baseline or not) is greater than the value.
4. WHEN `--exact` and `--baseline` are given, THE Gate SHALL also fail a target IF it has any considered ghost (of any impact) or any baseline ghost that is no longer found (the demos must stay exactly as recorded).
5. THE overall Gate SHALL pass IF AND ONLY IF every target passes, and each failing target SHALL list its reasons in plain sentences (for example "2 new ghosts at serious or above").

### Requirement 3: Baseline and ratchet [MVP]
**User Story:** As a maintainer of a legacy site, I want to accept today's problems and block new ones, so that I can improve step by step.

#### Acceptance Criteria
1. THE Baseline file SHALL be JSON of the form `{ "schemaVersion": 1, "axeVersion": "x.y.z", "targets": { "<path>": ["<ghost id>", ...] } }` with target keys as paths relative to the working directory using forward slashes, and ghost ids sorted and unique. Serialization SHALL be stable (sorted keys, two-space indent, trailing newline) so diffs are small.
2. THE CLI SHALL compare each target with its baseline entry and SHALL report three lists: new (current, not in baseline), known (current and in baseline) and fixed (in baseline, not current). New and known SHALL partition the current ids.
3. WHEN `--write-baseline` is given THE CLI SHALL write a baseline built by the ratchet: for targets already in the file, only ids that are still present are kept; new ids are NOT added unless `--allow-growth` is given; targets not in the file are added with all their current ids. WHEN `--allow-growth` is given THE baseline SHALL equal the current ids.
4. IF the baseline file is unreadable, not valid JSON, or fails schema validation, THEN THE CLI SHALL exit with code 2 and a message naming the problem.
5. WHEN `--write-baseline` is given THE CLI SHALL run in record mode: it SHALL write the file and exit 0 if the audits themselves succeeded, without evaluating the gate, and it SHALL NOT require `--baseline` to point at an existing file (the first recording has no baseline yet).
6. IF the baseline's `axeVersion` differs from the installed axe-core version, THEN THE CLI SHALL exit with code 2 with the message "Baseline was recorded with axe-core X; re-record it with --write-baseline --allow-growth" (ghost ids can change between axe versions, so silent mismatches are worse than a stop).
7. THE README SHALL state that a ghost id is built from the rule id and the selector, so inserting or removing a sibling element can rename positional selectors and make known ghosts show up as new and fixed; it SHALL recommend `--exact` only for static pages such as the demos.

### Requirement 4: Reports [MVP]
**User Story:** As a reviewer, I want the result in the format of my tool, so that I can read it in the terminal, parse it, or see it on the pull request.

#### Acceptance Criteria
1. THE `text` format SHALL print, per target: name, level and label, counts per impact, the gate verdict with reasons, and the new ghosts (impact, species, rule id, target) in ghost order.
2. THE `json` format SHALL print `{ "schemaVersion": 1, "results": [Report, ...], "gate": GateResult }` where each `Report` is the one defined in spec 01.
3. THE `md` format SHALL print a summary table (target, level, label, critical, serious, moderate, minor, verdict) followed by one section per target listing its new ghosts in a table. Cell text SHALL be escaped so that pipes, backticks, angle brackets, asterisks, underscores and line breaks in rule help, selectors or HTML snippets cannot break the table or inject markup.
4. THE output SHALL be deterministic: targets sorted by path with code-unit comparison, no timestamps, no absolute paths, no machine-specific data; the same inputs SHALL give byte-identical output.
5. WHEN the environment variable `GITHUB_STEP_SUMMARY` is set THE CLI SHALL append the `md` report to that file in addition to the chosen `--format` output.

### Requirement 5: Staged CI pipeline [MVP]
**User Story:** As a judge reading the repository, I want to see the gates in order, so that I know quality was built in step by step.

#### Acceptance Criteria
1. THE workflow `.github/workflows/gate.yml` SHALL run on every push and pull request and SHALL have these jobs in this order, each `needs:` the previous one: `lint`, `typecheck`, `unit-and-property`, `build`, `e2e`, `self-audit`, `demo-audit`, and then `deploy`.
2. EACH job SHALL use Node 22 with the npm cache, `npm ci`, and the minimal `permissions` it needs (`contents: read`, and for `deploy` only `pages: write` and `id-token: write`).
3. THE `self-audit` and `demo-audit` jobs SHALL install only Chromium for Playwright; THE `e2e` job SHALL install Chromium and Firefox, and SHALL run only the lens tests in Firefox (spec 02, Requirement 3.7).
4. THE pipeline SHALL upload the Playwright report, the CLI reports (`reports/`) and the self-audit output as artifacts with `if: always()`, so a failure can be inspected.
5. THE `deploy` job SHALL run only on a push to `main`, only after every earlier job has passed, SHALL build with `VITE_BASE=/<repo name>/` and SHALL publish to GitHub Pages; pull requests SHALL never deploy.
6. THE workflow SHALL use a `concurrency` group that cancels older runs of the same branch, and SHALL NOT reference any secret in the MVP jobs.

### Requirement 6: Self-audit, golden demos and parity [MVP]
**User Story:** As a judge, I want evidence that the tool is accurate and that its own UI is clean.

#### Acceptance Criteria
1. THE `self-audit` job SHALL run `npm run audit:self` (spec 04, Requirement 7) and fail the pipeline on any serious or critical violation in the app.
2. THE `demo-audit` job SHALL run `ghost-hunt audit src/demo/*.html --baseline baseline/demos.json --exact --fail-on none --format md` and SHALL fail IF the ghosts found differ from `baseline/demos.json`. THE baseline SHALL be created once with `--write-baseline baseline/demos.json --allow-growth` after the demos are final, and committed.
3. AN e2e test SHALL audit each demo in the app and run the CLI on the same file, and SHALL assert that the two sets of ghost ids are equal (parity).
4. THE README SHALL show the CI badge, a screenshot of the staged jobs, and a three-line snippet showing how another project would add the gate.
5. THE parity test SHALL also cover `tests/fixtures/parity-odd.html`, a fixture with `<template>` content, inline SVG (including `xlink:href`) and unclosed tags (`<p>`, `<li>`, `<td>`), and SHALL assert that the app and the CLI give the same sanitized HTML and the same ghost ids for it.

### Requirement 7: Kiro headless review [STRETCH]
**User Story:** As a maintainer, I want an advisory AI review in CI, so that the pipeline shows Kiro working outside the IDE.

#### Acceptance Criteria
1. THE workflow MAY include a `kiro-review` job that runs ONLY on pull requests from the same repository AND ONLY when the secret `KIRO_API_KEY` is set, and installs and runs Kiro CLI in non-interactive mode with read-only tools (see `docs/WORKFLOW_BRIEF.md` for the exact flags to verify against current Kiro docs).
2. THE job SHALL be advisory: it SHALL append the review to the step summary, SHALL NOT be required by `deploy`, and SHALL NOT have write permissions on the repository.
3. THE key SHALL never be printed, and the job SHALL NOT use `pull_request_target`.

### Requirement 8: MCP server [STRETCH]
**User Story:** As a Kiro user, I want my agent to audit HTML directly, so that fixing accessibility becomes part of the agent's loop.

#### Acceptance Criteria
1. THE repository MAY include `mcp/ghost-hunt-server.ts`, an MCP server over stdio exposing `audit_html` (input: HTML string and optional width; output: the Report JSON) and `plan_exorcism` (input: HTML string; output: the exorcism plan items).
2. INPUT SHALL be validated with zod and limited to `MAX_INPUT_BYTES`; the server SHALL make no network request.
3. THE server SHALL be registered in `.kiro/settings/mcp.json` and documented in `docs/KIRO_USAGE.md`.

### Requirement 9: Localhost URL targets [STRETCH]
**User Story:** As a developer with a running dev server, I want to audit `http://localhost:3000`, so that I can check my real app.

#### Acceptance Criteria
1. THE CLI MAY accept `http://localhost:<port>/...` and `http://127.0.0.1:<port>/...` targets, loading them in Playwright and running axe with the same `AXE_TAGS`, and SHALL refuse every other host with exit code 2.
2. THE report SHALL state that URL targets run the page's own scripts and are not sanitized, so results can differ from file targets.
