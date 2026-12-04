# Design Document: Landing Page

## Overview
A static, light page in front of the tool. It runs no audit: everything that would need axe-core comes from a committed snapshot of a real run, and everything that can honestly run in the visitor's browser (lens filters, selecting a ghost) is live.

Design choices that matter:
- **Two real pages instead of a router.** GitHub Pages serves files, so `/<repo>/app/` must be a real `app/index.html`. A client-side router would need a 404 fallback hack, and real page loads also reset focus and the title for screen readers.
- **Same components, recorded data.** The preview renders `GhostMarker`, `GhostRow` and `DiffView` from spec 04 and spec 03 with data from the snapshot. A change in the app changes the preview, and the data is from a real run.
- **A screenshot, not an iframe of the demo.** The demo page contains violations on purpose. Embedding it would put those violations into the landing page's own axe audit, and it would need a frame. The screenshot is a recorded image, labelled as such; lens filters apply to it exactly as they apply to the Stage iframe.
- **Freshness is tested.** The snapshot's ghost ids must equal the Cursed Bakery entry of `baseline/demos.json`, so a stale snapshot fails CI instead of drifting silently.
- **Extension first (2026-12-03, spec 07).** The hero puts the Extension action before the Primary CTA (Requirement 2.4). Section 03 opens with the extension (Requirement 11): what it does, the Load unpacked steps, and the privacy statement and limits imported from `src/extension/privacyText.ts` and `src/extension/limitsText.ts`, which are plain text modules, so no extension code reaches the landing bundle. A release link shows only when its constant holds a URL that a human set after publishing a release. The lens samples (`LensesSection`, stretch) follow once lenses are built.

```mermaid
flowchart LR
  subgraph build time
    D[src/demo/cursed-bakery.html] --> S[scripts/landing-snapshot.ts]
    S -->|CLI audit host, spec 05| R1[Report + rects]
    S -->|auto plan + applyPlan in the page| X[changes + diff]
    S -->|re-audit| R2[Report after]
    S --> J[(cursed-bakery.json)]
    S --> P[(cursed-bakery.jpg)]
  end
  subgraph landing page
    J --> M[toPreviewModel]
    M --> H[Hero: screenshot + markers]
    M --> PV[Preview: Ledger rows, diff, level change]
    P --> H
    LF[LensFilters, spec 02] --> PV
    LF --> LS[Lenses section]
  end
  H -->|Launch Ghost Hunt| APP[app/index.html: the Tool]
```

## Components and Interfaces

### Entry points and build (`vite.config.ts`)
```ts
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  build: {
    manifest: true,                                   // lets the bundle test list the landing page's chunks
    rollupOptions: { input: { landing: resolve(root, 'index.html'), app: resolve(root, 'app/index.html') } },
  },
});
```
- `index.html` loads `src/landing/main.tsx`; `app/index.html` loads `src/ui/main.tsx` (spec 04).
- The Primary CTA is `<a href={import.meta.env.BASE_URL + 'app/'}>Launch Ghost Hunt</a>`. If spec 04's deep links ship (stretch), it may become `app/#demo=cursed-bakery`.
- Both pages import `src/ui/styles/tokens.css` and `src/ui/styles/fonts.css`. Only the landing page imports `src/landing/landing.css`.
- The landing page must never import `AuditFrame`, `useAudit`, `axe-core` or `src/runner/runner.js`. The bundle test (task 11) enforces this.

### Snapshot (`src/landing/snapshot.ts`, `src/landing/snapshot/`)
```ts
export interface LandingSnapshot {
  schemaVersion: 1;
  recorded: { demo: 'cursed-bakery.html'; width: 1280; axeVersion: string; command: string };  // no timestamp
  before: Report;                                   // spec 01 Report (ghosts without rects)
  rects: Record<string, Rect>;                      // ghost id -> page-relative rect, for markers
  screenshot: { file: 'cursed-bakery.jpg'; width: number; height: number };
  exorcism: {
    changes: Change[];                              // spec 03
    diff: Array<DiffOp | { op: 'skip'; count: number }>;   // spec 03 collapseUnchanged output
    summary: { fixed: number; remaining: number; new: number };
  };
  after: Report;
}
export const LandingSnapshotSchema: z.ZodType<LandingSnapshot>;
export function parseSnapshot(json: unknown): Result<LandingSnapshot, string>;
```
The snapshot holds no timestamp, so re-running the script with the same axe version gives the same file (spec 01 Requirement 7.1).

### Snapshot script (`scripts/landing-snapshot.ts`, `npm run snapshot:landing`)
1. Audit `src/demo/cursed-bakery.html` at width 1280 with the CLI audit host (spec 05 `cli/audit.ts`), keeping the rects that the Report drops.
2. In the same Playwright page, with the esbuild bundle extended by `planExorcism`, `applyPlan`, `tokenizeForDiff`, `diffTokens` and `collapseUnchanged`, apply all auto fixes, then re-audit the result.
3. Take a full-page screenshot of the audited frame at 1280 px wide (JPEG, quality 80; Playwright writes PNG or JPEG only, so no image dependency is added).
4. Write `cursed-bakery.json` (stable key order, two-space indent, trailing newline) and `cursed-bakery.jpg` to `src/landing/snapshot/`.
Run it after the demos and `baseline/demos.json` are final, review the diff, commit both files.

### Preview model (`src/landing/previewModel.ts`, pure)
```ts
export interface PreviewGhost extends Omit<Ghost, 'rect'> { rect: Rect | null; recorded: true }
export interface PreviewModel {
  ghosts: PreviewGhost[];                      // before.ghosts in order, rect from snapshot.rects or null
  levelBefore: number; levelAfter: number; levelChange: string;   // levelChangeText from spec 04
  changes: Change[]; diff: PreviewDiff; summary: LandingSnapshot['exorcism']['summary'];
  recorded: true;
}
export function toPreviewModel(s: LandingSnapshot): PreviewModel;
export function heroAltText(s: LandingSnapshot): string;
// "Screenshot of the Cursed Bakery demo with 9 ghosts. Haunting level 62 of 100: Haunted. Recorded from a real audit."
```

### Components (`src/landing/components`, one per file)
`LandingApp`, `LandingHeader` (logo, wordmark, skip link), `Hero`, `PreviewSection` (steps 1-3, live lens toggles, polite live region), `RecordedLabel` (text "Recorded" in the mono face), a component for section 03's extension part (Requirement 11), `LensesSection` (stretch), `CheckedSection` (stack, sandbox diagram with a text equivalent, pipeline stages, links), `FinalCta`, `LandingFooter`. Shared from the tool: `GhostMarker`, `GhostRow`, `DiffView`, `Glyph`, `LensFilters`, `Logo` (new, in `src/ui/components`, used by both pages). Marker positions come from spec 04 `layoutMarkers` with the screenshot's scale.

The hero and preview show the screenshot inside a framed, focusable scroll region (`role="region"`, `tabindex="0"`, named), the same pattern as the Stage (spec 04 Requirement 1.4), so every marker sits at its real position at any width.

### Styles
`landing.css`: section rhythm (96 px desktop, 64 px mobile), framed grid with `--border-decor` hairlines and radius 0, the display headline size, the single in-view reveal (8 px rise and fade over `--dur-reveal`, once; final state at once under reduced motion). Everything else comes from `tokens.css`, `fonts.css` and `base.css`.

### Opt-in motion, effects and sound (Requirement 12)
Off by default, decoration only, and nothing on the page depends on it. No new dependency: GSAP was considered (the skills in `.kiro/skills` cover it) and not used, because the Effects need one eased follow and a few transforms, which fit in about 4 KB of plain code, and the `gsap` package is under Webflow's own "Standard No Charge" licence rather than an open-source one.
- **State** (`src/landing/state/useEffectsAndSound.ts`, pure parts in `src/landing/effects/preference.ts`): two stored answers, `ghost-hunt-effects` and `ghost-hunt-sound` (`'on' | 'off'`, read and written in try/catch). The Effects run when chosen and motion is not reduced (`useMotionPreference().reduced`); the hook writes `html[data-effects]`, which `landing.css` keys on next to `html[data-motion]`. The sound plays only after a press in this visit: the `AudioContext` is created in that click handler.
- **The question** (`EffectsPrompt.tsx`): an `aside` named "Effects and sound", between the header and `main`, absolutely positioned under the header at the column's right edge, so it overlays the painting, scrolls away and never shifts the layout. After an answer removes its row, focus goes on to the next row or to the header's Effects button; Escape anywhere closes it.
- **The header** (`LandingHeader.tsx`, `EffectsMenu.tsx`, `EffectsSwitch.tsx`): the Effects button (named "Effects and sound", label shown where the row has room) opens a panel with two `aria-pressed` switches, the same shape cue as Reduce motion, and their guide lines. From 1024 by 480 px the header is sticky glass (`--lp-header-glass`, 92% night, blur 16 px), with a solid fallback in `@supports not`. A `scroll-margin-top` on everything under it keeps focused controls and link targets clear of it.
- **The runtime** (`effects/runtime.ts`, lazy, with the arithmetic in `effects/follow.ts`): listens to pointer moves (mouse and pen only), scroll and resize, eases the lantern, the spirits and the `data-parallax` layers toward their places, and stops drawing once they arrive. It writes only `transform`, plus data attributes that CSS turns into opacity. The lantern (`.lp-lantern`) is rendered inside the hero's painting and the illustrated graveyard, after the image and before the scrim and the graves, so no text sits on it. The 3D view gets the pointer lean through `GraveyardHandle.setLean` (`graveyard/world.ts`, `layout.ts` `cameraPose(yaw, drift, lean)`).
- **The sound** (`effects/ambient.ts`, lazy): looped brown noise through a slowly drifting band-pass (the wind) and two low sine tones (55 Hz and its fifth), through one master gain of 0.06 that fades in over 2.5 s. It fades out and suspends the context while the tab is hidden, and closes it when turned off.

## Data Models
`LandingSnapshot`, `PreviewModel`, `PreviewGhost` above. Copy lives in the components. Proposed headline and support line, from the review (edit freely; Requirement 2.1 allows at most four short sentences and no superlatives):
- Headline: "Every accessibility bug is a ghost."
- Support: "Paste a page. Each violation haunts the element that causes it. Put on a lens to feel the problem, exorcise the safe fixes, and re-audit to prove it. Runs in your browser; your HTML never leaves it."

## Correctness Properties

Generators: `landingSnapshot` builds a valid snapshot from spec 01's `ghostList` (Report built with `buildReport`), random rects for a random subset of ids, and spec 03 change lists.

### Property 1: The preview model is faithful to the snapshot and fully recorded
*For any* valid snapshot, `toPreviewModel` returns ghosts with the same ids in the same order as `before.ghosts`, each with `rect` equal to `rects[id]` or `null` when absent, `levelBefore` and `levelAfter` equal to `before.level` and `after.level`, `changes` equal to the snapshot's changes, and `recorded: true` on the model and on every ghost.
**Validates: Requirements 3.2, 3.4, 8.3**

### Property 2: The hero text alternative states the snapshot's numbers
*For any* valid snapshot, `heroAltText` contains the decimal string of `before.counts.total` and of `before.level`, contains `levelLabel(before.level)`, contains the word "Recorded", and uses the singular "ghost" only when the total is 1.
**Validates: Requirements 2.3**

### Property 3: No layer travels more than 32 px, and a scaled layer never shows its edge
*For any* parallax kind, scroll pass, pointer position, depth factor and layer size, `parallaxOffset` returns an offset of at most 32 px on each axis, and for a kind drawn at a scale s above 1, at most (s - 1) / 2 of the layer's width and height.
**Validates: Requirements 12.4**

### Property 4: Click rings never exceed three in any second, however fast the clicks
*For any* sequence of press times, the presses that `ringAllowed` lets through are at least 340 ms apart, so no second holds more than three rings.
**Validates: Requirements 12.4, 12.7**

### Property 5: The pointer lean never brings the camera nearer and turns it at most 3 degrees
*For any* yaw, drift and lean, `cameraPose(yaw, drift, lean)` keeps the camera at the same distance from the ring's centre and the same target as `cameraPose(yaw, drift)`, turns it by at most `LEAN_YAW_DEG` and raises or lowers it by at most `LEAN_HEIGHT`.
**Validates: Requirements 12.4**

## Error Handling
| Situation | Behavior |
|---|---|
| Snapshot fails `parseSnapshot` at build time | The landing build fails with the zod message (the snapshot is a committed build input, so this is a developer error) |
| Snapshot ghost ids differ from `baseline/demos.json` | The freshness unit test fails with "Run npm run snapshot:landing and commit the result" |
| Screenshot fails to load in the browser | The frame shows its text alternative; markers are not drawn; the Ledger rows still render |
| A lens filter cannot apply | The same notice as the tool (spec 02 error table); the screenshot stays unfiltered |
| JavaScript disabled | Headline, support text, CTA links and footer are plain HTML in `index.html`, so the page still explains the product and links to the tool |
| `localStorage` refuses reads or writes | The answers apply for the visit; the question comes back on the next visit |
| The Effects runtime or the sound fails to load | Nothing moves (the Effects layer stays invisible); the Ambient sound switch turns itself back off |
| No Web Audio in the browser | The sound question and switch say so and offer nothing to turn on |
| No `backdrop-filter` | The sticky header is solid `--surface-page` |

## Testing Strategy
- **Property tests**: Properties 1-2 (fast-check, default `numRuns`).
- **Unit tests**: `parseSnapshot` rejects a snapshot with a missing field or a timestamp-like extra key; the committed snapshot parses; its ghost ids equal the Cursed Bakery entry of `baseline/demos.json`; the copy contains none of "is accessible", "complies", "passes WCAG", "trusted by" (simple string scan of the landing components).
- **E2E (Playwright, against `vite preview` with `VITE_BASE=/<repo>/`)**: `/<repo>/` and `/<repo>/app/` load directly and after reload; the Primary CTA opens the tool; keyboard-only walkthrough of every landing control; reduced motion shows the final state at once; no horizontal scroll at 320 px; every request is same-origin.
- **Opt-in Effects and sound (Requirement 12)**: Properties 3-5 and the contrast proofs of the glass header and the lantern's place (`tests/landing/effects.test.ts`, `tests/landing/effectsStyles.test.ts`); `tests/e2e/landing-effects.spec.ts` covers the question (no focus taken, no trap, Escape, focus after an answer, reduced motion), the panel, the follow and its lag, the parallax limits, the ring limit, the 3D lean, smooth scrolling with anchors and keys, the sound (no context before a press, the measured level, pause while hidden, stop), the sticky header (never over a focused control, the skip link above it) and axe and reflow with each control open. Every other landing e2e test starts with empty storage, so it runs with the question open.
- **Self-audit**: `npm run audit:self` adds the landing page at `/` (no exclusions needed, since there is no iframe).
- **Bundle check**: read `dist/.vite/manifest.json`, collect the landing entry's chunks, assert none contains axe-core or the runner, then print gzipped JavaScript and font sizes against the targets as warnings.
