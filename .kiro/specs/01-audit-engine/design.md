# Design Document: Audit Engine

## Overview
Pipeline: **intake -> validate -> sanitize -> build srcdoc -> sandboxed iframe + runner (axe) -> validated message -> map to ghosts -> level -> report / diff**.

Design choices that matter:
- **Sanitized HTML is the canonical document.** The audit, the selectors in ghost ids, and (in spec 03) the Exorcism edits all operate on it, so a selector always resolves to the same element.
- **Our scripts live only at the end of `<head>`.** The body is never touched, so selectors computed by axe in the iframe match selectors in the parent's parse of the same HTML.
- **No user script ever runs.** The Sanitizer removes scripts and the CSP allows only scripts carrying the per-run nonce, so a Sanitizer bug alone still does not run user code.
- **Core is pure.** Mapping, scoring, diffing and reporting are plain functions that are cheap to property-test. Only `sanitize.ts` and `srcdoc.ts` receive a `DOMParser` as a parameter.

```mermaid
flowchart LR
  A[Demo / paste / upload] --> B[validateInput]
  B -->|ok| C[sanitizeHtml]
  C -->|ok| D[buildSrcdoc]
  D --> E[iframe sandbox=allow-scripts]
  E --> F[runner.js + axe-core]
  F -->|postMessage + nonce| G[acceptMessage]
  G --> H[mapResults]
  H --> I[hauntingLevel]
  H --> J[buildReport]
  H --> K[diffGhosts]
  B -->|error| X[Error message]
  C -->|NO_FIXED_POINT| X
  G -->|timeout| Y[Timeout + Retry]
```

```mermaid
sequenceDiagram
  participant UI as useAudit (parent)
  participant F as iframe (opaque origin)
  UI->>UI: nonce = crypto.getRandomValues
  UI->>F: srcdoc (CSP meta first, scripts last in head)
  F->>F: runner waits for load, runs axe, collects rects
  F-->>UI: postMessage {source, nonce, type:result, payload}
  UI->>UI: event.source === iframe.contentWindow ? nonce equal ? schema ok ?
  UI->>UI: mapResults, level, store; clear timeout
  Note over UI,F: no valid message in 10 s => TIMEOUT
```

## Components and Interfaces

### `src/core/constants.ts`
```ts
export const MAX_INPUT_BYTES = 512 * 1024;
export const AUDIT_TIMEOUT_MS = 10_000;
export const WIDTHS = [375, 768, 1280] as const;
export const DEFAULT_WIDTH = 1280;
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] as const;
export const IMPACTS = ['critical', 'serious', 'moderate', 'minor'] as const;       // severity order
export const IMPACT_WEIGHTS = { critical: 10, serious: 6, moderate: 3, minor: 1 } as const;
export const LEVEL_SCALE = 20;                                                        // W at which the level is 50
export const LEVEL_BANDS = [
  { label: 'Calm', min: 0, max: 0 }, { label: 'Uneasy', min: 1, max: 19 },
  { label: 'Restless', min: 20, max: 49 }, { label: 'Haunted', min: 50, max: 79 },
  { label: 'Cursed', min: 80, max: 100 },
] as const;
export const SNIPPET_MAX = 300;
export const MAX_MARKERS = 60;                                                        // used by spec 04
export const REPORT_SCHEMA_VERSION = 1;
export const URL_ATTRIBUTES = ['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'background'] as const;
export const REMOVED_ELEMENTS = ['script', 'iframe', 'object', 'embed', 'base', 'noscript'] as const;
export const SMIL_ELEMENTS = ['animate', 'set'] as const;                             // removed when attributeName is href or xlink:href (R1.9)
export const SMIL_URL_ATTRIBUTE_NAMES = ['href', 'xlink:href'] as const;
export const SPECIES = ['Faded', 'Nameless', 'Lost', 'Poltergeist', 'Imp', 'Hex', 'Babel', 'Doppelganger', 'Shackle', 'Wisp'] as const;
export const DISCLAIMER =
  'Automated checks find only part of the accessibility problems on a page. This report is not a compliance statement.';
```

### `src/core/types.ts`
```ts
export type Impact = (typeof IMPACTS)[number];
export type Species = (typeof SPECIES)[number];
export interface Rect { x: number; y: number; width: number; height: number }   // page-relative CSS px
export interface ContrastData { fgColor: string; bgColor: string; contrastRatio: number; expectedContrastRatio: number }
export interface Ghost {
  id: string; ruleId: string; impact: Impact; species: Species; wcag: string[];
  target: string[]; html: string; rect: Rect | null; help: string; helpUrl: string; summary: string;
  contrast?: ContrastData;
}
export interface Shadow {
  id: string; ruleId: string; species: Species; wcag: string[]; target: string[]; html: string;
  rect: Rect | null; help: string; helpUrl: string; message: string;
}
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
// Raw axe subset (what the runner posts)
export interface RawCheck { id: string; data?: unknown; message?: string }
export interface RawNode {
  target: Array<string | string[]>; html: string; impact?: Impact | null; failureSummary?: string;
  any: RawCheck[]; all: RawCheck[]; none: RawCheck[]; rect: Rect | null;
}
export interface RawRule { id: string; impact?: Impact | null; tags: string[]; help: string; helpUrl: string; nodes: RawNode[] }
export interface RunnerPayload { axeVersion: string; documentHeight: number; violations: RawRule[]; incomplete: RawRule[] }
```

### `src/core/sanitize.ts`
```ts
export interface SanitizeReport {
  removed: { script: number; iframe: number; object: number; embed: number; base: number; noscript: number;
             metaRefresh: number; link: number; eventHandler: number; scriptUrl: number; smilHref: number };
  externalResources: number;
}
export type InputError = { code: 'EMPTY' | 'TOO_LARGE' | 'NOT_HTML_FILE'; message: string };
export function validateInput(input: { text: string; fileName?: string }): Result<string, InputError>;
export type SanitizeError = { code: 'NO_FIXED_POINT'; message: string };   // message: "This page cannot be audited safely."
export function sanitizeHtml(html: string, parser: DOMParser): Result<{ html: string; report: SanitizeReport }, SanitizeError>;
```
Algorithm: `parser.parseFromString(html, 'text/html')`; walk with `querySelectorAll('*')`; remove elements in `REMOVED_ELEMENTS`, `meta[http-equiv]` whose lowercase value is `refresh`, every `<link>` whose `rel` is not stylesheet or icon (counted as `removed.link`: the tokens must all be in `LINK_REL_ALLOWED` and at least one in `LINK_REL_REQUIRED_ONE_OF`, so preconnect, dns-prefetch, prefetch, prerender, preload, modulepreload, import and a missing `rel` are removed), and `SMIL_ELEMENTS` (matched by lowercase local name, so it works inside SVG) whose lowercase `attributeName` is in `SMIL_URL_ATTRIBUTE_NAMES`; for every remaining element delete attributes starting with `on`; for URL attributes apply the `javascript:` / `vbscript:` test and set `#`. Serialize as `doctype + documentElement.outerHTML` (doctype only when the parsed document has one). Counting external resources: `link[rel~=stylesheet][href]`, `img[src]`, `source[src]`, `video[src]`, `audio[src]`, `track[src]`, `input[type=image][src]` whose value does not start with `data:` or `#`. Nodes removed inside removed parents are counted once (remove top-down).

**Fixed point and `NO_FIXED_POINT`.** One parse-clean-serialize pass is repeated until a pass returns exactly its input, at most `MAX_SANITIZE_PASSES` (4) times, where the confirming pass counts (an input that changes in three passes and is confirmed by the fourth is accepted). `sanitizeHtml` returns `ok: true` only from the pass that reproduced its input, so every returned `html` is a fixed point: sanitizing it again returns `ok: true` and the same `html`. If the cap is reached first, it returns `{ ok: false, error: { code: 'NO_FIXED_POINT', message } }` and never the last pass: the page the browser parses would differ from the page that was cleaned. The benign `<plaintext>hi` is such an input (each pass writes closing tags that the next parse reads as text). `MAX_SANITIZE_PASSES` is not raised to cover it: more passes do not help `<plaintext>`. The caller treats the error like an input rejection: no srcdoc is built, no frame is rendered, no audit starts (see Error Handling).

**What R1.6 and R1.7 promise.** Serializing a parsed tree does not always give markup that parses back to the same tree (for example `<math><table><p><form>` gains a second `<p>`; foster parenting can nest an `<a>` that re-parsing hoists out). No serialize-based sanitizer can keep such a tree. R1.7 (no change to text, element order or other attributes) therefore holds for inputs whose first parse survives serialization, and Property 3 only claims it for those. R1.6 (idempotence) holds for every input the sanitizer accepts and is replaced by `NO_FIXED_POINT` for inputs that reach no fixed point within `MAX_SANITIZE_PASSES`.

Known edge cases (the property tests will probe them): `<template>` content, SVG `<a xlink:href>`, SVG `<animate attributeName="href" values="javascript:...">` and `<set attributeName="xlink:href" to="javascript:...">`, attribute names with odd case, entity-encoded `javascript&colon;` (the parser decodes entities before we see the value, so the test is on the decoded value).

### `src/core/srcdoc.ts`
```ts
export interface SrcdocOptions { nonce: string; axeSource: string; runnerSource: string }
export function buildSrcdoc(sanitizedHtml: string, opts: SrcdocOptions, parser: DOMParser): string;
```
Parses the sanitized HTML, inserts the CSP `<meta>` as `head.firstChild`, appends three nonce-carrying `<script>` elements to `head`: axe-core, a config script (`window.__GHOST_HUNT__ = {nonce, tags, timeoutMs}` as JSON with `<` escaped as `\u003c`), and the runner. In any script text, `</script` is rewritten to `<\/script`. Never touches `body`. Every inserted node carries `data-ghost-hunt-injected` (attributes do not change `:nth-child` positions).

**Selector drift in `<head>` (R2.9).** The CSP `<meta>` shifts every original head child by one position, so a positional head selector from axe (for example `head > meta:nth-child(3)`) points at a different element in a plain parse of the Sanitized HTML. Selectors are therefore resolved against the same document that was audited, never against a plain parse:
```ts
export function buildAuditDocument(sanitizedHtml: string, parser: DOMParser): Document; // same head insertions as buildSrcdoc, empty script text, no nonce
export function stripInjected(doc: Document): void;                                     // removes the CSP meta at the first position of <head> and the marked <script> elements in <head>
```
`buildSrcdoc` is implemented as "build the audit document with the real script text and nonce, then serialize", so the two cannot drift apart. Exorcism (spec 03) resolves and edits in `buildAuditDocument(...)`, calls `stripInjected`, then serializes with the same `doctype + documentElement.outerHTML` serializer. A head selector that does not resolve to exactly one original element of that document is downgraded to manual (spec 03, Requirement 1.3).

`stripInjected` removes only what `buildAuditDocument` inserted, found by position: the `<meta>` that is the first element child of `<head>` and carries `data-ghost-hunt-injected`, and the `<script>` elements in `<head>` that carry it. It does not remove every node with the attribute, so a page that uses the attribute on its own elements loses nothing (the Sanitizer has already removed the page's scripts).

### `src/core/acceptMessage.ts`
```ts
export function acceptMessage(
  e: { source: unknown; data: unknown },
  iframeWindow: unknown,
  nonce: string,
): Result<RunnerPayload, 'IGNORED' | 'RUNNER_ERROR'>;
```
Pure: returns `IGNORED` unless source, `data.source`, nonce and zod schema all match. A matching `type: 'error'` message returns `RUNNER_ERROR`.

### `src/runner/runner.js` (plain JS, no imports)
Reads `window.__GHOST_HUNT__`; on `load` calls `axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations', 'incomplete'] })`; for every node with `target.length === 1 && typeof target[0] === 'string'` resolves `document.querySelector(target[0])` and, only when exactly one element matches, records `getBoundingClientRect()` plus `scrollX/scrollY` as `rect`, else `null`. Measures `documentHeight = Math.max(documentElement.scrollHeight, body.scrollHeight)`. Posts `JSON.parse(JSON.stringify(result))` with `parent.postMessage(msg, '*')` (the sandboxed origin is opaque, so `'*'` is the only possible target; the payload is the user's own page data). Installs capture-phase `click` and `submit` listeners that call `preventDefault()` (R2.8). Wraps everything in try/catch and posts `{type: 'error'}` on failure.

### `src/core/ghosts.ts`
```ts
export function flattenTarget(t: Array<string | string[]>): string[];   // nested arrays (shadow DOM) joined with ' >>> '
export function ghostId(ruleId: string, target: string[]): string;       // ruleId + '::' + target.join(' >> ')
export function compareGhosts(a: Ghost, b: Ghost): number;                // impact rank, ruleId, id; code-unit comparison
export function mapResults(p: RunnerPayload): { ghosts: Ghost[]; shadows: Shadow[] };
```
Contrast data: look through `any`, `all`, `none` for the first check with `id === 'color-contrast'` and a `data` object holding string `fgColor`, `bgColor` and numeric `contrastRatio`, `expectedContrastRatio` (parse `expectedContrastRatio` from strings like `"4.5:1"`).

### `src/core/species.ts` and `src/core/wcag.ts`
`speciesFor(ruleId: string): Species` (table from the cheatsheet, `aria-` prefix then `Wisp`). `extractWcag(tags: string[]): string[]` using `/^wcag(\d)(\d)(\d{1,2})$/`, sorted numerically by (a, b, c), de-duplicated.

### `src/core/level.ts`
`hauntingLevel(ghosts: Pick<Ghost,'impact'>[]): number`, `levelLabel(level: number): LevelLabel`, `levelSentence(level: number): string`.

### `src/core/diff.ts`
`diffGhosts(before: Ghost[], after: Ghost[]): { fixed: string[]; remaining: string[]; new: string[] }` (ids, each sorted with code-unit order).

### `src/core/report.ts`
```ts
export const ReportSchema: z.ZodType<Report>;                 // zod
export function buildReport(i: { name: string; width: number; axeVersion: string; ghosts: Ghost[]; shadows: Shadow[] }): Report;
export function serializeReport(r: Report): string;           // JSON.stringify with fixed key order, 2-space indent, trailing newline
export function parseReport(s: string): Result<Report, string>;
export function reportToMarkdown(r: Report): string;
export function mdCell(s: string): string;                     // newlines -> space, '|' -> '\|', '<' '>' '&' escaped, backticks neutralized
```

### React glue (minimal; spec 04 styles it)
- `useAudit(width, options?)`: owns nonce, timeout and status (`idle | auditing | done | error`). `options` is `{ timeoutMs?, prepare? }`, where `prepare(source, nonce)` returns `Result<{ srcDoc, sanitizeReport }, AuditError>` (the default sanitizes, then calls `buildSrcdoc`; tests swap it). It returns `{ status, payload, error, sanitizeReport, srcDoc, runId, frameHeight, statusMessage, errorMessage, frameRef, run(source), rerun() }`. `run` audits a source text that `validateInput` already accepted. A change of `width` re-audits (R2.6). Mapping the payload to ghosts and shadows (`mapResults`) happens outside the hook. When `prepare` returns an error, the run ends at once with status `error`, `srcDoc` is `null`, no listener or timer is installed, and the previous run's frame is dropped.
- `AuditFrame`: renders the polite status region, the `role="alert"` error region and, only while `srcDoc` is not `null`, the iframe with `sandbox="allow-scripts"`, `srcDoc`, `title="Audited page"`; sets its width and (after the result) its height from `documentHeight`. A page that `prepare` refused (`NO_FIXED_POINT`) therefore shows its message and no iframe.
- `IntakePanel`: demo select, textarea, file input, sanitize notices, error text.

## Data Models
The types above are the data models. Report JSON example (abridged):
```json
{
  "schemaVersion": 1,
  "tool": { "name": "a11y-ghost-hunt", "axeVersion": "x.y.z" },
  "target": { "name": "cursed-bakery.html", "width": 1280 },
  "level": 62, "label": "Haunted",
  "counts": { "total": 9, "byImpact": { "critical": 2, "serious": 4, "moderate": 2, "minor": 1 },
              "bySpecies": { "Faded": 3, "Nameless": 3 }, "shadows": 2 },
  "ghosts": [ { "id": "image-alt::img:nth-child(2)", "ruleId": "image-alt", "impact": "critical" } ],
  "shadows": [],
  "disclaimer": "Automated checks find only part of the accessibility problems on a page. This report is not a compliance statement."
}
```
(`bySpecies` lists every species in `SPECIES` order in the real output, zeros included.)

## Correctness Properties
Each property is implemented as one fast-check test named `Property N: ...` (see `.kiro/steering/testing.md`).

### Property 1: Sanitizer output is safe
*For any* generated HTML (including obfuscated `javascript:` schemes with mixed case, tabs and newlines, `on*` attributes, and SVG `animate`/`set` elements targeting `href`), parsing the Sanitizer's output again yields a document with no `script`, `iframe`, `object`, `embed`, `base`, `noscript` element, no `meta[http-equiv=refresh]`, no `animate` or `set` whose `attributeName` is `href` or `xlink:href`, no attribute whose name starts with `on`, and no URL attribute whose normalized value starts with `javascript:` or `vbscript:`.
**Validates: Requirements 1.3, 1.4, 1.9**

### Property 2: Sanitizer is idempotent
*For any* HTML for which `sanitizeHtml` returns `ok: true`, sanitizing the returned `html` again returns `ok: true`, the same `html` and an all-zero removal report. Inputs that return `NO_FIXED_POINT` are discarded with `fc.pre` (fast-check fails a run with too many discards, so a generator that produced only such inputs would fail). Unit tests next to the property cover the rest: `<plaintext>hi` returns `NO_FIXED_POINT`, and the 3-pass `<form><mtext></form><form>` and an input that needs exactly `MAX_SANITIZE_PASSES` passes are accepted.
**Validates: Requirements 1.6**

### Property 3: Sanitizer preserves content and counts honestly
*For any* HTML whose first parse survives serialization (re-parsing the serialized first parse gives the same element names and text, line endings folded), the visible text of the output equals the visible text of the input minus the text inside removed elements; the output element count equals the input element count minus the removed elements (and their descendants); and each `removed` counter equals the number of items actually removed.
**Validates: Requirements 1.5, 1.7**

### Property 4: srcdoc leaves the body alone and puts scripts last in the head
*For any* sanitized HTML and any script text (including text containing `</script>`), parsing the srcdoc gives a `body.innerHTML` equal to that of the sanitized input, the CSP `<meta>` is `head.firstChild`, every injected `<script>` is in `head` after all original head children and carries the nonce, and the script text round-trips.
**Validates: Requirements 2.1, 2.2**

### Property 5: One node, one ghost, bounded snippet
*For any* generated axe results, `ghosts.length` equals the total number of violation nodes, `shadows.length` equals the total number of incomplete nodes, and every `html` snippet is at most `SNIPPET_MAX` characters.
**Validates: Requirements 3.1, 3.6**

### Property 6: Ghost ids are deterministic and unique per (rule, target)
*For any* (ruleId, target), `ghostId` returns the same string every time; and for two pairs that differ, the ids differ (given that rule ids contain no `::`).
**Validates: Requirements 3.2**

### Property 7: Species assignment is total
*For any* rule id string, `speciesFor` returns a member of `SPECIES`; ids starting with `aria-` that are not in the table return Hex; ids in the table return their table species.
**Validates: Requirements 3.3**

### Property 8: WCAG extraction
*For any* list of tags, `extractWcag` returns only strings of the form `d.d.dd?`, derived from tags matching the pattern, sorted and de-duplicated, and returns `[]` when no tag matches (level tags such as `wcag2aa` never match).
**Validates: Requirements 3.4**

### Property 9: Ordering
*For any* ghost list, sorting yields a permutation of the input, ordered by (impact rank, ruleId, id), and sorting twice equals sorting once; shuffling the input never changes the result.
**Validates: Requirements 3.5**

### Property 10: Level bounds
*For any* ghost list, the level is an integer in 0..100, equals 0 exactly when the list is empty, and equals `round(100 * (1 - 0.5 ^ (W / 20)))`.
**Validates: Requirements 4.1, 4.2**

### Property 11: Level is monotone
*For any* ghost list and any extra ghost, the level after adding it is greater than or equal to the level before.
**Validates: Requirements 4.2**

### Property 12: Label is total and matches the bands
*For any* integer 0..100, `levelLabel` returns exactly one label, consistent with the bands, and the label never changes in the wrong direction as the level grows.
**Validates: Requirements 4.3**

### Property 13: Report round trip
*For any* generated ghosts and shadows, `parseReport(serializeReport(buildReport(x)))` returns an equal Report, and `serializeReport` of the same Report twice is byte-identical.
**Validates: Requirements 5.1, 5.3, 7.1**

### Property 14: Markdown cells cannot break the table
*For any* string `s` (including pipes, backticks, newlines, angle brackets and unicode), `mdCell(s)` contains no raw newline and no unescaped `|`, and a Markdown table row built from it still has the expected number of cells.
**Validates: Requirements 5.2**

### Property 15: Diff partitions the ids and is an identity on equal input
*For any* two ghost lists, `fixed`, `remaining` and `new` are pairwise disjoint, `fixed` + `remaining` equals the ids of before, `remaining` + `new` equals the ids of after, and `diffGhosts(a, a)` returns empty `fixed` and `new`.
**Validates: Requirements 6.1, 6.2, 6.3**

### Property 16: Only authentic messages are accepted
*For any* event, `acceptMessage` accepts if and only if `source` is the iframe window, `data.source` is `ghost-hunt-runner`, the nonce matches and the payload passes the schema; every other event (wrong source, wrong or missing nonce, malformed payload) is ignored.
**Validates: Requirements 2.4**

### Property 17: The audited document matches the srcdoc and strips back to the input
*For any* sanitized HTML, every element of `buildAuditDocument(x)` has the same tag and the same position among its siblings as the corresponding element of the parsed `buildSrcdoc(x)` (so any `:nth-child` selector resolves to corresponding elements in both), and serializing `buildAuditDocument(x)` after `stripInjected` returns `x` byte for byte.
**Validates: Requirements 2.9**

## Error Handling
| Situation | Code | What the user sees | Behavior |
|---|---|---|---|
| Empty or whitespace input | `EMPTY` | "Nothing to haunt: the page is empty." | No audit |
| Over 512 KB | `TOO_LARGE` | "This page is 740 KB; the limit is 512 KB." | No audit |
| Wrong file type | `NOT_HTML_FILE` | "Upload an .html or .htm file." | No audit |
| Sanitizer reaches no fixed point in `MAX_SANITIZE_PASSES` | `NO_FIXED_POINT` | "This page cannot be audited safely." | No srcdoc, no frame, no audit; the previous frame is removed |
| No valid message in 10 s | `TIMEOUT` | "The audit timed out after 10 s." + Retry | Clear ghosts, keep source |
| Runner reports an error | `RUNNER_ERROR` | "The audit failed: <message>." + Retry | Clear ghosts |
| Message from wrong source or nonce | `IGNORED` | nothing | Silently dropped |
| External resources found | n/a | notice with the count | Audit continues |
Errors are values (`Result`), never thrown across the core boundary. Error text is shown in a live region (`role="alert"`).

## Testing Strategy
- **Property tests** (fast-check): Properties 1-17. `numRuns` is 200, and 1000 for the sanitizer, srcdoc and message-acceptance properties (1-4, 16 and 17). The `FC_NUM_RUNS` environment variable, set to a positive integer, replaces every count for quick local runs (`scripts/hooks/test-all.sh` uses 100); CI leaves it unset. Sanitizer and srcdoc tests run with `// @vitest-environment jsdom` (dev dependency `jsdom`), others in the default node environment. Generators in `tests/arbitraries.ts`: `htmlWithInjections`, `axeNode`, `axeResults`, `ghostList`.
- **Unit tests**: `validateInput` (empty, 512 KB boundary, file extensions), table cases for `speciesFor`, `levelLabel` boundaries (0, 1, 19, 20, 49, 50, 79, 80, 100), contrast extraction from a real axe fixture, `mdCell` known strings.
- **Sandbox spike (task 6.0, first)**: `tests/fixtures/hostile.html` holds a `<script>`, an `<img onerror>`, a `javascript:` link, `<meta http-equiv="refresh">`, and an SVG `<a>` with `<animate attributeName="href" values="javascript:...">`. Each payload tries to set a canary in the parent (`parent.name`, `localStorage`, `sessionStorage`, `document.cookie`, a DOM attribute on the app root). The Playwright test audits it (a) through the normal pipeline and (b) through a test-only path that passes the fixture to `buildSrcdoc` unsanitized, so the CSP and the sandbox are tested on their own. Both must keep every canary unset and app storage unchanged; (a) must deliver ghosts to the parent with at least one non-null rect of non-zero size. A test-only probe script carrying the nonce confirms that `parent.document` and `localStorage` throw inside the frame (opaque origin). Re-run this test after any change to CSP, headers, the sandbox attribute or `vite.config.ts` (see `tech.md`).
- **E2E (Playwright)**: paste a small fixture, wait for ghosts, assert expected rule ids present; run a hostile fixture containing scripts, `onerror`, `javascript:` links and an iframe and assert that nothing executes (a `window.name` canary stays unset) and the sanitize notice lists the removals; resize to 375 and assert a re-audit happens; assert the same fixture twice gives byte-identical Report JSON.
