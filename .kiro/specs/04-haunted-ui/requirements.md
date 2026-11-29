# Requirements Document: Haunted UI

## Introduction
The Haunted UI is everything the judge sees: the Séance Table (input), the Haunted Page (the stage with the audited page and its ghosts), the Ledger (the accessible list of every ghost), the Haunting meter, three demo pages, and the app shell around them. Design and Presentation are 40% of the score, so this spec is about two things at once: it must look memorable, and it must be a model of accessibility, because the product audits accessibility and is audited by it.

Specs 01-03 provide the logic and the first, plain versions of `AuditFrame`, `LensBar` and `ExorcismPanel`. This spec owns layout, styling, markers, the Ledger, the meter, motion, copy and the demos.

Priority tags: **[MVP]** must ship; **[STRETCH]** only after every MVP item in specs 01-05 is green.

## Glossary
- **Stage**: the scrollable region that holds the Haunted Page iframe, the lens layers and the marker layer.
- **Marker**: the visual badge drawn over the Stage for one ghost.
- **Ledger**: the list of all ghosts (and Shadows) as plain, semantic HTML. It is the full equivalent of the markers.
- **Séance Table**: the input area (demo buttons, paste box, file upload, viewport width) plus the lens bar.
- **Status region**: one visually hidden live region used to announce audit and filter results.

## Requirements

### Requirement 1: App shell, layout and landmarks [MVP]
**User Story:** As a keyboard or screen reader user, I want a predictable page structure, so that I can reach every part without effort.

#### Acceptance Criteria
1. THE page SHALL have `<html lang="en">`, a descriptive `<title>`, exactly one `<h1>`, no skipped heading levels, and the landmarks `<header>`, `<main id="main">` and `<footer>`; every other region SHALL be a `<section>` or `<aside>` with an accessible name (`aria-labelledby` pointing at its heading).
2. THE first focusable element SHALL be a skip link to `#main`, visible on focus, followed by an in-page `<nav aria-label="On this page">` with links to the Séance Table, the Haunted Page, the Ledger and Exorcism.
3. AT viewport widths of 1024 CSS px and above THE System SHALL show the Haunted Page beside a column holding the Ledger and Exorcism; below 1024 px it SHALL stack them in the order Séance Table, Haunted Page, Ledger, Exorcism. THE DOM order SHALL equal the visual order, and THE System SHALL NOT use positive `tabindex` values.
4. AT 320 CSS px wide THE page SHALL not scroll horizontally, except inside the Stage, which SHALL be a focusable scroll region (`role="region"`, `tabindex="0"`, accessible name "Haunted Page, scrollable").
5. THE Séance Table SHALL contain: three demo buttons; a labelled paste `<textarea>`; a labelled file input accepting `.html,.htm`; the viewport width radio group (375, 768, 1280) with visible text labels; and the "Haunt" button. WHEN validation fails THE System SHALL show the message next to the control, linked with `aria-describedby`, and mark the control `aria-invalid="true"`.

### Requirement 2: Ghost markers on the Stage [MVP]
**User Story:** As a sighted user, I want to see where each problem is on the page, so that I connect the list to the real layout.

#### Acceptance Criteria
1. THE marker layer SHALL be a sibling above the iframe, never inside it, SHALL be `aria-hidden="true"`, and SHALL let pointer events pass through everywhere except on the markers themselves.
2. EACH marker SHALL be a `<button>` with `tabindex="-1"` (the Ledger is the keyboard route) that shows the species glyph, and SHALL encode impact redundantly by size, border style and a text label (critical 40 px solid 3 px, serious 36 px solid 2 px, moderate 32 px dashed 2 px, minor 28 px dotted 1 px), never by color alone.
3. WHEN a marker is clicked THE System SHALL select its ghost: mark the matching Ledger row `aria-current="true"`, scroll it into view and move keyboard focus to that row's heading. WHEN a Ledger row's "Show on page" button is activated THE System SHALL scroll the Stage so the marker is visible and give it the selected style.
4. THE System SHALL draw at most `MAX_MARKERS` (60) markers, in ghost order (most severe first). WHEN more ghosts exist THE System SHALL show the notice "Showing 60 of N ghosts on the page. The Ledger lists all of them." next to the Stage.
5. THE marker label (species, rule id, impact as text) SHALL appear on pointer hover and on selection, SHALL stay visible while the pointer is over it, and SHALL be dismissible with Escape without moving focus or the pointer (WCAG 1.4.13).
6. THE System SHALL compute marker positions with a pure function `layoutMarkers` that: centers each marker on its ghost's rectangle scaled to the Stage; clamps the marker fully inside the Stage; rounds to whole pixels; and moves a marker by a deterministic spiral step while its position equals an earlier marker's, so no two markers share a position.
7. A Ghost whose `rect` is `null` SHALL NOT be drawn, SHALL still appear in the Ledger, and its Ledger row SHALL say "No position on the page".

### Requirement 3: The Ledger [MVP]
**User Story:** As a screen reader user, I want the full list of ghosts in a form I can read and navigate, so that I get the same information as a sighted user.

#### Acceptance Criteria
1. THE Ledger SHALL render every Ghost as one `<li>` of an ordered list in ghost order, each row showing: an `<h3>` with the species name and the rule id, the impact as text, the axe help sentence, the WCAG success criteria, the flattened target, the HTML snippet in a `<code>` block, and a "Show on page" button when `rect` is not `null`. Every fact visible on a marker SHALL also be in its row.
2. THE Ledger SHALL offer impact filter buttons (All, Critical, Serious, Moderate, Minor) with `aria-pressed`, and a species `<select>`; filters SHALL apply to both the Ledger and the markers and SHALL combine with AND.
3. WHEN a filter changes THE System SHALL announce "Showing N of M ghosts" in the status region.
4. THE selected ghost's row SHALL carry `aria-current="true"`, and at most one row SHALL carry it.
5. THE Shadows SHALL be listed in a separate `<details>` titled "Shadows (needs a human look): N" with a sentence explaining that automated rules could not decide, and SHALL NOT affect the meter or the filters.
6. WHEN an audit finds no ghosts THE Ledger SHALL say "No automated violations found. Automated tools can't find every issue, so check by hand too." and SHALL NOT claim the page is accessible.
7. THE ghost count shown in the Ledger SHALL equal `report.counts.total` from spec 01.

### Requirement 4: The Haunting meter [MVP]
**User Story:** As a user, I want one clear number and label, so that I can tell if a fix helped.

#### Acceptance Criteria
1. THE meter SHALL be an element with `role="meter"`, accessible name "Haunting Level", `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow` equal to the level and `aria-valuetext` of the form "62 out of 100, Haunted".
2. THE visible text next to the meter SHALL show the same number and label, and SHALL use `levelSentence` from spec 01.
3. WHEN the level changes after an Exorcism THE meter SHALL show the change as text ("62 to 31") in addition to the fill animation, and the fill transition SHALL be at most `--dur-meter` (600 ms) and SHALL be off under reduced motion.

### Requirement 5: Theme and contrast [MVP]
**User Story:** As a user with low vision, I want the app itself to be easy to read, so that the product is credible.

#### Acceptance Criteria
1. THE System SHALL define the tokens of `.kiro/steering/design-system.md` in `src/ui/styles/tokens.css` and SHALL set `color-scheme: dark`. EVERY text and background token pair used in the app SHALL have a contrast ratio of at least 4.5:1, and every non-text UI boundary and focus indicator at least 3:1.
2. EVERY interactive element SHALL show `:focus-visible { outline: 3px solid var(--focus); outline-offset: 3px }`; primary controls SHALL be at least 44 by 44 CSS px and no interactive element SHALL be smaller than 24 by 24 px.
3. THE page SHALL remain usable at 200% text zoom and at 400% browser zoom (320 CSS px reflow) without loss of content or function.
4. THE System SHALL NOT convey any information by color alone (impact, selected, pressed, error and success all have a text or shape cue).
5. THE System SHALL load fonts only from self-hosted files served from the app's own origin, SHALL declare system font stacks as fallbacks in every font token, and SHALL NOT load any font, script or stylesheet from a third-party origin. (The request recorder of Requirement 10.1 verifies this.)

### Requirement 6: Motion [MVP]
**User Story:** As a user sensitive to motion, I want to switch the spooky motion off, so that the app is comfortable.

#### Acceptance Criteria
1. THE ambient motion (fog drift, ghost bob) and every transition SHALL animate only `transform` and `opacity`, at most three layers at once, and nothing SHALL flash more than three times per second.
2. WHEN `prefers-reduced-motion: reduce` matches, OR the "Reduce motion" toggle is on (`html[data-motion="reduced"]`), THE System SHALL stop all ambient animation and all transitions; state changes SHALL still be shown immediately.
3. THE header SHALL contain a "Reduce motion" toggle button with `aria-pressed`, defaulting to the operating system setting, whose choice is remembered with `localStorage` inside `try/catch` (the app SHALL work when storage is unavailable). THIS toggle is also the pause control required for any animation longer than 5 seconds.

### Requirement 7: The app audits itself [MVP]
**User Story:** As a judge, I want proof that a tool about accessibility meets its own standard, so that I trust it.

#### Acceptance Criteria
1. `npm run audit:self` SHALL load the built app in Playwright and run axe with the product's own `AXE_TAGS` in three states: (a) initial, (b) after auditing a demo with ghosts, markers and Ledger visible, (c) with Exorcism applied. THE Haunted Page iframe's content SHALL be excluded because it is the audited document, but the iframe element itself SHALL have a `title`.
2. THE self-audit SHALL fail the process on any violation of impact `serious` or `critical`. Violations of `moderate` or `minor` impact SHALL be fixed; if one cannot be, it SHALL be listed with the reason in `docs/KNOWN_ISSUES.md`, and the self-audit SHALL print it.
3. `eslint-plugin-jsx-a11y` (recommended rules) SHALL report zero errors on `src/ui`.
4. A Playwright test using only keyboard input SHALL complete the full flow: load a demo, Haunt, move through the Ledger, select a ghost, apply an Exorcism fix, undo it, download the fixed HTML. NO keyboard trap SHALL exist, and `docs/KEYBOARD.md` SHALL list the tab order and the shortcuts (Escape closes a marker label).
5. A human SHALL perform at least one screen reader pass (NVDA, VoiceOver or TalkBack) following `docs/MANUAL_A11Y_CHECK.md` before submission, and SHALL record the tool, browser and date in that file. Automated checks do not replace this.

### Requirement 8: Demo pages [MVP]
**User Story:** As a judge with no time, I want ready-made haunted pages, so that I see the product work in ten seconds.

#### Acceptance Criteria
1. THE System SHALL bundle three static demo pages in `src/demo/`: **Cursed Bakery** (a small shop site: weak contrast, images without alt, links in text), **Haunted Hotel** (a booking form: unlabeled inputs, nameless buttons, a positive tabindex) and **Séance Blog** (an article: no `lang`, no `<title>`, a skipped heading, zoom blocked by the viewport meta).
2. EACH demo SHALL be a single self-contained HTML file smaller than 20 KB with inline CSS, no `<script>`, and no external requests, and the Sanitizer SHALL report zero removals for it.
3. EACH demo SHALL produce at least one ghost whose recipe is `auto`, one `assisted` and one `manual` (spec 03), so the Exorcism demo is meaningful.
4. THE expected ghost counts per demo SHALL be stored as ranges (minimum and maximum per impact) in `tests/e2e/budgets.json`, recorded from the first real audit and never guessed, and the e2e test SHALL assert the ranges. AFTER "Exorcise all auto fixes" the level SHALL be strictly lower than before.
5. THE demos SHALL use fictional brands only and no real person or business; text SHALL be readable and playful without mocking any person.
6. THE demo files SHALL be the same ones audited by the CLI in spec 05, so the app and the CLI can be compared.

### Requirement 9: Copy, states and errors [MVP]
**User Story:** As a first-time visitor, I want to know what to do and what happened, so that I never feel lost.

#### Acceptance Criteria
1. THE first-run state SHALL explain in at most two sentences what the app does and offer one primary button, "Haunt the Cursed Bakery", that loads the demo and audits it.
2. WHILE an audit runs THE System SHALL show "Auditing..." and SHALL announce it once in the status region (spec 01, Requirement 2.7).
3. EVERY error (empty input, input too large, wrong file type, timeout, runner failure) SHALL state the reason in plain language and a next step (for example "Choose a .html file" or a Retry button), and SHALL NOT blame the user.
4. THE copy SHALL never say a page "is accessible", "complies" or "passes WCAG". It SHALL say what was found, and a short "What automated testing can and can't do" section SHALL say that only part of WCAG can be tested automatically and that manual checks are still needed.
5. THE copy SHALL be playful in headings and labels (ghosts, haunting, exorcism) and plain in details and instructions. Species names describe defects and SHALL NOT mock people.
6. THE notices from spec 01 (what the Sanitizer removed, external resources that cannot load) SHALL appear in the Séance Table after Haunt.

### Requirement 10: Privacy [MVP]
**User Story:** As a developer with private HTML, I want to know my code never leaves my browser.

#### Acceptance Criteria
1. ALL processing SHALL happen in the browser. THE System SHALL make no network request except for same-origin static assets, and an e2e test SHALL record every request during a full flow (demo, paste, Exorcism, download) and fail on any other origin.
2. THE System SHALL use no analytics and no cookies. `localStorage` SHALL hold only the motion preference and the last viewport width.
3. THE footer SHALL state in one sentence that pages are processed only in the browser. Downloads SHALL be created client-side from a `Blob`.

### Requirement 11: Forced colors and high contrast [STRETCH]
#### Acceptance Criteria
1. WHEN `forced-colors: active` THE System SHALL use system colors, replace shadows with borders, and keep marker outlines, focus rings and glyph outlines visible.
2. THE e2e suite SHALL include one Playwright run with `forcedColors: 'active'` that checks the focus ring and the markers are visible.

### Requirement 12: Deep links [STRETCH]
#### Acceptance Criteria
1. THE System SHALL encode the demo name, viewport width and selected ghost id in the URL hash (`#demo=cursed-bakery&w=768&ghost=<id>`), and WHEN the page loads with such a hash THE System SHALL restore that state, ignoring unknown or malformed parts without error.
2. THE hash SHALL NOT contain the user's pasted HTML; deep links only work for bundled demos.

### Requirement 13: Dissolve animation [STRETCH]
#### Acceptance Criteria
1. WHEN a ghost disappears after an Exorcism THE System SHALL play a dissolve on its marker (opacity and transform, at most 400 ms), unless motion is reduced.
2. THE Ledger SHALL remove the row and the status region SHALL announce "N ghosts exorcised" regardless of the animation.
