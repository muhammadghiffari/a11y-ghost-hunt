# Design Document: Exorcism

## Overview
Exorcism runs entirely in the parent page on the **Sanitized HTML string**: parse with `DOMParser`, resolve each ghost's selector to exactly one element, apply a recipe (attribute edits only), serialize, and feed the new string back into spec 01's audit. The audited iframe is never edited directly.

Why this is safe and testable:
- Selectors come from axe on the srcdoc, whose `<body>` is byte-identical to the sanitized body (spec 01, Requirement 2.2). The `<head>` is not: the CSP `<meta>` shifts every head child by one. So Exorcism parses with `buildAuditDocument` (spec 01, Requirement 2.9), which has exactly the srcdoc's structure, resolves and edits there, then calls `stripInjected` before serializing. A selector therefore resolves to the element axe saw, in head and body alike.
- Recipes are small pure functions over a DOM element. Safety invariants (text unchanged, element count unchanged, idempotent, reversible, deterministic) are properties we can check on generated documents.
- Anything uncertain (ambiguous selector, missing data) is downgraded to manual rather than guessed.

```mermaid
flowchart LR
  G[Ghosts + Sanitized HTML] --> P[planExorcism]
  P --> UI[ExorcismPanel: auto / assisted / manual]
  UI -->|Exorcise| A[applyPlan]
  U[User inputs] --> A
  A --> H[new HTML + Changes]
  H --> HIS[(history stack)]
  H --> AU[useAudit: re-audit]
  AU --> D[diffGhosts + level before/after]
  D --> S[Summary live region]
  H --> DV[DiffView + change list]
  HIS -->|Undo / Reset| AU
```

## Components and Interfaces
All in `src/exorcism/` (may use DOM APIs; receives a `DOMParser` or `Document` as a parameter, never reaches for globals so it stays testable under jsdom).

### `types.ts`
```ts
export type Mode = 'auto' | 'assisted' | 'manual';
export type RecipeId = 'contrast-fg' | 'link-underline' | 'viewport-zoom' | 'tabindex-fix'
                     | 'scrollable-focus' | 'html-lang' | 'doc-title' | 'img-alt' | 'aria-label';
export interface InputSpec { kind: 'lang' | 'title' | 'alt' | 'label'; label: string; maxLength: number; allowDecorative: boolean }
export interface PlanItem {
  ghostId: string; ruleId: string; mode: Mode; recipeId: RecipeId | null;
  title: string; description: string;
  reason?: string;            // why a ghost was downgraded to manual
  input?: InputSpec; prefill?: string;
}
export type UserInput = { text: string } | { decorative: true };
export type UserInputs = Record<string, UserInput>;                 // key: ghostId
export type Change =
  | { kind: 'attr'; ghostId: string; selector: string; name: string; before: string | null; after: string | null }
  | { kind: 'title'; ghostId: string; before: string | null; after: string };   // before null: element was added
export interface ApplyResult { html: string; changes: Change[]; skipped: { ghostId: string; reason: string }[] }
```

### `select.ts`
`resolveSingle(doc: Document, target: string[]): Element | null`: `doc` is always the audit document from `buildAuditDocument`. Returns the element only when `target.length === 1`, the selector is valid (try/catch), `querySelectorAll` finds exactly one element, and that element is not an inserted node (`[data-ghost-hunt-injected]`). `headSelectorProblem(doc, sel): string | null` (replaces the earlier `isPositionalHeadSelector`, which banned every positional head selector): for a selector whose match lies inside `<head>`, returns a reason when it matches zero, several, or an inserted node, else `null`. Positional head selectors are allowed when they are unique, because the audit document has the same head positions as the srcdoc.

### `contrast.ts`
```ts
export function rgbToHsl(c: Rgb): { h: number; s: number; l: number };      // l in 0..100
export function hslToRgb(h: number, s: number, l: number): Rgb;              // rounds to 8-bit
export function fixForeground(fg: Rgb, bg: Rgb, target: number): Result<Rgb, 'UNREACHABLE'>;
```
`fixForeground`: if `contrastRatio(fg, bg) >= target` return `fg`. Otherwise scan `l` over 0, 0.5, ..., 100 (201 candidates) keeping hue and saturation of `fg`, convert each to 8-bit RGB, keep those with `contrastRatio(candidate, bg) >= target`, and return the one with the smallest `|l - l_current|` (ties: the lower `l`). No candidate: `UNREACHABLE`. Brute force on purpose: 201 evaluations is nothing, it is obviously correct, and it avoids reasoning about monotonicity. (Black or white always reaches at least 4.58:1 against any background, so 4.5:1 and 3:1 are always reachable.)

### `plan.ts`
`planExorcism(ghosts: Ghost[], doc: Document): PlanItem[]` (`doc` from `buildAuditDocument`). For each ghost: look up the rule in `RECIPE_TABLE` (rule id -> mode, recipe id, title, description, input spec); check `resolveSingle` and `headSelectorProblem`; for `color-contrast` check that `ghost.contrast` exists and both colors parse; otherwise return a manual item with `reason`. Prefill values are read from the document (first `h1`, `placeholder`, `name`).

### `recipes/` (one file per recipe)
```ts
export interface RecipeContext { doc: Document; ghost: Ghost; input?: UserInput }
export interface Recipe {
  id: RecipeId;
  apply(el: Element, ctx: RecipeContext): Change[];   // empty array = nothing to do
}
```
- `contrastFg`: parse `ghost.contrast.fgColor`, `bgColor`; `fixForeground(fg, bg, expectedContrastRatio)`; set `style` via the inline-style helper below with `color: <hex> !important`.
- `linkUnderline`: `text-decoration: underline !important`.
- `viewportZoom`: split `content` on commas and semicolons, trim, drop keys `user-scalable` and `maximum-scale` (case-insensitive), join with `, `.
- `tabindexFix`: natively focusable test, then remove or set `0`.
- `scrollableFocus`: set `tabindex="0"` when absent.
- `htmlLang`, `docTitle`, `imgAlt`, `ariaLabel`: validated user input only.

Inline-style helper `setInlineDeclaration(el, prop, value, important)`: parse the existing `style` attribute into ordered declarations, replace or append `prop`, write back as `a: b; c: d`, and return a `Change` with the full before and after attribute strings. Never touches other declarations.

### `validate.ts`
`validateInput(spec: InputSpec, input: UserInput): Result<string, string>` (trims; blank rejected unless decorative; max 200; `lang` regex). Returns the exact string to write, or an error message such as "Alternative text can't be empty. Pick 'Decorative image' if it carries no meaning."

### `apply.ts`
```ts
export function applyPlan(html: string, plan: PlanItem[], inputs: UserInputs, ghosts: Ghost[], parser: DOMParser): ApplyResult;
export function revertChanges(html: string, changes: Change[], parser: DOMParser): string;
```
`applyPlan`: build the audit document once (`buildAuditDocument(html, parser)`); for each plan item with mode auto (always) or assisted (when input present and valid) re-resolve the element, run the recipe, collect changes, record `skipped` for invalid input or unresolvable selector; call `stripInjected`; serialize as `doctype + documentElement.outerHTML` (same serializer as spec 01). `revertChanges` uses the same audit document so selectors in `Change` records resolve identically. `revertChanges` walks the changes in reverse and restores each `before` (null removes the attribute; a `title` change with `before: null` removes the added element). Because `applyPlan` returns `ApplyResult.html` as the new source, the history stores plain strings and Undo and Redo are exact by construction; `revertChanges` exists so the Change records can be verified (Property 12) and could drive per-item undo later.

Preview (R7.5): `previewItem(html, item, inputs, ghosts, parser)` is `applyPlan` restricted to one plan item, returning its `changes` without touching the history. The UI renders those Changes; "Exorcise" then runs the real `applyPlan` on the same inputs. Because both are the same pure function on the same input, the preview cannot disagree with the result (Property 17).

### `history.ts` (pure, no DOM)
```ts
export interface History { entries: readonly string[]; index: number }   // entries[0] is the original; index points at the current source
export function createHistory(original: string): History;
export function push(h: History, html: string): History;                 // drops entries after index (redo branch); drops entries[1] when length would exceed HISTORY_MAX; no-op when html equals the current source
export function undo(h: History): History;                              // index - 1, floor 0
export function redo(h: History): History;                              // index + 1, ceiling entries.length - 1
export function reset(h: History): History;                             // index 0, entries kept (so redo works)
export function current(h: History): string;
export function canUndo(h: History): boolean; export function canRedo(h: History): boolean;
```
`HISTORY_MAX = 50` lives in `src/core/constants.ts`. Whole strings are stored; at 512 KB per source the cap bounds memory at about 25 MB in the worst case.

### `htmlDiff.ts`
```ts
export function tokenizeForDiff(html: string): string[];          // /<!--[\s\S]*?-->|<[^>]*>|[^<]+/g, lossless
export type DiffOp = { op: 'keep' | 'add' | 'remove'; token: string };
export function diffTokens(before: string[], after: string[]): DiffOp[];     // via `diffArrays` from 'diff'
export function collapseUnchanged(ops: DiffOp[], context: number): Array<DiffOp | { op: 'skip'; count: number }>;
```
The regexp must cover the whole string: add a final alternative `|[\s\S]` so stray `<` characters are kept (this is what makes joining lossless).

### `guidance.ts`
`GUIDANCE: Record<string, { why: string; how: string }>` for every rule id in the cheatsheet, plus `guidanceFor(ruleId, axeHelp, axeHelpUrl)` with the fallback.

### `guidanceDetail.ts`, `guidanceSources.ts` and `core/wcag22.ts` (Requirements 4.3 to 4.6)
Detailed guides are data next to the short text, which stays unchanged and stays the fallback.
```ts
export interface GuideDetail {
  rules: readonly string[];               // axe rule ids; one guide may serve several (aria-*-name)
  summary: string; affected: string;      // plain words
  criteria: readonly { id: string; name: string; level: 'A' | 'AA' | 'AAA'; understandingUrl: string }[];
  steps: readonly string[];               // numbered, imperative
  examples: readonly { ruleId: string; scope: 'fragment' | 'document';
                       bad: { markup: string; why: string }; good: { markup: string; why: string } }[];
  mistakes: readonly string[];
  verify: readonly { method: 'keyboard' | 'screen-reader' | 'zoom' | 'visual'; text: string }[];
  automationLimit: string;                // one sentence (R4.6)
  sources: readonly { title: string; url: string; kind: SourceKind }[];
  browserOnly?: string;                   // why jsdom cannot judge the examples (R4.5)
}
export function detailFor(ruleId: string): GuideDetail | null;               // exact own key only
export function guideFor(ruleId: string, axeHelp: string, axeHelpUrl: string): { short: GuidanceView; detail: GuideDetail | null };
export function examplePage(fragment: string): string;                     // the clean page a fragment is checked in
export function sourceProblem(source: GuideSource): string | null;         // https, allowed host, shape of its kind
export function urlsIn(text: string): string[];                            // scheme://, www., //host, mailto:, tel:, data:, javascript:
```
`src/core/wcag22.ts` holds the 86 success criteria of WCAG 2.2 (id, W3C name, level, Understanding slug); 4.1.1 is listed apart as obsolete. A criterion's `understandingUrl` is `https://www.w3.org/WAI/WCAG22/Understanding/<slug>.html`. The cited criteria of a guide are exactly the WCAG tags of its rules in the installed axe-core, so a best-practice rule cites none. A rule that axe reports only as "needs review" (`reviewOnFail`, for example `bypass` and `duplicate-id-aria` in 4.14.1) or that `AXE_TAGS` does not run (`duplicate-id`) never becomes a ghost and gets no guide.
`GuidanceBlock` renders, after the existing facts list: the summary, who is affected and the criteria (always visible), then one `details` element each for Steps (an ordered list, then common mistakes), Examples ("Incorrect" and "Correct" as text labels, markup as React text in `pre`, wrapped, never rendered as HTML), Verify (the one-sentence limit first) and Sources (only links that pass `sourceProblem`). Without a guide it shows "A detailed guide for this rule is not written yet." The props do not change.

### UI (`src/ui/components`)
`ExorcismPanel` (tabs or sections: Auto, Assisted, Manual), `PlanItemCard`, `AssistedForm` (label, input, inline error with `aria-describedby`, "Decorative image" checkbox for images), `ExorcismSummary` (polite live region), `ChangeList`, `DiffView` (monospace, `+`/`-` prefixes plus a visually distinct style), `FixPreview` (the before/after Changes of one assisted or contrast item, with swatches and ratios for contrast, shown before "Exorcise"), `HistoryControls` ("Undo last", "Redo", "Reset to original", and the 49-change limit note). State: a `useExorcism` hook holding `history: History` (from `history.ts`), `inputs`, `lastApplied: Set<ghostId>` and the pre-apply audit snapshot used for the before/after summary.

## Data Models
`PlanItem`, `Change`, `ApplyResult`, `UserInput(s)` above. Recipe table row:
```ts
{ ruleId: 'image-alt', mode: 'assisted', recipeId: 'img-alt',
  title: 'Describe the image',
  description: 'Adds alt text you provide, or alt="" if you mark the image as decorative.',
  input: { kind: 'alt', label: 'Alternative text', maxLength: 200, allowDecorative: true } }
```

## Correctness Properties
Generators: `exorcismScenario` builds small HTML documents from a grammar (`img`, `a`, `button`, `select`, `input`, `div[tabindex]`, a viewport `meta`, scrollable `div`, nested text) giving every element a unique `id`, and ghosts whose target is `#<id>` for a random supported rule id, with contrast data when the rule is `color-contrast` (random fg, bg, expected ratio 3 or 4.5).

### Property 1: The plan has one item per ghost, in order, with the table's mode
*For any* ghosts and document, the plan has the same length and order as the ghosts, and each item's mode is the table mode for its rule unless the item is downgraded to manual with a `reason`.
**Validates: Requirements 1.1, 1.2**

### Property 2: Selectors that do not resolve to one element are never edited
*For any* ghost whose selector matches zero or several elements of the audit document, is not a single string, matches an inserted node, or points inside `<head>` without being unique there, the plan item is manual with a reason, and `applyPlan` leaves the document unchanged for it.
**Validates: Requirements 1.3, 6.4**

### Property 3: Contrast fix meets the target
*For any* fg, bg and target in {3, 4.5}, when `fixForeground` returns a color, `contrastRatio(result, bg)` is at least the target.
**Validates: Requirements 2.1**

### Property 4: Contrast fix is the identity when passing, and idempotent
*For any* fg, bg, target: if `contrastRatio(fg, bg) >= target`, the result is `fg`; and applying `fixForeground` to its own output returns the same color.
**Validates: Requirements 2.1, 6.2**

### Property 5: Contrast fix never lowers contrast
*For any* fg, bg, target, `contrastRatio(result, bg) >= contrastRatio(fg, bg)`.
**Validates: Requirements 2.1**

### Property 6: Viewport fix removes only the blocking declarations
*For any* `content` string of comma- or semicolon-separated declarations, the output has no `user-scalable` or `maximum-scale` key (any case), keeps all other declarations in their original order, and applying the recipe again changes nothing.
**Validates: Requirements 2.3**

### Property 7: Tabindex fix never leaves a positive value
*For any* element with a positive `tabindex`, the result has no positive `tabindex`: removed when the element is natively focusable, `0` otherwise.
**Validates: Requirements 2.4**

### Property 8: Blank input is rejected, valid input is written verbatim
*For any* string, `validateInput` rejects it when its trimmed form is empty (for text kinds), and otherwise returns exactly the trimmed string; the value written to the document equals that string character for character.
**Validates: Requirements 3.2, 3.3**

### Property 9: Language and length validation
*For any* string, a language code is accepted if and only if it matches `^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$`, and any text longer than 200 characters after trimming is rejected.
**Validates: Requirements 3.4**

### Property 10: Recipes change attributes only
*For any* scenario, after `applyPlan` the `body` text content is identical to before, and the element count is identical except for at most one added `<title>`.
**Validates: Requirements 6.1**

### Property 11: Applying twice changes nothing more
*For any* scenario, applying the same plan and inputs to the output of the first apply yields `changes: []` and an identical document.
**Validates: Requirements 6.2**

### Property 12: Changes revert exactly
*For any* scenario, `revertChanges(result.html, result.changes)` serializes to the same string as the (parsed and re-serialized) input.
**Validates: Requirements 6.3**

### Property 13: Apply is deterministic
*For any* scenario, two calls to `applyPlan` return identical `html` and identical `changes`.
**Validates: Requirements 6.5**

### Property 14: Tokenization is lossless
*For any* string (including stray `<`, comments, unicode and very long text), `tokenizeForDiff(s).join('') === s`.
**Validates: Requirements 7.4**

### Property 15: Diff operations reconstruct both sides
*For any* two token lists, the `keep` and `remove` tokens of `diffTokens` in order equal the first list, the `keep` and `add` tokens equal the second, and diffing a list with itself yields only `keep`.
**Validates: Requirements 7.2**

### Property 16: Undo, redo, undo restores the same source byte for byte
*For any* original source and any sequence of pushes (including more than `HISTORY_MAX`, and pushes after an undo), `current(undo(redo(undo(h))))` equals `current(undo(h))` byte for byte, `current(redo(undo(h)))` equals `current(h)` whenever `canUndo(h)`, a push after an undo leaves `canRedo` false, `entries.length` never exceeds `HISTORY_MAX`, and `entries[0]` is always the original.
**Validates: Requirements 5.4, 5.7, 5.8**

### Property 17: The preview equals the apply
*For any* scenario and any assisted or `color-contrast` plan item, the Changes returned by `previewItem` equal the Changes returned by `applyPlan` on that single item with the same inputs, and `previewItem` returns the same Changes when called twice.
**Validates: Requirements 7.5**

### Property 18: The guide lookup is total
*For any* string used as a rule id (including `__proto__`, `constructor` and the ids that have a guide), `guideFor` returns without throwing, its `short` equals `guidanceFor` for the same arguments, and its `detail` is present exactly when `GUIDE_DETAILS` has an own key for that string.
**Validates: Requirements 4.2, 4.3**

### Property 19: The fallback is shown exactly when there is no guide
*For any* rule id, `GuidanceBlock` shows "A detailed guide for this rule is not written yet." if and only if `detailFor` returns null, and shows the short guidance ("What is wrong", "How to fix it") in both cases.
**Validates: Requirements 4.3**

### Property 20: No guide text carries a URL outside its sources
*For any* text with a URL-like string inserted (any letter case of the scheme, `www.`, protocol-relative `//host`, `mailto:`, `javascript:`), `urlsIn` finds it; and for every guide, every URL that `urlsIn` finds in its texts is the URL of one of its sources.
**Validates: Requirements 4.4**

## Error Handling
| Situation | Behavior |
|---|---|
| Selector invalid, missing or ambiguous | Plan item is manual; reason shown ("Selector matches 3 elements, so no automatic edit") |
| Input blank or invalid | Inline error, recipe skipped, other fixes still applied |
| Contrast fix unreachable | Manual with reason |
| Re-audit times out after apply | Show the timeout error with Retry; the new source stays, Undo remains available |
| Apply produced no changes | Message "Nothing to change"; no history entry |
| Undo with empty history | Button disabled |
| Redo with nothing to redo (none yet, or a fix was applied after an undo) | Button disabled |
| History full (50 sources) | Oldest entry after the original is dropped; the note "Only the last 49 changes can be undone" is shown |

## Testing Strategy
- **Property tests**: Properties 1-17 under jsdom (Property 16 is DOM-free). Shared `exorcismScenario` generator in `tests/arbitraries.ts`.
- **Unit tests**: one table-driven test per recipe with a concrete before/after (for example `#767676` on `#ffffff` at 4.5 stays; `#999999` on `#ffffff` becomes a darker gray that passes), `setInlineDeclaration` preserving other declarations, guidance covers every cheatsheet rule id, and a `meta-viewport` ghost with a positional selector is fixed on a page whose head has several `<meta>` elements (the review's selector-drift case).
- **Detailed guides (R4.3 to R4.6)**: `tests/core/wcag22.test.ts` (86 criteria, unique and ordered ids, slugs that follow the names, 4.1.1 absent, every WCAG tag of the installed axe-core known); `tests/exorcism/guidanceDetail.test.ts` (shape, criteria against the table and against axe's tags, sources against the allowlist and their kinds, one axe source per rule matching axe's own `helpUrl`, Properties 18 and 20); `tests/exorcism/guidanceDetail.examples.test.ts` (every example through axe in jsdom, with the browser-only rules skipped and named); `tests/ui/GuidanceBlock.test.tsx` (section order, `details`, fallback, Property 19); `tests/e2e/guide-examples.spec.ts` (every example through axe in Chromium, no skips).
- **E2E (Playwright)**: on a bundled demo, "Exorcise all auto fixes" lowers the Haunting Level and creates no new ghosts; blank alt text shows the inline error and applies nothing; entering valid text fixes the `image-alt` ghost; "Undo last" restores the source textarea to exactly the original; the summary is announced (assert the live region text).
