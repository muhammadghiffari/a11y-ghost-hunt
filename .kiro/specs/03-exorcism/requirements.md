# Requirements Document: Exorcism

## Introduction
Exorcism turns ghosts into fixes. For every ghost the System offers a **recipe** in one of three modes:
- **Auto**: deterministic and safe, needs nothing from the user (for example fix a low-contrast color).
- **Assisted**: needs a value only a human can provide (for example the alt text of an image). The System never invents content.
- **Manual**: explanation and guidance only.

Recipes edit the **Sanitized HTML** (the canonical source from spec 01), the page is re-audited, and the result is shown as a before/after ghost diff plus a readable change list. Everything is reversible.

Depends on spec 01 (ghosts, report, diff, `useAudit`) and spec 02 (`core/color.ts`). Priority tags: **[MVP]** / **[STRETCH]**. This spec has no stretch items on purpose: a small set of trustworthy fixes beats many risky ones.

## Glossary
- **Recipe**: a named, deterministic edit that targets one ghost.
- **Plan**: the list of plan items, one per ghost.
- **Change**: a record of one attribute (or title) edit with before and after values.
- **Applied, still haunted**: a ghost whose recipe was applied but which the re-audit still reports.

## Requirements

### Requirement 1: Exorcism plan [MVP]
**User Story:** As a developer, I want to see what can be fixed and how, before anything changes, so that I stay in control.

#### Acceptance Criteria
1. FOR a list of ghosts, THE System SHALL produce exactly one plan item per ghost, in the same order, each with: ghost id, rule id, mode, recipe id (or none), a title, and a plain-language description of the change that will be made.
2. THE mode SHALL follow the table in `.kiro/steering/axe-rules-cheatsheet.md` (auto: `color-contrast`, `link-in-text-block`, `meta-viewport`, `tabindex`, `scrollable-region-focusable`; assisted: `html-has-lang`, `document-title`, `image-alt`, `button-name`, `link-name`, `select-name`, `label`; manual: everything else).
3. THE System SHALL resolve every ghost selector against the audited document (spec 01, Requirement 2.9: the Sanitized HTML plus the nodes `buildSrcdoc` inserts into `<head>`), never against a plain parse of the Sanitized HTML. THE System SHALL downgrade a ghost to manual, with a stated reason, WHEN its target is not a single selector string, WHEN the selector resolves to anything other than exactly one element of the audited document, or WHEN the selector points inside `<head>` and is not unique there (it matches no element, several elements, or one of the inserted nodes).
4. THE System SHALL downgrade a `color-contrast` ghost to manual WHEN its contrast data is missing or its colors cannot be parsed.
5. THE plan SHALL be computed from the current source and SHALL be recomputed whenever the source changes.

### Requirement 2: Auto recipes [MVP]
**User Story:** As a developer, I want the obvious fixes done for me, so that I can focus on the ones that need judgment.

#### Acceptance Criteria
1. FOR `color-contrast`, THE System SHALL set the element's inline `color` (with `!important`, so it wins over stylesheets) to the color that has the same hue and saturation as the current foreground, whose lightness (HSL, 0.5 steps) is closest to the current lightness and whose contrast against axe's reported background meets axe's `expectedContrastRatio`; the contrast SHALL be measured on the final 8-bit color. WHEN no lightness can meet the target, THE ghost SHALL fall back to manual; WHEN the current color already meets the target, THE System SHALL make no change.
2. FOR `link-in-text-block`, THE System SHALL set `text-decoration: underline !important` in the link's inline style, preserving its other inline declarations.
3. FOR `meta-viewport`, THE System SHALL remove the `user-scalable` and `maximum-scale` declarations from the viewport `content`, keep every other declaration in its original order, and join them with `, `.
4. FOR `tabindex`, THE System SHALL remove the `tabindex` attribute WHEN the element is natively focusable (`a[href]`, `area[href]`, `button`, `input` that is not hidden, `select`, `textarea`, `summary`) and otherwise set `tabindex="0"`.
5. FOR `scrollable-region-focusable`, THE System SHALL set `tabindex="0"` on the element WHEN it has no `tabindex`.

### Requirement 3: Assisted recipes [MVP]
**User Story:** As a developer, I want to be asked for the content only I know, so that fixes are real and not made-up placeholders.

#### Acceptance Criteria
1. THE System SHALL ask for one input per assisted ghost: a language code for `html-has-lang` (sets `lang` on `<html>`); text for `document-title` (adds `<title>` to `<head>` when missing, otherwise replaces its text); a choice of "Decorative image" or text for `image-alt` (decorative sets `alt=""`); text for `button-name`, `link-name`, `select-name` and `label` (sets `aria-label`).
2. THE System SHALL reject blank (empty or whitespace-only) text with an inline error next to the field, and SHALL NOT apply that recipe; the "Decorative image" choice is the only way to produce an empty `alt`.
3. THE value written to the page SHALL be exactly the user's input after trimming surrounding whitespace; the System SHALL NOT generate, translate or rewrite content.
4. THE System SHALL validate that a language code matches `^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$` and that text is at most 200 characters, and SHALL show a specific error otherwise.
5. THE System MAY prefill a suggestion (the first `<h1>` text for the title, `placeholder` or `name` for a label, `en` for the language); a suggestion SHALL only be applied after the user confirms it by applying the recipe.

### Requirement 4: Manual guidance [MVP]
**User Story:** As a developer, I want a clear explanation for ghosts that cannot be fixed automatically, so that I know what to do next.

#### Acceptance Criteria
1. FOR every manual ghost, THE System SHALL show a plain-language explanation of the problem, the "how to fix" guidance for its rule, the axe help text with its link, and the element's HTML snippet.
2. THE guidance table SHALL cover every rule id listed in the cheatsheet; for any other rule id the System SHALL show the axe `help` and `helpUrl`.
3. WHERE a rule has a detailed guide, THE System SHALL show it after the short guidance of 4.1, which stays: a summary with who is affected and the WCAG 2.2 criteria axe maps the rule to (or the statement that axe lists the rule as a best practice), then the sections Steps (with common mistakes), Examples, Verify and Sources in that order, each a native `details` element. WHERE a rule has no detailed guide, THE System SHALL show the short guidance and the sentence "A detailed guide for this rule is not written yet."
4. EVERY source of a detailed guide SHALL be an `https` URL on `www.w3.org`, `dequeuniversity.com` or `developer.mozilla.org` whose shape matches its kind (`w3c-understanding`, `w3c-technique`, `apg`, `axe`, `mdn`), and no other text of the guide SHALL contain a URL. EVERY cited criterion SHALL exist in WCAG 2.2 with its W3C name and level and SHALL NOT be 4.1.1 Parsing (obsolete in WCAG 2.2); the cited criteria SHALL be exactly the WCAG criteria in the axe-core tags of the guide's rules.
5. EVERY example of a detailed guide SHALL be checked with the project's axe-core, `AXE_TAGS` and result types: the incorrect markup SHALL be a violation of its rule; the correct markup SHALL pass that rule (or, where the fix removes what the rule looks at, leave it inapplicable, with another correct example that passes) and SHALL have no violation of any rule in Chromium. Examples that axe cannot judge in jsdom (layout, colors, frames, page-level results) SHALL be checked in Chromium, and the guide SHALL say why.
6. A detailed guide SHALL exist only for a rule that axe-core reports as a violation under `AXE_TAGS`, SHALL contain no sponsored text, no legal-risk language and no promise of conformance, and SHALL state in one sentence what automated tools miss for the rule and that the hand check covers it.

### Requirement 5: Apply and re-audit [MVP]
**User Story:** As a developer, I want to apply fixes and immediately see the effect, so that I can prove the page got better.

#### Acceptance Criteria
1. THE System SHALL provide "Exorcise" for a single plan item and "Exorcise all auto fixes"; assisted items with valid input SHALL be included in "Exorcise all ready fixes".
2. WHEN fixes are applied, THE System SHALL re-audit the new source and show a summary with counts of fixed, remaining and new ghosts and the Haunting Level before and after (for example "7 fixed, 2 remaining, 0 new. Haunting level 62 to 18"), announced in a polite live region.
3. A ghost whose recipe was applied and which is still reported SHALL be labelled "Applied, still haunted" with a link to its guidance.
4. THE System SHALL keep a history of sources so that "Undo last" restores the previous source exactly and re-audits, and "Reset to original" restores the first source.
5. WHEN new ghosts appear after applying fixes, THE summary SHALL say so explicitly and list them; the System SHALL NOT hide or exclude them.
6. THE System SHALL disable apply controls while an audit is running.
7. AFTER an undo, THE System SHALL offer "Redo", which restores the source that the undo replaced, byte for byte, and re-audits; WHEN a new fix is applied after an undo, THE System SHALL discard the redo entries; WHEN there is nothing to undo or redo, the matching control SHALL be disabled. "Reset to original" SHALL behave like repeated undo, so Redo can step forward again.
8. THE history SHALL hold at most `HISTORY_MAX` (50) sources including the original; WHEN an apply would exceed it, THE System SHALL drop the oldest entry after the original (the original is always kept for "Reset to original") and SHALL say in the history controls that only the last 49 changes can be undone.

### Requirement 6: Safety invariants [MVP]
**User Story:** As a developer, I want a guarantee that fixes cannot damage my page, so that I can trust the tool with real code.

#### Acceptance Criteria
1. THE recipes SHALL change attributes only, plus adding or filling a single `<title>`: the text content of `<body>` SHALL be identical and the number of elements SHALL be unchanged (except for one added `<title>`).
2. Applying a plan to its own output SHALL produce no further changes.
3. FOR every apply, THE System SHALL return a list of Changes such that reverting those Changes on the output returns a document identical to the input.
4. THE System SHALL NOT edit any element whose selector does not resolve to exactly one element.
5. FOR the same input and inputs, THE System SHALL produce byte-identical output and an identical Change list.

### Requirement 7: Diff and export [MVP]
**User Story:** As a developer, I want to see exactly what changed and take the fixed file, so that I can review and adopt it.

#### Acceptance Criteria
1. THE System SHALL show the list of Changes (selector, attribute, before, after) with each entry linked to its ghost.
2. THE System SHALL show a diff of original and fixed source tokenized by tag and text, marking additions with `+` and removals with `-` (never color alone), collapsing long unchanged runs into "N unchanged".
3. THE System SHALL let the user download the fixed HTML as `<name>-exorcised.html`.
4. THE tokenization SHALL be lossless: joining the tokens SHALL return the original string.
5. BEFORE an assisted fix or a `color-contrast` fix is applied, THE System SHALL show a before/after preview of exactly the Changes that applying it would make (attribute or title, before and after value; for contrast also both colors as swatches with their text values and both contrast ratios), and SHALL apply nothing until the user confirms with "Exorcise". THE previewed Changes SHALL equal the Changes of the apply that follows.
