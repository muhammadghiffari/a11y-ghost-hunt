# Requirements Document: Lenses

## Introduction
Lenses let a developer *experience* a page the way people with different abilities do, so a ghost is not just a rule id but something felt. There are four lenses: **Low vision** (blur and reduced contrast), **Flashlight** (restricted field of view), **Color vision** (protanopia, deuteranopia, tritanopia, achromatopsia) and **Keyboard candles** (the real tab order drawn as a trail).

Lenses are simulations for building empathy and finding problems. They are not diagnoses and never replace testing with people. This spec also holds the shared color utilities that spec 03 (Exorcism) reuses.

Depends on spec 01 (`AuditFrame`, runner, `Rect`). Priority tags: **[MVP]** / **[STRETCH]**. Since 2026-12-03 the primary product is the browser extension (spec 07), and every lens is stretch: Requirements 1 to 8 are [STRETCH] and wait for spec 07's gate (`product.md`). Low vision and Color vision stay the first lenses to build, then Flashlight and Keyboard candles. Requirement 9 (color utilities) stays [MVP], because Exorcism (spec 03) uses it.

## Glossary
- **Stage**: the area that shows the audited page (iframe) and the ghost markers above it.
- **Lens state**: one object describing which lenses are on and their settings.
- **Tabbable**: an element a keyboard user can reach with the Tab key.
- **Candle**: a numbered marker on a tabbable. **Trail**: the line connecting candles in tab order.

## Requirements

### Requirement 1: Lens bar [STRETCH]
**User Story:** As a developer, I want one place to switch lenses on and off, so that I can compare how the page feels with each.

#### Acceptance Criteria
1. THE System SHALL provide a Lens bar with one toggle button per built lens (Low vision and Color vision first, then Flashlight and Keyboard candles once their tasks are done), each exposing its state with `aria-pressed`. THE Lens bar SHALL NOT show a toggle for a lens that is not built.
2. THE System SHALL allow several lenses at once, and SHALL apply their effects only to the Stage content, never to the app's own controls, text or ghost markers.
3. WHILE at least one lens is on, THE System SHALL show a text summary (for example "Lenses on: Low vision, Color vision (deuteranopia)") and a "Reset lenses" button.
4. THE Lens state SHALL default to all lenses off, and "Reset lenses" SHALL restore exactly the default state.
5. THE lenses SHALL NOT modify the audited HTML, the ghost list, the Haunting Level or the Report. (Exception: phantom ghosts in Requirement 7, which are opt-in.)

### Requirement 2: Low vision lens [STRETCH]
**User Story:** As a developer, I want to blur and fade the page, so that I can see which content stops being readable.

#### Acceptance Criteria
1. WHEN the Low vision lens is on, THE System SHALL show two labelled range inputs: Blur (0 to 8 px, default 2) and Contrast (40 to 100 percent, default 70), each with a visible current value.
2. THE System SHALL apply `filter: blur(<n>px) contrast(<c>%)` to the audited iframe element only.
3. THE System SHALL clamp every blur and contrast value to its range, including values that arrive from code or from the URL.
4. THE System SHALL show the caption "Simulation for empathy, not a diagnosis".

### Requirement 3: Color vision lens [STRETCH]
**User Story:** As a developer, I want to see the page as someone with color-vision deficiency does, so that I can find information carried by color alone.

#### Acceptance Criteria
1. THE Color vision lens SHALL offer: None, Protanopia, Deuteranopia, Tritanopia and Achromatopsia.
2. THE System SHALL implement each simulation as an SVG `feColorMatrix` filter with `color-interpolation-filters="linearRGB"`, generated from the matrices in `src/lenses/cvd.ts` (never hand-copied into markup), and apply it to the audited iframe element with CSS `filter: url(#...)`.
3. THE matrices for protanopia, deuteranopia and tritanopia SHALL be the Machado, Oliveira and Fernandes (2009) severity 1.0 matrices; Achromatopsia SHALL map every channel to the Rec. 709 luminance `0.2126 R + 0.7152 G + 0.0722 B`.
4. EVERY matrix row SHALL sum to 1 within 0.001, so that neutral grays stay neutral.
5. THE System SHALL provide `simulateColor(rgb, type)` returning integer channels in 0 to 255 (applying the matrix in linear RGB and clamping), used wherever a swatch must be shown under the active simulation.
6. FOR every `color-contrast` ghost that carries contrast data, THE Ledger SHALL be able to show the foreground and background swatches, the normal contrast ratio, and the ratio under the active simulation (via `contrastUnderSimulation`).
7. THE System SHALL support the lenses in current Chrome, Edge and Firefox and SHALL treat Safari as best effort, and THE About section SHALL say so. THE e2e suite SHALL run the lens tests in Chromium and Firefox, and in both engines a pixel sampled from a solid color block under each color-vision filter SHALL match `simulateColor` within a per-channel tolerance recorded in the test (start at 3).

### Requirement 4: Flashlight lens [STRETCH]
**User Story:** As a developer, I want to look at the page through a small circle of light, so that I feel how a restricted field of view hides context.

#### Acceptance Criteria
1. WHEN the Flashlight is on, THE System SHALL darken the Stage except for a circular area that follows the pointer while it is over the Stage.
2. THE System SHALL provide two range inputs, "Flashlight horizontal position" and "Flashlight vertical position" (0 to 100 percent of the Stage, arrow keys move by 1), so that keyboard and touch users can move the light.
3. THE overlay SHALL NOT intercept pointer or keyboard events (`pointer-events: none`), and SHALL NOT trap focus.
4. THE light radius SHALL be adjustable from 80 to 400 px (default 180) and SHALL be clamped to that range.

### Requirement 5: Keyboard candles lens [STRETCH]
**User Story:** As a developer, I want to see the real tab order drawn on the page, so that I can find skipped, scrambled or trapped focus.

#### Acceptance Criteria
1. THE System SHALL compute the tab order with `orderTabbables`: elements with positive `tabindex` first in ascending order (ties in document order), then all other tabbables with `tabindex` absent or 0 in document order; elements with negative `tabindex`, disabled, hidden or non-rendered elements SHALL be excluded.
2. THE Runner SHALL collect the tabbable candidates (selector, tag, role, approximate accessible name, tabindex, document index and rectangle) and include them in its message; THE message schema SHALL treat the field as optional so spec 01 behavior is unchanged.
3. WHEN the Keyboard lens is on, THE System SHALL draw a numbered Candle at each tabbable and a Trail connecting them in tab order, on a layer above the iframe with `pointer-events: none`.
4. FOR every tabbable with a positive `tabindex`, THE System SHALL show exactly one note stating that the value changes the natural order (for example "Step 3: tabindex=5 jumps ahead of the natural order").
5. THE System SHALL provide an ordered list ("Keyboard order") with the same entries as the Candles (position, tag or role, name), so the information is available without seeing the drawing.
6. THE Candles and Trail SHALL be hidden from assistive technology and SHALL NOT be focusable; the ordered list is their accessible equivalent.
7. THE System SHALL state that the order is computed from the page's markup and the real browser's behavior is the final truth.

### Requirement 6: Focus visibility heuristic [STRETCH]
**User Story:** As a developer, I want to know which controls show no focus indicator, so that keyboard users are not lost.

#### Acceptance Criteria
1. THE System SHALL provide `focusIndicatorVisible(before, after)` that compares computed-style snapshots (outline style and width, outline color, box shadow, border color, background color, text decoration) and returns true when any visible difference exists, with outline width 0 or style `none` counting as no outline.
2. THE Runner SHALL focus each tabbable programmatically, snapshot its style before and after, and restore focus afterwards, without changing the page's markup.
3. THE System SHALL label results as a heuristic and SHALL explain the limits (programmatic focus may not trigger `:focus-visible`).

### Requirement 7: Phantom ghosts [STRETCH]
**User Story:** As a developer, I want missing focus indicators to appear as ghosts, so that they are tracked and fixed like everything else.

#### Acceptance Criteria
1. WHEN the user turns on "Detect missing focus indicators", THE System SHALL add one Ghost with rule id `x-focus-not-visible`, impact `serious`, species Poltergeist and WCAG 2.4.7 for every tabbable for which `focusIndicatorVisible` is false.
2. THE System SHALL mark phantom ghosts as "heuristic" in the Ledger and in the Report.
3. Phantom ghosts SHALL take part in the Haunting Level, the Report and the Ghost diff exactly like axe ghosts.

### Requirement 8: Shareable lens link [STRETCH]
**User Story:** As a developer, I want to share a link that opens with my lenses set, so that a teammate sees what I see.

#### Acceptance Criteria
1. THE System SHALL serialize the Lens state to the URL hash and parse it back, with `parse(serialize(s))` equal to `s`.
2. THE parser SHALL ignore unknown or malformed parts, clamp numeric values, and fall back to defaults for anything missing.
3. WHEN the page loads with a lens hash, THE System SHALL apply it to the Lens state.

### Requirement 9: Color utilities [MVP]
**User Story:** As a developer of this tool, I want one trustworthy color library, so that the lenses and the Exorcism agree on every number.

#### Acceptance Criteria
1. THE System SHALL parse `#rgb`, `#rrggbb` and `rgb(r, g, b)` (integers 0 to 255, optional spaces) to RGB, and format RGB to lowercase `#rrggbb`, so that formatting then parsing returns the original RGB.
2. THE System SHALL compute WCAG relative luminance and contrast ratio `(L1 + 0.05) / (L2 + 0.05)` with L1 the lighter; the ratio SHALL be symmetric, between 1 and 21, equal to 1 for identical colors and 21 for black on white.
3. WHEN a color string cannot be parsed, THE System SHALL return an error value and SHALL NOT throw.
