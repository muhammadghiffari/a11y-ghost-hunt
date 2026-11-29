# Requirements Document: Audit Engine

## Introduction
The audit engine is the heart of A11y Ghost Hunt. It takes an HTML page from the user, makes it safe, runs axe-core against it inside a locked-down sandbox, and turns every violation node into a **Ghost**. It also computes the **Haunting Level**, produces a machine- and human-readable **Report**, and compares two audits (**Ghost diff**).

This spec covers `src/core` (pure logic), `src/runner` (the code that runs inside the audited page) and the minimal React glue that hosts the sandbox (`AuditFrame`, `useAudit`, a basic intake panel). Visual polish belongs to spec 04.

Priority tags: **[MVP]** must ship; **[STRETCH]** only after every MVP item in specs 01-05 is green.

## Glossary
- **Source HTML**: the text the user provided.
- **Sanitized HTML**: Source HTML after the Sanitizer. This is the canonical document for auditing and for Exorcism selectors.
- **Ghost**: one axe *violation node*. **Shadow**: one axe *incomplete* (needs review) node.
- **Species**: the category label of a ghost, assigned from its axe rule id.
- **Haunting Level**: integer 0-100 summarizing the ghosts.
- **Runner**: the plain JavaScript file injected into the audited page that runs axe and posts the result to the parent.
- **Nonce**: random hex string created per audit run; used for the CSP script allow-list and for message authentication.

## Requirements

### Requirement 1: Intake and sanitize [MVP]
**User Story:** As a developer, I want to load a page by choosing a demo, pasting HTML or uploading a file, so that I can audit it without risking my browser.

#### Acceptance Criteria
1. WHEN the user chooses a bundled demo, pastes text, or uploads a file with extension `.html` or `.htm`, THE System SHALL accept the content as Source HTML.
2. IF the Source HTML is empty or whitespace-only, larger than `MAX_INPUT_BYTES` (512 KB), or an uploaded file has any other extension, THEN THE System SHALL reject it with a message that names the reason (and the limit where relevant) and SHALL NOT start an audit.
3. THE Sanitizer SHALL parse Source HTML with an inert `DOMParser` and SHALL remove every `<script>`, `<iframe>`, `<object>`, `<embed>`, `<base>`, `<noscript>` and `<meta http-equiv="refresh">` element, and every attribute whose name starts with `on` (case-insensitive).
4. THE Sanitizer SHALL replace the value of `href`, `src`, `action`, `formaction`, `xlink:href`, `poster` and `background` attributes with `#` WHEN the value, after removing all characters U+0000 to U+0020 and lowercasing, starts with `javascript:` or `vbscript:`.
5. THE Sanitizer SHALL return a `SanitizeReport` with the exact number of removals per category, so the UI can tell the user what was stripped.
6. THE Sanitizer SHALL be idempotent: sanitizing Sanitized HTML SHALL return identical HTML and an all-zero removal report.
7. THE Sanitizer SHALL NOT change text content, element order, or any attribute other than those named in criteria 3 and 4, and SHALL preserve the doctype if present and SHALL NOT add one.
8. THE Sanitizer SHALL count (without removing) external resources that cannot load in the sandbox, and WHEN the count is above zero THE System SHALL show a notice such as "3 external resources can't load here; results reflect the page without them".
9. THE Sanitizer SHALL remove every SVG `<animate>` and `<set>` element whose `attributeName`, lowercased, is `href` or `xlink:href`, and SHALL count each removal in `SanitizeReport` as `smilHref`, so that SMIL cannot write a `javascript:` URL after sanitizing. (Defense in depth: the CSP and the sandbox already block such a URL.)

### Requirement 2: Sandboxed audit [MVP]
**User Story:** As a developer, I want the audit to run in an isolated sandbox, so that a hostile page cannot touch the app or my data.

#### Acceptance Criteria
1. THE System SHALL render Sanitized HTML in an `<iframe>` through `srcdoc` with `sandbox="allow-scripts"` and SHALL NOT use `allow-same-origin`, `allow-top-navigation`, `allow-popups` or `allow-forms`.
2. THE System SHALL insert as the first child of `<head>` a CSP `<meta>` equivalent to `default-src 'none'; script-src 'nonce-<nonce>'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'`, and SHALL insert its own `<script>` elements (carrying the nonce) only at the end of `<head>`, leaving `<body>` byte-for-byte as sanitized.
3. WHEN the page has loaded, THE Runner SHALL run axe-core with the tag set in `AXE_TAGS` and `resultTypes: ['violations', 'incomplete']`, attach to each node its page-relative bounding rectangle (or `null` when it cannot be resolved to one element), and post the result to the parent window.
4. THE parent SHALL accept a message only IF `event.source` is the audited iframe's window AND the message's `source` field is `ghost-hunt-runner` AND its nonce equals the nonce of the current run AND its body passes schema validation; THE parent SHALL ignore every other message silently.
5. IF no valid message arrives within `AUDIT_TIMEOUT_MS` (10 s), THEN THE System SHALL show a timeout error with a Retry action and SHALL NOT show partial ghosts.
6. THE System SHALL audit at a selectable viewport width of 375, 768 or 1280 CSS px (default 1280), and WHEN the width changes THE System SHALL re-audit and replace the ghost list.
7. WHILE an audit is running, THE System SHALL announce "Auditing..." in a polite live region and SHALL disable the Haunt button; WHEN it ends THE System SHALL announce the result or error.
8. THE Runner SHALL cancel link navigation and form submission inside the audited page, so that clicking inside the Haunted Page never loads another document.
9. THE System SHALL provide the audited document (the Sanitized HTML plus exactly the nodes that `buildSrcdoc` inserts into `<head>`) to other modules, so that a selector computed by axe in the iframe resolves to the same element outside it; removing the inserted nodes SHALL return the Sanitized HTML byte for byte.
10. WHEN a hostile page (with `<script>`, an `onerror` attribute, a `javascript:` link, `<meta http-equiv="refresh">` and an SVG `<animate attributeName="href">`) is audited, THE System SHALL deliver ghosts with non-null rects to the parent, and none of the page's code SHALL run or change the app's DOM, `localStorage`, `sessionStorage` or cookies.

### Requirement 3: Ghost model [MVP]
**User Story:** As a developer, I want each violation to become a stable, well-described ghost, so that I can track and fix them one by one.

#### Acceptance Criteria
1. FOR every node of every axe violation, THE System SHALL create exactly one Ghost containing: `id`, `ruleId`, `impact`, `species`, `wcag` (list of success criteria), `target` (flattened selector path), `html` (the node's HTML snippet truncated to `SNIPPET_MAX` = 300 characters), `rect` (or `null`), `help`, `helpUrl`, `summary` (axe failure summary), and for `color-contrast` ghosts the `contrast` data (`fgColor`, `bgColor`, `contrastRatio`, `expectedContrastRatio`) when axe provides it. A missing impact SHALL be treated as `minor`.
2. THE Ghost `id` SHALL equal `ruleId + "::" + target.join(" >> ")`, and SHALL be identical across runs on the same Sanitized HTML.
3. THE System SHALL assign species by exact rule id from the table in `.kiro/steering/axe-rules-cheatsheet.md`; any other rule id starting with `aria-` SHALL be Hex; every remaining rule id SHALL be Wisp.
4. THE System SHALL derive the `wcag` list from the rule's tags that match `wcag<digit><digit><1-2 digits>` (for example `wcag143` becomes `1.4.3`), ignoring level tags such as `wcag2aa`, sorted ascending and without duplicates.
5. THE System SHALL order ghosts by impact (critical, serious, moderate, minor), then by `ruleId`, then by `id`, using code-unit string comparison so the order never depends on locale.
6. FOR every node of every axe *incomplete* result, THE System SHALL create one Shadow with the same fields (without `impact`) plus the axe message; Shadows SHALL be listed separately and SHALL NOT affect the Haunting Level.

### Requirement 4: Haunting Level [MVP]
**User Story:** As a developer, I want a single number and label, so that I can see at a glance how haunted a page is and whether a fix helped.

#### Acceptance Criteria
1. THE System SHALL compute `W` as the sum of ghost weights (critical 10, serious 6, moderate 3, minor 1) and the Haunting Level as `round(100 * (1 - 0.5 ^ (W / 20)))`.
2. THE Haunting Level SHALL be an integer from 0 to 100, SHALL be 0 if and only if there are no ghosts, and SHALL never decrease when a ghost is added.
3. THE System SHALL label the level: 0 Calm, 1-19 Uneasy, 20-49 Restless, 50-79 Haunted, 80-100 Cursed, and SHALL always present the number, the label and a plain sentence together (for example "Haunting level 62 of 100: Haunted").

### Requirement 5: Report [MVP]
**User Story:** As a developer, I want to export the result, so that I can attach it to a ticket or compare it in CI.

#### Acceptance Criteria
1. THE System SHALL build a Report object: `schemaVersion`, `tool` (name and axe version), `target` (name and width), `level`, `label`, `counts` (total, by impact, by species, shadows), `ghosts`, `shadows` and a `disclaimer`. Ghosts in the Report SHALL omit `rect`. The Report SHALL contain no timestamps.
2. THE System SHALL export the Report as JSON and as Markdown, and every text taken from the page (selectors, snippets, help text) SHALL be escaped so it cannot break Markdown table structure or inject Markdown or HTML.
3. FOR every valid Report, parsing its serialized JSON with the Report schema SHALL return an equal Report.
4. THE disclaimer SHALL state that automated checks find only part of the accessibility problems and that the report is not a compliance statement; the System SHALL NOT claim a page is "compliant" or "accessible" anywhere.

### Requirement 6: Ghost diff [MVP]
**User Story:** As a developer, I want to compare two audits of the same page, so that I can prove which ghosts a fix removed and whether it created new ones.

#### Acceptance Criteria
1. GIVEN a before list and an after list of ghosts, THE System SHALL partition ghost ids into `fixed` (only in before), `remaining` (in both) and `new` (only in after).
2. THE three sets SHALL be pairwise disjoint, `fixed` plus `remaining` SHALL equal the ids of before, and `remaining` plus `new` SHALL equal the ids of after.
3. WHEN before and after are equal, THE System SHALL return empty `fixed` and `new`, and `remaining` equal to all ids.

### Requirement 7: Determinism and performance [MVP]
**User Story:** As a developer, I want the same input to give the same output, so that CI results and demos are trustworthy.

#### Acceptance Criteria
1. FOR the same Source HTML, width, axe version and browser, THE System SHALL produce byte-identical Report JSON.
2. THE System SHALL complete the audit of each bundled demo page within `AUDIT_TIMEOUT_MS`.
