# Design Document: Lenses

## Overview
All lens effects are **visual layers on the Stage**: CSS/SVG filters on the iframe element, plus two overlay layers (flashlight, candles) above it. Nothing is injected into the audited document, so ghosts and selectors stay untouched. The tab order is the exception: the runner (spec 01) additionally reports tabbable candidates, and a pure function turns them into an ordered list.

```mermaid
flowchart TD
  LS[LensState] --> LB[LensBar]
  LS --> F[iframe filter: blur, contrast, url#cvd]
  LS --> FL[Flashlight overlay]
  LS --> CL[CandleLayer + Trail]
  R[Runner payload.tabbables] --> OT[orderTabbables]
  OT --> CL
  OT --> KL[KeyboardList: accessible equivalent]
  OT --> KN[keyboardNotes]
  CVD[cvd.ts matrices] --> SVG[LensFilters: feColorMatrix defs]
  CVD --> SC[simulateColor / contrastUnderSimulation]
  SC --> LED[Ledger swatches]
  COL[core/color.ts] --> SC
```

Layering inside the Stage (bottom to top): iframe (filtered) -> flashlight overlay -> candle layer -> ghost markers (spec 04). Only the iframe is filtered, so markers and controls stay readable.

## Components and Interfaces

### `src/core/color.ts`
```ts
export interface Rgb { r: number; g: number; b: number }                 // integers 0..255
export function parseColor(s: string): Result<Rgb, 'UNPARSEABLE'>;       // #rgb, #rrggbb, rgb(r, g, b)
export function toHex(c: Rgb): string;                                   // '#rrggbb' lowercase
export function relativeLuminance(c: Rgb): number;                       // WCAG: 0.2126 R + 0.7152 G + 0.0722 B on linearized channels
export function contrastRatio(a: Rgb, b: Rgb): number;                   // (Lmax + 0.05) / (Lmin + 0.05)
```
Linearization: `c/255 <= 0.04045 ? c/255/12.92 : ((c/255 + 0.055)/1.055) ** 2.4`. (Spec 03 adds its own helpers for HSL on top of this.)

### `src/lenses/cvd.ts`
```ts
export type CvdType = 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';
export type Matrix3 = readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
export const MATRICES: Record<Exclude<CvdType, 'none'>, Matrix3> = {
  protanopia:    [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia:  [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritanopia:    [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
  achromatopsia: [[0.2126, 0.7152, 0.0722], [0.2126, 0.7152, 0.0722], [0.2126, 0.7152, 0.0722]],
};
export function simulateColor(c: Rgb, type: CvdType): Rgb;               // linearize, multiply, clamp 0..1, delinearize, round
export function matrixToSvgValues(m: Matrix3): string;                   // 20 numbers: 4x5 feColorMatrix with alpha row '0 0 0 1 0'
export function contrastUnderSimulation(fg: Rgb, bg: Rgb, type: CvdType): { normal: number; simulated: number };
```
The three dichromacy matrices are the severity 1.0 matrices from Machado, Oliveira and Fernandes, "A Physiologically-based Model for Simulation of Color Vision Deficiency", IEEE TVCG 2009. They are meant to be applied to **linear** RGB, which is what `color-interpolation-filters="linearRGB"` does in the SVG filter. Achromatopsia (full color blindness) is modelled as Rec. 709 luminance (a simplification; real achromatopsia also affects brightness perception, which the Low vision lens can approximate).

### `src/lenses/svgFilters.tsx`
`LensFilters` renders once, near the root: `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">` containing one `<filter id="ghost-cvd-<type>" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix" values="..."/></filter>` per type. Do **not** use `display: none` on the svg (some browsers then ignore the filter).

### `src/lenses/lensState.ts`
```ts
export interface LensState {
  lowVision: { on: boolean; blurPx: number; contrastPct: number };
  flashlight: { on: boolean; radiusPx: number; xPct: number; yPct: number };
  cvd: { on: boolean; type: CvdType };
  keyboard: { on: boolean; detectFocus: boolean };           // detectFocus: stretch (R7)
}
export const DEFAULT_LENS_STATE: LensState;                  // all off; blur 2, contrast 70, radius 180, x/y 50
export const LENS_LIMITS = { blurPx: [0, 8], contrastPct: [40, 100], radiusPx: [80, 400], posPct: [0, 100] } as const;
export function clamp(n: number, [lo, hi]: readonly [number, number]): number;   // NaN -> lo
export function normalizeLensState(s: LensState): LensState;                      // clamps everything
export function describeLenses(s: LensState): string;                             // 'Lenses on: ...' or ''
```
Add the limits to `src/core/constants.ts` when implementing (single source of truth).

### `src/core/tabOrder.ts`
```ts
export interface TabbableCandidate {
  selector: string; tag: string; role: string | null; name: string;
  tabindex: number | null; docIndex: number; rect: Rect | null;
}
export interface OrderedTabbable extends TabbableCandidate { order: number }    // 1-based
export interface KeyboardNote { kind: 'positive-tabindex'; order: number; selector: string; tabindex: number; text: string }
export function orderTabbables(c: TabbableCandidate[]): OrderedTabbable[];
export function keyboardNotes(o: OrderedTabbable[]): KeyboardNote[];
```
`orderTabbables`: drop candidates with `tabindex < 0`; group A = `tabindex > 0` sorted by (tabindex, docIndex); group B = the rest sorted by docIndex; concatenate, number from 1. Depends only on `tabindex` and `docIndex`, never on input order or `rect`.

### Runner extension (`src/runner/runner.js`)
Adds `tabbables` to the payload: query `a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, audio[controls], video[controls], [tabindex], [contenteditable]:not([contenteditable="false"])`, then drop `disabled`, `inert`, elements with no client rects, `visibility: hidden` and anything inside `[inert]` or `[hidden]`. For each: a `nth-of-type` selector path, tag, `role` attribute, approximate name (`aria-label`, then `alt`, `title`, `value`, then trimmed text up to 40 chars), `tabindex` as an integer or `null`, the index in the candidate list, and a page-relative rect. This approximates the browser; Requirement 5.7 says so in the UI.

The zod schema adds `tabbables: z.array(...).optional()`.

### `src/lenses/focusVisibility.ts` [STRETCH]
```ts
export interface FocusSnapshot {
  outlineStyle: string; outlineWidth: string; outlineColor: string; boxShadow: string;
  borderColor: string; backgroundColor: string; textDecoration: string;
}
export function focusIndicatorVisible(before: FocusSnapshot, after: FocusSnapshot): boolean;
```
Visible when `after` has `outlineStyle !== 'none'` and `parseFloat(outlineWidth) > 0` while `before` did not, or when any of the other fields differs. The runner takes the snapshots with `getComputedStyle` before and after `el.focus({ preventScroll: true })`, then restores focus to `document.body`.

### `src/lenses/lensHash.ts` [STRETCH]
`serializeLens(s): string` -> `#lens=low:2:70,flash:180:50:50,cvd:deuteranopia,kbd` (only lenses that are on); `parseLens(hash: string): LensState` ignoring junk and clamping.

### UI components (`src/ui/components`)
`LensBar` (toggle buttons with `aria-pressed`, summary, reset), `LowVisionControls`, `CvdSelect` (radio group), `Flashlight` (overlay plus the X/Y/radius inputs), `CandleLayer` (SVG trail and numbered circles, `aria-hidden="true"`), `KeyboardList` (`<ol>`). Class names and tokens from `.kiro/steering/design-system.md`.

Flashlight overlay: a div with `inset: 0; pointer-events: none; background: radial-gradient(circle var(--fr) at var(--fx) var(--fy), transparent 0, transparent 70%, rgba(0,0,0,0.92) 100%)`. Pointer tracking is attached to the Stage wrapper with `pointermove` and updates the same state as the X/Y range inputs. Tracking is direct (no easing), so nothing animates.

## Data Models
`LensState`, `TabbableCandidate`, `OrderedTabbable`, `KeyboardNote`, `FocusSnapshot` above. Phantom ghost (stretch): a normal `Ghost` with `ruleId: 'x-focus-not-visible'`, `impact: 'serious'`, `species: 'Poltergeist'`, `wcag: ['2.4.7']`, `heuristic: true` (add the optional boolean to `Ghost` and `ReportGhost` when implementing).

## Correctness Properties

### Property 1: Clamping keeps every lens value in range
[STRETCH property, lens state.] *For any* number (including NaN and infinities) and any of the four limits, `clamp` returns a value inside the range; `normalizeLensState` of any state returns a state whose values are all in range, and normalizing twice equals normalizing once.
**Validates: Requirements 2.3, 4.4**

### Property 2: Matrix rows sum to one
[STRETCH property, color vision lens.] *For every* matrix in `MATRICES`, each row sums to 1 within 0.001.
**Validates: Requirements 3.3, 3.4**

### Property 3: Neutral grays stay neutral
[STRETCH property, color vision lens.] *For any* gray `(g, g, g)` and any `CvdType`, `simulateColor` returns a color whose channels differ from `g` by at most 1.
**Validates: Requirements 3.4, 3.5**

### Property 4: Simulated colors are valid
[STRETCH property, color vision lens.] *For any* RGB and any `CvdType`, every output channel is an integer in 0..255, and `simulateColor(c, 'none')` equals `c`.
**Validates: Requirements 3.5**

### Property 5: Achromatopsia is gray
[STRETCH property, color vision lens.] *For any* RGB, the three output channels of `simulateColor(c, 'achromatopsia')` are within 1 of each other.
**Validates: Requirements 3.3**

### Property 6: The SVG filter is generated from the matrices
[STRETCH property, color vision lens.] *For any* matrix in `MATRICES`, parsing the 20 numbers of `matrixToSvgValues` gives back the 3x3 matrix in positions 0-2, 5-7, 10-12, zeros elsewhere in the first three rows, and the alpha row `0 0 0 1 0`.
**Validates: Requirements 3.2**

### Property 7: Contrast ratio laws
*For any* two colors, `contrastRatio(a, b)` equals `contrastRatio(b, a)` and lies in [1, 21]; `contrastRatio(a, a)` is 1; `contrastRatio(black, white)` is 21 (within 1e-9).
**Validates: Requirements 9.2**

### Property 8: Luminance bounds and monotonicity
*For any* RGB, relative luminance is in [0, 1]; black is 0 and white is 1; raising any channel never lowers the luminance.
**Validates: Requirements 9.2**

### Property 9: Color formatting round trip
*For any* RGB, `parseColor(toHex(c))` returns `c`, and `parseColor` of the same color written as `rgb(r, g, b)` (with random spaces) returns `c`; unparseable strings return an error and never throw.
**Validates: Requirements 9.1, 9.3**

### Property 10: Tab order shape
[STRETCH property, keyboard candles lens.] *For any* candidates, the ordered list contains exactly those with `tabindex` null or >= 0, numbered 1..n; every positive-tabindex element comes before every other element, in ascending (tabindex, docIndex) order; the rest are in ascending `docIndex` order.
**Validates: Requirements 5.1**

### Property 11: Tab order ignores input order and is stable
[STRETCH property, keyboard candles lens.] *For any* candidates with distinct `docIndex`, shuffling the input never changes the output, and `orderTabbables` applied to its own output (stripped of `order`) gives the same output.
**Validates: Requirements 5.1**

### Property 12: One note per positive tabindex
[STRETCH property, keyboard candles lens.] *For any* ordered list, `keyboardNotes` returns exactly one note for each element with a positive `tabindex`, none for the others, and each note mentions its tabindex value and order.
**Validates: Requirements 5.4**

### Property 13: Contrast under simulation is well-formed
[STRETCH property, color vision lens.] *For any* two colors and any `CvdType`, `contrastUnderSimulation` returns ratios in [1, 21], `normal` equals `contrastRatio(fg, bg)`, and with type `none` the two ratios are equal.
**Validates: Requirements 3.6**

### Property 14: Focus indicator comparison
[STRETCH property.] *For any* snapshot, `focusIndicatorVisible(s, s)` is false; and if `after` equals `before` except for an outline that goes from `none`/0 to `solid`/positive width, it is true.
**Validates: Requirements 6.1**

### Property 15: Lens hash round trip
[STRETCH property.] *For any* normalized lens state, `parseLens(serializeLens(s))` equals `s` when restricted to the lenses that are on (off lenses come back as defaults); and `parseLens` of arbitrary text never throws and always returns a normalized state.
**Validates: Requirements 8.1, 8.2**

## Error Handling
| Situation | Behavior |
|---|---|
| Tabbables missing from payload | Keyboard lens shows "No keyboard data for this audit; run it again", no candles |
| More than 200 tabbables | Draw the first 200 candles, say "Showing 200 of N" in the list heading; list stays complete |
| Browser lacks SVG filter support or filter fails | Color vision lens shows a text notice and leaves the page unfiltered |
| Pointer leaves the Stage | Flashlight stays at the last position |
| Invalid lens hash | Ignored, defaults used (stretch) |
| Unparseable color string | `Result` error; the Ledger shows "color unavailable" instead of swatches |

## Testing Strategy
- **Property tests**: Properties 1-15 (10-12 belong to the stretch keyboard lens; 14 and 15 are stretch; since 2026-12-03 every lens property is stretch, and only 7, 8 and 9, the color utilities, are not). Generators: `rgb`, `tabbableList` (with duplicates in `tabindex`, negatives, nulls), `hexColor` with invalid strings mixed in.
- **Unit tests**: published reference values for each matrix (a pure red, green, blue and white through each type, with tolerance 1), `describeLenses` strings, `keyboardNotes` text.
- **E2E (Playwright)**: toggle each lens and assert `aria-pressed`; with deuteranopia on, assert the iframe's computed `filter` references `ghost-cvd-deuteranopia`; move the flashlight with the X range input and assert the CSS variable changes; on a fixture with N tabbables and one `tabindex="5"`, assert N candles, N list items and one note; assert the lens bar passes the self-audit (see spec 04). The lens tests run in a Chromium and a Firefox project (Requirement 3.7); every other e2e test stays Chromium-only. The pixel-sample test screenshots a solid color block under each filter and compares the center pixel with `simulateColor`.
