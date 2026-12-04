# Requirements Document: Landing Page

## Introduction
The landing page is the first thing a judge opens. In about 30 seconds it must say what A11y Ghost Hunt does, show it working on real data, and offer one button that opens the real tool. It has five sections: (01) hero, (02) hunt, investigate, exorcise preview, (03) the extension, then lens samples, (04) built to be checked, (05) final call to action and footer.

Since 2026-12-03 the primary product is the browser extension of spec 07, and the Tool is its zero-install demo, so the hero and section 03 point at the extension first (Requirements 2.4 and 11); section 03's lens samples (Requirement 4) are stretch, as the lenses are (spec 02).
PR #16 (`feat/brand-landing`, not merged when this edit was made) proposes its own extension-first structure in `docs/SPEC_CHANGES.md` and may supersede this edit.

The page shows real results, not pictures of imagined results. Its preview reads a committed JSON snapshot of a real audit of the Cursed Bakery demo and labels every recorded part as recorded. It never runs axe-core.

This spec owns the root `index.html`, `src/landing/` and the snapshot. It reuses the tokens, fonts, glyphs and some components of spec 04, the lens filters of spec 02 and the CLI audit host of spec 05.

Priority tags: **[MVP]** must ship; **[STRETCH]** only after every MVP item in specs 01-06 is green. Section 04 is MVP but is in the second group of the cut order of `product.md`; section 03's extension part (Requirement 11) is MVP, and its lens samples (Requirement 4) are stretch. Time box: one working day, and no landing polish before the app's vertical slice works (Dec 1).

## Glossary
- **Landing page**: the page served at the site root (`/` under the base path).
- **Tool**: the app of specs 01-04, served at `app/` under the base path.
- **Snapshot**: a committed JSON file (`src/landing/snapshot/cursed-bakery.json`) plus a committed screenshot, both produced by a script from a real audit and a real auto Exorcism of the Cursed Bakery demo.
- **Recorded**: shown from the Snapshot rather than computed on the visitor's machine.
- **Primary CTA**: the "Launch Ghost Hunt" link that opens the Tool, the zero-install demo. In the hero it comes after the Extension action.
- **Extension action**: the hero's first action. It points at the browser extension of spec 07: section 03's install steps, or a GitHub release once a human has published one.

## Requirements

### Requirement 1: Two entry points, no router [MVP]
**User Story:** As a visitor, I want both the landing page and the tool to load from their own URLs, so that links, refresh and the back button work on GitHub Pages.

#### Acceptance Criteria
1. THE build SHALL have two Vite entry points, `index.html` (Landing page) and `app/index.html` (Tool), and SHALL NOT use a client-side router library.
2. WHEN a visitor opens `/` or `app/` under the deployed base path directly or by refreshing, THE server SHALL return the matching page with status 200.
3. THE Primary CTA SHALL be a plain link to the Tool, built from Vite's `BASE_URL`, so it works under any `VITE_BASE`.
4. EACH page SHALL have its own descriptive `<title>`, `<html lang="en">` and exactly one `<h1>`.

### Requirement 2: Section 01, hero [MVP]
**User Story:** As a judge with little time, I want to understand the product from the first screen, so that I know whether to try it.

#### Acceptance Criteria
1. THE hero SHALL show the headline, a support line of at most four short sentences with no superlatives, the Primary CTA "Launch Ghost Hunt", and a secondary link "See how it works" that only scrolls to section 02.
2. THE hero visual SHALL be the Snapshot screenshot of the Cursed Bakery with ghost markers placed from the Snapshot's rects by spec 04's `layoutMarkers`, and SHALL carry the visible text label "Recorded from a real audit of the Cursed Bakery demo".
3. THE hero visual SHALL have a text alternative that states the number of ghosts and the Haunting Level from the Snapshot.
4. THE hero SHALL point at the browser extension first: an Extension action SHALL come before the Primary CTA in DOM order and in visual order and SHALL lead to section 03 (Requirement 11), and the text with the Primary CTA SHALL say that the Tool is the demo that needs no install.

### Requirement 3: Section 02, hunt, investigate, exorcise [MVP]
**User Story:** As a visitor, I want to see the hunt, a lens and a fix in a few clicks, so that I believe the tool works before I open it.

#### Acceptance Criteria
1. THE section SHALL show three numbered steps: (1) select a ghost to see its Ledger row, (2) turn on a lens, (3) see the fix diff and the re-audit result.
2. THE ghost list and Ledger rows SHALL come from the Snapshot and SHALL be rendered with the same components as the Tool (`GhostMarker`, `GhostRow`, `DiffView`).
3. THE lens toggles SHALL apply the real Low vision and Color vision filters of spec 02 to the Snapshot screenshot on the visitor's machine; only built lenses SHALL appear.
4. THE fix diff, the change list and the level before and after SHALL come from the Snapshot and SHALL carry the visible label "Recorded".
5. THE section SHALL NOT simulate a live audit (no timers, fake progress or animated counting that pretend work is happening).
6. EVERY interaction in the section SHALL work with the keyboard alone, and selecting a ghost SHALL update a polite live region.

### Requirement 4: Section 03, lens samples [STRETCH]
**User Story:** As a visitor, I want to see what each lens simulates, so that I understand why the haunting matters.

#### Acceptance Criteria
1. THE section SHALL show one sample per built lens (for Color vision, one per simulation type), each under its real filter from spec 02, with a one-sentence plain explanation of what it simulates.
2. THE section SHALL say that lenses are simulations for empathy and not a diagnosis.
3. IF a lens is not built in the Tool, THEN THE section SHALL NOT show it.
4. THE lens samples SHALL come after the extension part of section 03 (Requirement 11).

### Requirement 5: Section 04, built to be checked [MVP]
**User Story:** As a technical judge, I want to see how the product is made safe and tested, so that I trust its results.

#### Acceptance Criteria
1. THE section SHALL show the stack, the sandbox model as one small diagram with a text equivalent, the CI pipeline stages in order, and links to the repository, the latest self-audit output, the license and the axe-core credit.
2. EVERY statement in the section SHALL be verifiable from the repository or the CI run it links to.
3. THE section SHALL NOT show numbers of tests, properties, users, downloads or stars.

### Requirement 6: Section 05, final call to action and footer [MVP]
**User Story:** As a visitor who has scrolled to the end, I want the next step and the project links in one place.

#### Acceptance Criteria
1. THE section SHALL repeat the Primary CTA and SHALL link to the repository, the documentation, an about text and the licenses (code, fonts, icons, axe-core).
2. THE footer SHALL state in one sentence that the Tool processes pages only in the browser.

### Requirement 7: One product, shared design [MVP]
**User Story:** As a visitor, I want the landing page and the tool to look like one product, so that moving between them is not jarring.

#### Acceptance Criteria
1. THE Landing page and the Tool SHALL share `src/ui/styles/tokens.css`, `src/ui/styles/fonts.css`, the logo and the species glyph sprite; THE Landing page MAY add `src/landing/landing.css`, and THE Tool SHALL NOT load it.
2. THE Landing page SHALL follow `.kiro/steering/design-system.md`, including its Landing section, the focus ring and the contrast pairs.
3. THE logo SHALL be one single-color SVG path that is legible at 16 px (favicon) and 200 px (hero), `aria-hidden` next to the wordmark and named when alone.

### Requirement 8: Honest content [MVP]
**User Story:** As a judge, I want every claim on the page to be true, so that the presentation does not undermine the product.

#### Acceptance Criteria
1. THE Landing page SHALL NOT show testimonials, third-party logos, user or usage counts, awards, benchmarks, pricing or "trusted by" content.
2. THE Landing page SHALL NOT say that any page "is accessible", "complies" or "passes WCAG", and SHALL say that automated checks find only part of the problems.
3. EVERY value shown from the Snapshot SHALL be marked as recorded, and THE Snapshot's ghost ids for the Cursed Bakery SHALL equal those in `baseline/demos.json`, so a stale snapshot fails CI.

### Requirement 9: Accessibility, privacy and performance [MVP]
**User Story:** As a user of assistive technology, I want the landing page to meet the same standard as the tool, so that the product is credible.

#### Acceptance Criteria
1. `npm run audit:self` SHALL also load the built Landing page at `/` and run axe with `AXE_TAGS`, and SHALL fail on any serious or critical violation.
2. THE Landing page SHALL have a skip link to its main content, landmarks with accessible names, no positive `tabindex`, and no keyboard trap, and a Playwright keyboard-only test SHALL reach and operate every control.
3. THE Landing page SHALL reflow at 320 CSS px without horizontal scrolling, SHALL remain usable at 200% text zoom, and its viewport `<meta>` SHALL NOT disable zoom.
4. WHEN motion is reduced (`prefers-reduced-motion: reduce` or `html[data-motion="reduced"]`), THE in-view reveal SHALL show its final state at once.
5. THE Landing page SHALL make no request to another origin, verified by the same request recorder as spec 04 Requirement 10.1.
6. THE Landing page bundle SHALL NOT include axe-core or the runner.
7. THE build SHALL report the gzipped JavaScript size of the Landing page and the total font size; THE targets SHALL be under 150 KB of gzipped JavaScript and about 150 KB of fonts, recorded as targets to measure, and an overrun SHALL be printed as a warning and SHALL NOT fail CI.

### Requirement 10: Forced colors on the landing page [STRETCH]
#### Acceptance Criteria
1. WHEN `forced-colors: active`, THE Landing page SHALL keep its grid hairlines, the focus ring, the preview frame and the marker outlines visible using system colors.

### Requirement 11: Section 03, the extension first [MVP]
**User Story:** As a visitor, I want to learn first that A11y Ghost Hunt is a browser extension I can use on my own pages, so that I know what to install and what it will read.

#### Acceptance Criteria
1. Section 03 SHALL open with the browser extension of spec 07: a heading that names it, at most three plain sentences on what it does (one click on its toolbar button haunts the page in that tab, including `localhost` and pages behind your own login; ghosts appear on the elements and the side panel lists them), and a link to the Tool as the demo that needs no install.
2. Section 03 SHALL show the Load unpacked steps of spec 07 Requirement 10.5, and SHALL link to a GitHub release only after a human has published one (one constant holds the release URL and is `null` until then); until then it SHALL say that the extension is not released yet and SHALL NOT show a download link.
3. Section 03 SHALL show spec 07's privacy and permissions statement and its honest limits (spec 07 Requirements 6.3 and 9.1), imported from the same source as the extension.
4. THE Extension action of the hero (Requirement 2.4) SHALL lead to this part of section 03.

### Requirement 12: Opt-in motion, effects and sound [STRETCH]
**User Story:** As a visitor who wants the haunted night to feel alive, I want to turn on light, motion and a quiet sound myself, so that the page stays calm, readable and silent for everyone who does not.

Tagged [STRETCH]: added on 2026-12-04, after the MVP shipped, from the owner's brief and reference page (`docs/SPEC_CHANGES.md`, "Opt-in motion, effects and sound").

#### Acceptance Criteria
1. THE Landing page SHALL start with its Effects and its ambient sound off. WHEN a visitor arrives with either answer not stored, THE page SHALL show a question after the header ("Turn on effects?", "Turn on ambient sound?", each with "Not now") that is not a modal: it SHALL take no focus when it appears, SHALL trap no focus, SHALL scroll away with the page, and SHALL close with Escape from anywhere on the page, an unanswered question counting as "Not now".
2. THE answers SHALL be kept in `localStorage` (`ghost-hunt-effects`, `ghost-hunt-sound`), read and written inside try/catch so that a browser without storage still works for the visit, and THE header SHALL hold an Effects button whose panel turns either one on or off at any time, each switch with a one-line guide tied to it with `aria-describedby`; Escape SHALL close the panel and return focus to its button.
3. FROM a viewport of 1024 by 480 CSS px, THE header SHALL stay at the top as glass: at least 90% `--surface-page` under a backdrop blur, keeping its text at 4.5:1 and its control edges at 3:1 over a white backdrop, and solid `--surface-page` where `backdrop-filter` is not supported. Controls reached with the keyboard and targets of in-page links SHALL never be hidden under it, and the skip link SHALL stay above it. Below that size the header SHALL scroll away with the page.
4. WHILE the Effects are on, with a mouse or pen (`(hover: hover) and (pointer: fine)`): a lantern light, painted inside the paintings under their scrims, and three small spirits SHALL follow the pointer with an eased lag; buttons and cards SHALL lift on hover; a press SHALL leave at most one ring per 340 ms. From 768 px wide, marked layers of the paintings SHALL shift with the scroll and the pointer by at most 32 px, never the scrims or the text, and the 3D graveyard SHALL lean toward the pointer by at most 3 degrees, only while it draws. Links to a section SHALL glide there with the browser's own smooth scrolling. Nothing SHALL move on its own, the page's scroll SHALL never be captured, and nothing on the page SHALL depend on the Effects or on a pointer.
5. WHEN motion is reduced (`prefers-reduced-motion: reduce` or the Reduce motion button), THE Effects SHALL be off whatever was chosen, and the question and the panel SHALL say why in one plain sentence.
6. THE ambient sound SHALL be generated in the browser with the Web Audio API from noise and sine tones, with no audio file. It SHALL start only from a press on its own control in the current visit (never on load and never on any other interaction, also after a reload where it was on), SHALL fade in, SHALL stay below -20 dBFS at its peak, SHALL pause while the tab is hidden and SHALL stop when turned off.
7. THE code that runs the Effects and the sound SHALL be separate chunks loaded only once each is turned on. Nothing SHALL flash more than three times in any second, shake the page or rush at the visitor.
