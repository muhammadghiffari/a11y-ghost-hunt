# Design Document: Haunted UI

## Overview
The UI is a thin, well-styled layer over specs 01-03. All behavior worth testing lives in four small pure modules (`layoutMarkers`, `applyFilters`, `announcementText`, `meterText`) plus a token contrast test; the React components only render what those return. Styling follows `.kiro/steering/design-system.md` (tokens first, then components).

Design intent: the page itself stays calm and readable; the haunting lives in the Stage (markers, flashlight, fog) and in small, meaningful accents (glyphs, meter). A judge should understand the product in the first 10 seconds with one click: "Haunt the Cursed Bakery".

```mermaid
flowchart TB
  App[App shell: skip link, header, nav, main, footer]
  App --> Seance[SeanceTable: DemoButtons, PasteBox, FileInput, WidthRadios, HauntButton, LensBar, Notices]
  App --> Stage[Stage: scroll region]
  Stage --> Frame[AuditFrame - spec 01]
  Stage --> Lenses[Lens layers - spec 02]
  Stage --> Overlay[GhostOverlay aria-hidden]
  Overlay --> Marker[GhostMarker button tabindex -1]
  App --> Side[Side column]
  Side --> Meter[HauntMeter role=meter]
  Side --> Ledger[Ledger: Filters, GhostRow list, ShadowList]
  Side --> Exo[ExorcismPanel - spec 03]
  App --> Status[StatusRegion: role=status, visually hidden]
  Ledger -- select ghost --> Sel[(selectedGhostId)]
  Marker -- select ghost --> Sel
  Sel --> Ledger
  Sel --> Overlay
```

## Components and Interfaces

### Pure modules (`src/ui/state`)
```ts
// markers.ts
export interface Marker {
  ghostId: string; x: number; y: number;         // center, whole px, inside the stage
  size: number; borderPx: number; borderStyle: 'solid' | 'dashed' | 'dotted';
  impact: Impact; species: Species; label: string; // "Faded: color-contrast (Serious)"
}
export interface MarkerLayout { markers: Marker[]; hiddenByCap: number; unpositioned: number }
export function layoutMarkers(
  ghosts: Ghost[],
  opts: { scale: number; stageWidth: number; stageHeight: number; max?: number } // max defaults to MAX_MARKERS
): MarkerLayout;
export const MARKER_STYLE: Record<Impact, { size: number; borderPx: number; borderStyle: 'solid' | 'dashed' | 'dotted' }>;
//   critical 40/3/solid, serious 36/2/solid, moderate 32/2/dashed, minor 28/1/dotted

// filters.ts
export interface Filters { impact: Impact | 'all'; species: Species | 'all' }
export function applyFilters(ghosts: Ghost[], f: Filters): Ghost[];   // keeps order, never mutates
export function announcementText(shown: number, total: number): string; // "Showing 3 of 9 ghosts"

// meterText.ts
export function meterText(level: number): { valueText: string; visible: string };
// valueText "62 out of 100, Haunted"; uses levelLabel from spec 01
export function levelChangeText(before: number, after: number): string; // "62 to 31", or "No change: 62"
```

### `layoutMarkers` algorithm
1. Take ghosts in order. Skip `rect === null` (count them in `unpositioned`).
2. Stop after `max` positioned markers (count the rest in `hiddenByCap`).
3. Center = `(rect.x + rect.width / 2, rect.y + rect.height / 2) * scale`, rounded, then clamped to `[size/2, stageWidth - size/2] x [size/2, stageHeight - size/2]`.
4. While the rounded, clamped center equals one already placed, move by golden-angle spiral step `k`: `(round(r_k * cos(k * 2.399963)), round(r_k * sin(k * 2.399963)))` with `r_k = (size / 2) * sqrt(k)`, then clamp again; give up after 500 steps (never reached for stages of at least 200 by 200 px and at most 60 markers). Stop condition guarantees distinct centers.
5. Output depends only on the inputs (no randomness, no clock), so layout is stable across renders.

### Components (`src/ui/components`, one per file)
- Shell: `App`, `SkipLink`, `SiteHeader` (with `MotionToggle`), `PageNav`, `SiteFooter` (privacy sentence, links to repo and docs).
- Séance Table: `SeanceTable`, `DemoButtons`, `PasteBox`, `FileInput`, `WidthRadios`, `HauntButton`, `Notices` (sanitizer and external-resources notices from spec 01), `FirstRun` (two sentences and the primary demo button).
- Stage: `Stage` (the scroll region; wraps `AuditFrame`, lens layers from spec 02 and `GhostOverlay`), `GhostOverlay` (`aria-hidden`, absolutely positioned), `GhostMarker` (`<button tabindex={-1}>`, glyph, label on hover/selection, Escape dismisses), `MarkerNotice` (the "Showing 60 of N" text).
- Side: `HauntMeter` (`role="meter"`), `Ledger`, `LedgerFilters`, `GhostRow` (`<li>`, `<h3>`, `aria-current`), `ShadowList` (`<details>`), plus spec 03's `ExorcismPanel`.
- Cross-cutting: `StatusRegion` (`role="status"`, visually hidden but not `display: none`), `Glyph` (SVG sprite `<use>`), `ErrorMessage`, `About` (what automated testing can and can't do).

### State (`src/ui/state`)
`useAppState` holds `source`, `width`, `selectedGhostId`, `filters`, `motionReduced`. Audit state comes from `useAudit` (spec 01), lens state from spec 02, exorcism state from `useExorcism` (spec 03). `announce(text)` writes to the status region by clearing it, then setting the text in a microtask-later update, so identical consecutive messages are still announced.

### Styles (`src/ui/styles`)
`tokens.css` (first, as in design-system.md) -> `fonts.css` (self-hosted Latin `@font-face` rules, shared with the landing page, spec 06) -> `base.css` (reset, typography, focus ring, targets) -> `layout.css` (grid at >= 1024 px, stacked below) -> `components.css` -> `motion.css` (ambient animation, keyed on `prefers-reduced-motion` and `html[data-motion="reduced"]`) -> `forced-colors.css` [STRETCH]. No inline styles except the computed marker positions, and no `!important`.

### Accessibility details that are easy to get wrong
- The Stage scroll region is focusable (`tabindex="0"`) and named, so keyboard users can scroll the Haunted Page.
- Markers are inside an `aria-hidden` layer and are `tabindex="-1"`, so axe's `aria-hidden-focus` stays green and tab order is not flooded by up to 60 stops. The Ledger is the keyboard path, and "Show on page" connects the two.
- Moving focus on marker click goes to the row heading (`<h3 tabindex="-1">`), then the status region announces the selection.
- Filter buttons use `aria-pressed`, never color alone; the pressed state also changes the border and shows a check glyph.
- The meter's visible text and `aria-valuetext` come from the same function, so they cannot disagree.
- Skip link, `:focus-visible` ring and 44 px targets are in `base.css`, and the token contrast test guards the palette.

## Data Models
`Marker`, `MarkerLayout`, `Filters` above. `Budgets` (`tests/e2e/budgets.json`), recorded from the first real run:
```json
{
  "cursed-bakery": { "before": { "critical": [0, 0], "serious": [0, 0], "moderate": [0, 0], "minor": [0, 0] },
                     "afterAutoFixesMaxTotal": 0 }
}
```
(All zeros are placeholders. Replace with the measured ranges; a task below does this.)

## Correctness Properties

Generators: `ghostList` (0-120 ghosts with random impact, species, rects that may be `null`, zero-size, negative or very large), `stageSize` (width and height from 200 to 2000), `scale` (0.25 to 2).

### Property 1: Markers stay inside the Stage
*For any* ghost list, stage size and scale, every marker's whole marker box (center +- size/2) lies inside `[0, stageWidth] x [0, stageHeight]`, and coordinates are integers.
**Validates: Requirements 2.1, 2.6**

### Property 2: Layout is deterministic
*For any* inputs, calling `layoutMarkers` twice returns deeply equal results, and reordering unrelated, non-listed fields of the ghosts (for example `help` text) does not change positions.
**Validates: Requirements 2.6**

### Property 3: No two markers share a position
*For any* ghost list (including many ghosts with the same rect), the marker centers are pairwise distinct.
**Validates: Requirements 2.6**

### Property 4: The cap is honest
*For any* ghost list, `markers.length <= MAX_MARKERS`, and `markers.length + hiddenByCap + unpositioned` equals the number of ghosts; markers appear in the same relative order as the ghosts.
**Validates: Requirements 2.4, 2.7**

### Property 5: Filtering returns an ordered sub-list
*For any* ghosts and filters, `applyFilters` returns a subsequence of the input (same order, no new items), and every returned ghost matches both the impact and the species filter.
**Validates: Requirements 3.2**

### Property 6: Filters combine as AND, are idempotent and commute
*For any* ghosts and filters, applying the impact filter then the species filter equals applying them in the other order, equals applying the combined filter, and applying the combined filter twice equals applying it once.
**Validates: Requirements 3.2**

### Property 7: "All" is the identity
*For any* ghosts, `applyFilters(ghosts, { impact: 'all', species: 'all' })` returns an array equal to `ghosts`.
**Validates: Requirements 3.2**

### Property 8: The announcement matches the counts
*For any* `shown <= total`, `announcementText(shown, total)` contains the decimal strings of `shown` and `total` exactly once each and uses the singular "ghost" only when `total` is 1.
**Validates: Requirements 3.3**

### Property 9: Meter text is consistent
*For any* integer level in 0-100, `valueText` starts with the level, contains `levelLabel(level)`, and the visible text uses the same number and label; `levelChangeText(a, b)` contains both numbers when they differ.
**Validates: Requirements 4.1, 4.2, 4.3**

### Property 10: The palette meets contrast
For every foreground and background token pair declared in `tokens.css` for use together (the "Contrast pairs" list in `design-system.md`, written against the semantic role names and resolved to hex by the test), the WCAG contrast ratio is at least 4.5 for text pairs and at least 3 for UI pairs. (Example-based over a finite list, but written as a property over the list so adding a token without a pair fails review.)
**Validates: Requirements 5.1**

### Property 11: Deep links round-trip
[STRETCH property.] *For any* state with a known demo, a width in `WIDTHS` and an optional ghost id (any string without control characters), `parseHash(formatHash(state))` equals the state, and `parseHash` of arbitrary garbage returns a valid default state without throwing.
**Validates: Requirements 12.1**

## Error Handling
- Validation errors appear beside the control with `aria-describedby`, and the control is `aria-invalid`. The error text names the reason and the next step.
- Timeout and runner errors replace the Stage content with a message and a Retry button that has focus.
- If `localStorage` throws, the app uses in-memory defaults without any visible error.
- If a ghost's rect is outside the page (for example hidden content), the marker is clamped; the Ledger row remains the source of truth.

## Testing Strategy
- Property tests for Properties 1-9 (and 11 if built); Property 10 as a unit test over the token list.
- Component tests (Vitest + Testing Library) for: `GhostRow` content, `LedgerFilters` `aria-pressed`, `HauntMeter` attributes, `FirstRun`, error states.
- E2E (Playwright): demo flow with budgets; keyboard-only flow; privacy (every request same-origin); self-audit in three states (`npm run audit:self`); screenshots to `docs/media/` for README and video.
- Manual: screen reader pass per `docs/MANUAL_A11Y_CHECK.md` (NVDA with Firefox or Chrome on Windows, or VoiceOver with Safari on macOS); record tool and date.
