# Design Document: CI Gate

## Overview
Two things live here: the **CLI** (`cli/`) and the **pipeline** (`.github/workflows/gate.yml`). The CLI is split so that almost everything is pure and property-testable: argument parsing, baseline comparison, the ratchet, the gate decision and the report formatting. Only `audit.ts` touches Playwright and the file system.

Parity rule: the CLI does not have its own audit logic. It calls the same `sanitizeHtml`, `buildSrcdoc`, runner, `acceptMessage` and `mapResults` as the app. The only difference is the host that creates the iframe (Playwright instead of the React app). That is what makes the e2e parity test (app ids equal CLI ids) meaningful.

One parser, one engine: the DOM-dependent steps (`sanitizeHtml`, `buildSrcdoc`) run inside the Playwright page with Chromium's own `DOMParser`, not in Node with jsdom. jsdom serializes odd markup (`<template>`, foreign content, unclosed tags) differently from a browser, which would make ghost ids diverge on exactly the pages where parity matters. The pure steps (`acceptMessage`, `mapResults`, `buildReport`, gate, formats) stay in Node.

```mermaid
flowchart LR
  A[argv] --> P[parseCliArgs]
  P --> R[readTargets: glob, size check]
  R --> S[Playwright page: bundled core, sanitizeHtml + buildSrcdoc with the browser DOMParser]
  S --> B[same page: sandboxed iframe + runner]
  B --> M[acceptMessage + mapResults -> Report]
  M --> C[compareToBaseline]
  BL[(baseline.json)] --> C
  C --> G[evaluateGate]
  G --> F[format text / json / md]
  F --> O[stdout / --out / GITHUB_STEP_SUMMARY]
  G --> X[exitCode 0/1]
  P -. usage error .-> X2[exit 2]
```

Pipeline stages, in order (each job `needs` the previous one):
```mermaid
flowchart LR
  lint --> typecheck --> unit[unit-and-property] --> build --> e2e --> self[self-audit] --> demo[demo-audit] --> deploy
```

## Components and Interfaces

### `cli/args.ts` (pure)
```ts
export interface CliOptions {
  targets: string[]; failOn: Impact | 'none'; maxLevel: number | null; baseline: string | null;
  writeBaseline: string | null; allowGrowth: boolean; exact: boolean;
  format: 'text' | 'json' | 'md'; out: string | null; width: 375 | 768 | 1280;
}
export class UsageError extends Error {}
export function parseCliArgs(argv: string[]): CliOptions | { help: true };  // throws UsageError only
```
Uses `util.parseArgs({ strict: true, allowPositionals: true })`. Validation: `failOn` in the allowed set, `maxLevel` an integer 0-100, `width` in `WIDTHS`, at least one target, `--allow-growth` only with `--write-baseline`, `--exact` only with `--baseline`.

### `cli/baseline.ts` (pure)
```ts
export interface Baseline { schemaVersion: 1; axeVersion: string; targets: Record<string, string[]> }
export function parseBaseline(text: string): Baseline;           // throws BaselineError with a clear message
export function serializeBaseline(b: Baseline): string;          // sorted keys and ids, 2 spaces, trailing newline
export function compareToBaseline(currentIds: string[], baselineIds: string[] | undefined):
  { newIds: string[]; knownIds: string[]; fixedIds: string[] };
export function ratchet(old: Baseline | null, current: Record<string, string[]>, axeVersion: string, allowGrowth: boolean): Baseline;
```
`ratchet`: for each target in `current`: if `old` has the target and not `allowGrowth`, keep `old ∩ current`; otherwise take `current`. Targets in `old` but not in `current` are kept untouched (a partial run must not erase other targets).

### `cli/gate.ts` (pure)
```ts
export interface TargetResult { name: string; report: Report }
export interface TargetGate {
  name: string; level: number; label: LevelLabel;
  newIds: string[]; knownIds: string[]; fixedIds: string[];
  reasons: string[]; passed: boolean;
}
export interface GateResult { passed: boolean; targets: TargetGate[] }
export function evaluateGate(results: TargetResult[], baseline: Baseline | null,
  opts: { failOn: Impact | 'none'; maxLevel: number | null; exact: boolean }): GateResult;
export function exitCode(outcome: { gate: GateResult } | { error: unknown }): 0 | 1 | 2;
```
Rules (matches Requirement 2): considered = new ids (or all when no baseline entry); `failOn` fails when a considered ghost's impact rank is at or above the threshold; `maxLevel` fails when `report.level > maxLevel`; `exact` fails when `newIds` or `fixedIds` is non-empty. `passed` is true iff `reasons` is empty. `targets` are sorted by `name`.

### `cli/format.ts` (pure)
`formatText(gate, results)`, `formatJson(gate, results)`, `formatMarkdown(gate, results)`. All sort by target name, never read the clock or the environment. `escapeCell(text)` escapes `\`, `|`, backtick, `<`, `>`, `*`, `_`, `[`, `]`, replaces line breaks with a space, and truncates to 200 characters with an ellipsis character.

### `cli/audit.ts` (impure)
1. Expand globs with `glob` from `node:fs/promises` (stable since Node 22.17; tech.md requires Node 22 or newer) and read files as UTF-8, rejecting files over `MAX_INPUT_BYTES`.
2. Bundle the core once per process: esbuild's JS API builds `cli/browserEntry.ts` (which imports `sanitizeHtml` and `buildSrcdoc` from `src/core` and assigns them to `globalThis.__ghostCore`) as an IIFE in memory (`write: false`), so there is no stale bundle on disk. `src/core` itself stays free of globals.
3. Launch Chromium once and reuse it for all targets. For each target: `page.goto('about:blank')`; `page.addScriptTag({ content: bundle })`; `page.evaluate` calls `__ghostCore.sanitizeHtml(html, new DOMParser())` and `__ghostCore.buildSrcdoc(...)`, creates an `<iframe sandbox="allow-scripts">` sized to the width, sets `srcdoc`, listens for `message`, accepts only when `event.source === iframe.contentWindow`, and resolves with the sanitize report and the raw data (or rejects after `AUDIT_TIMEOUT_MS`).
4. In Node, validate with `acceptMessage` (schema and nonce) and map with `mapResults`; build the `Report` with `buildReport`.
5. Close the browser in `finally`.

### `cli/index.ts`
Wires the pieces, maps errors to exit codes (`UsageError`, `BaselineError`, browser and timeout errors to 2), prints one-line errors to stderr (stack only with `GHOST_HUNT_DEBUG=1`).

### `.github/workflows/gate.yml`
Common job skeleton: `runs-on: ubuntu-latest`, `actions/checkout@v4`, `actions/setup-node@v4` with `node-version: 22` and `cache: npm`, `npm ci`. Jobs `lint`, `typecheck`, `unit-and-property`, `build` (also uploads `dist` as an artifact), `e2e` (`npx playwright install --with-deps chromium firefox`, `npm run test:e2e`; the Firefox project runs only the lens tests, upload `playwright-report/` with `if: always()`), `self-audit`, `demo-audit` (writes `reports/demos.md`, appends to the step summary and uploads `reports/`), `deploy` (`if: github.event_name == 'push' && github.ref == 'refs/heads/main'`, uses `configure-pages@v5`, `upload-pages-artifact@v3`, `deploy-pages@v4`, `environment: github-pages`). The optional `kiro-review` job is included commented out.

### Demo baseline workflow (documented in README)
1. Finish the demos. 2. `npm run cli -- audit "src/demo/*.html" --write-baseline baseline/demos.json --allow-growth`. 3. Commit. 4. From now on CI runs with `--exact`; if axe-core is upgraded, re-record on purpose and say so in the commit message.

## Data Models
`Baseline`, `CliOptions`, `TargetGate`, `GateResult` above. Baseline example:
```json
{
  "schemaVersion": 1,
  "axeVersion": "4.10.0",
  "targets": {
    "src/demo/cursed-bakery.html": ["color-contrast::.hero > h2", "image-alt::img:nth-child(2)"]
  }
}
```
(The axe version shown is an example; the file records the real pinned version.)

## Correctness Properties

Generators: `impactList` (ghost impacts), `targetResult` (a `Report` built from `ghostList`), `baselineArb` (random ids, targets with odd characters), `cliArgv` (random token arrays mixing valid flags, invalid flags and garbage), `nastyText` (pipes, backticks, newlines, angle brackets, unicode).

### Property 1: The impact gate is monotone
*For any* results and baseline (with `maxLevel = null` and `exact = false`, so only the impact condition is in play), if the Gate passes with `failOn = X`, it also passes with every looser threshold (in the order `minor` strictest, then `moderate`, `serious`, `critical`, then `none` loosest), and with `none` the impact condition never fails.
**Validates: Requirements 2.2**

### Property 2: The level gate is exact and monotone
*For any* results, a target passes the level condition if and only if `level <= maxLevel`; raising `maxLevel` never turns a pass into a fail; `maxLevel = 100` always passes the level condition.
**Validates: Requirements 2.3**

### Property 3: Baseline comparison is a partition
*For any* current ids and baseline ids, `newIds` and `knownIds` are disjoint and their union equals the current ids, `fixedIds` equals the baseline ids not in the current ids, and comparing a list with itself gives `newIds = []` and `fixedIds = []`.
**Validates: Requirements 2.1, 3.2**

### Property 4: The ratchet never grows
*For any* old baseline, current ids and `allowGrowth = false`, every target's ids in the result are a subset of the old ids and of the current ids for targets present in both; with `allowGrowth = true` they equal the current ids; targets absent from `current` are unchanged; ids are sorted and unique.
**Validates: Requirements 3.3**

### Property 5: Baseline files round-trip
*For any* valid baseline, `parseBaseline(serializeBaseline(b))` equals a normalized `b` (sorted, unique), serialization is idempotent, and `parseBaseline` of random non-conforming text throws `BaselineError` and nothing else.
**Validates: Requirements 3.1, 3.4**

### Property 6: Reports are deterministic and order-independent
*For any* results, `formatJson`, `formatMarkdown` and `formatText` return identical strings for any permutation of the target list, return the same string when called twice, and contain no ISO timestamps or absolute paths.
**Validates: Requirements 4.4**

### Property 7: Markdown cells cannot break the table
*For any* ghost with `nastyText` in help, target and html, every table row of `formatMarkdown` has exactly the expected number of unescaped `|` separators, contains no raw line break, and contains no unescaped `<`.
**Validates: Requirements 4.3**

### Property 8: Exit codes are total and consistent
*For any* gate result, `exitCode` returns 0 if and only if `passed`, 1 if not `passed`; for any error it returns 2.
**Validates: Requirements 1.4, 2.5**

### Property 9: Argument parsing never crashes
*For any* array of tokens, `parseCliArgs` either returns a valid options object (failOn in the allowed set, maxLevel null or an integer from 0 to 100, width in `WIDTHS`, at least one target) or throws `UsageError`; it never throws anything else.
**Validates: Requirements 1.2, 1.4**

## Error Handling
- Usage errors, bad baseline, axe version mismatch, unreadable file, browser launch failure and audit timeout all exit with code 2 and one sentence on stderr.
- If one target of several fails to audit, the run exits with 2 (a partial result is not a pass), and reports the targets that did finish.
- A file with scripts is audited after stripping them; the removal counts are printed so the result is not misread.
- The browser is always closed, including on errors and on SIGINT.

## Testing Strategy
- Property tests for Properties 1-9 against the pure modules, reusing `ghostList` and `axeResults` from spec 01.
- Unit tests for `parseCliArgs` examples (each invalid combination), the markdown escaping table and the baseline error messages.
- Integration test: run `cli/index.ts` as a child process on a tiny fixture and assert exit codes 0, 1 and 2 and the JSON shape.
- E2E: parity test (app ids equal CLI ids for each demo and for `tests/fixtures/parity-odd.html` with `<template>`, inline SVG and unclosed tags; for that fixture the sanitized HTML must also be equal) and the `demo-audit` command itself.
- Pipeline: after the first push, break something on purpose on a branch (for example lower a contrast token) and confirm the right job turns red and the later jobs are skipped; keep a screenshot for the README and the video.
