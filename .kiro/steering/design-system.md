---
inclusion: fileMatch
fileMatchPattern: ["src/ui/**", "src/landing/**", "**/*.css"]
---
# Design system: "Midnight Crypt"

Dark, high-contrast, quiet by default. The page stays readable; the haunting lives in the Stage and in small, meaningful accents.
Editorial edition: serif display type, a quiet sans for the interface, monospace for evidence, hairline frames instead of shadows, color reserved for meaning. The app (spec 04) and the landing page (spec 06) share every token, font and glyph.

## Tokens (put these in `src/ui/styles/tokens.css` first, then build on them)
```css
:root {
  --bg-0: #0B0A12;  /* page */
  --bg-1: #14121F;  /* panels */
  --bg-2: #1E1B2E;  /* raised surfaces, inputs */
  --fg-0: #EDE9F7;  /* body text */
  --fg-1: #B9B3CF;  /* secondary text */
  --accent: #7CFFB2;    /* ectoplasm green: links, primary buttons (dark text on it) */
  --accent-2: #B79CFF;  /* violet: secondary highlights */
  --impact-critical: #FF6B81;
  --impact-serious: #FFA24D;
  --impact-moderate: #F4D35E;
  --impact-minor: #8FD3FF;
  --focus: #FFFFFF;
  --radius: 12px;
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-6: 24px; --space-8: 32px;
  --dur-fog: 40s; --dur-bob: 6s; --dur-meter: 600ms;
}
```

### Added primitives (same file, after the block above; nothing above changes)
```css
:root {
  --fg-2: #8F89A8;            /* muted text: captions, placeholders, helper text */
  --line: #2E2A44;            /* decorative hairline only, never the only boundary of a control */
  --line-strong: #6B6590;     /* control borders, marker outlines, unselected radios */
  --accent-hover: #A5FFCB;    /* hover fill for accent controls (dark text on it) */
  --radius-sm: 6px;           /* buttons, inputs, chips; --radius (12px) stays for panels */
  --space-12: 48px; --space-16: 64px; --space-24: 96px;
  --dur-fast: 120ms; --dur-base: 200ms; --dur-reveal: 500ms;
  --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
  --shadow-pop: 0 8px 24px rgb(0 0 0 / 0.45);   /* popovers and marker labels only */
  --font-display: "Newsreader Variable", ui-serif, Georgia, "Times New Roman", serif;
  --font-ui: "Geist Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-mono: "Geist Mono Variable", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
```

### Semantic roles (components use only these and `--impact-*`)
```css
:root {
  --surface-page: var(--bg-0);  --surface-panel: var(--bg-1);  --surface-raised: var(--bg-2);
  --text-primary: var(--fg-0);  --text-secondary: var(--fg-1); --text-muted: var(--fg-2);
  --border-decor: var(--line);  --border-control: var(--line-strong);
  --action-bg: var(--accent);   --action-bg-hover: var(--accent-hover); --action-fg: var(--bg-0);
  --link: var(--accent);        --highlight: var(--accent-2);  --focus-ring: var(--focus);
}
```
Components never use raw hex values or primitive names (`--bg-*`, `--fg-*`, `--accent*`, `--line*`, `--focus`). A re-skin edits the primitives only.

## Verified contrast (computed 2026-11-26 with the WCAG formula; rows marked * added 2026-11-29; re-verified by test)
| Token | on bg-0 | on bg-1 | on bg-2 |
|---|---|---|---|
| fg-0 | 16.50 | 15.49 | 14.06 |
| fg-1 | 9.76 | 9.16 | 8.32 |
| fg-2 * | 5.92 | 5.56 | 5.04 |
| accent | 15.76 | 14.79 | 13.43 |
| accent-hover * | 16.66 | 15.64 | 14.20 |
| accent-2 | 8.64 | 8.11 | 7.36 |
| impact-critical | 7.19 | 6.75 | 6.13 |
| impact-serious | 9.87 | 9.27 | 8.41 |
| impact-moderate | 13.43 | 12.61 | 11.45 |
| impact-minor | 12.12 | 11.38 | 10.33 |
| focus | 19.69 | 18.49 | 16.78 |
| line-strong * (UI boundary) | 3.65 | 3.42 | 3.11 |
| line * (decorative, exempt) | 1.44 | 1.35 | 1.22 |

Dark text (`--bg-0`) on a filled accent or impact color: accent 15.76, accent-hover 16.66, accent-2 8.64, critical 7.19, serious 9.87, moderate 13.43, minor 12.12.
Rules: body text uses `--text-primary` (AAA). All text >= 4.5:1. Non-text UI and focus indicators >= 3:1. Impact color is never the only signal. `--border-decor` is never the only edge of a control.

### Contrast pairs (the list for spec 04 Property 10, written against semantic names)
- Text, >= 4.5: `--text-primary`, `--text-secondary`, `--text-muted`, `--link`, `--highlight` and each `--impact-*` on `--surface-page`, `--surface-panel` and `--surface-raised`; `--action-fg` on `--action-bg` and on `--action-bg-hover`; `--action-fg` on each filled `--impact-*`.
- UI, >= 3: `--border-control`, `--focus-ring` and each `--impact-*` (marker outlines) on `--surface-page`, `--surface-panel` and `--surface-raised`.
- Exempt, listed so the test knows it was considered: `--border-decor`.
Adding a color token without adding its pairs here fails review.

## Typography
Three self-hosted variable fonts, Latin subset only, all under the SIL Open Font License 1.1 (checked in the npm metadata of version 5.3.0; keep the license notices with the credits):

| Role | Family (token) | Package | Use |
|---|---|---|---|
| Display | Newsreader (`--font-display`) | `@fontsource-variable/newsreader` | Landing headline, app page title, section headings |
| Interface | Geist (`--font-ui`) | `@fontsource-variable/geist` | Body, controls, Ledger, captions |
| Evidence | Geist Mono (`--font-mono`) | `@fontsource-variable/geist-mono` | Selectors, rule ids, HTML snippets, diffs, the Haunting Level number |

Loading rules:
- Self-hosted, same origin, bundled by Vite. No font CDN and no third-party origin (spec 04 R5.5, R10.1).
- `src/ui/styles/fonts.css` declares one `@font-face` per family pointing at the package's Latin `wght` file (`files/newsreader-latin-wght-normal.woff2`, `files/geist-latin-wght-normal.woff2`, `files/geist-mono-latin-wght-normal.woff2`) with the Latin `unicode-range` and `font-display: swap`. Do not import the packages' `index.css`, which also declares latin-ext, Vietnamese and Cyrillic faces. If Vite does not resolve the package path inside CSS `url()`, copy the three files into `src/ui/fonts/` with their license notices.
- No italics. Use the `wght` axis files, not the larger `opsz` files.
- The system stacks inside `--font-*` are the fallbacks, so a failed font load looks like the old system-font design.
- Preload only the display font on the landing page, where it is above the fold.
- Budget, a target to measure: about 150 KB of font files in total. The three Latin files are about 110 KB according to the package listing; measure the built output.

| Role | Size and weight | Notes |
|---|---|---|
| Landing display | `clamp(2.5rem, 7vw, 5.5rem)`, 400, line-height 1.02, letter-spacing -0.02em | No text glow |
| App page title | 2rem, 500 | Text glow allowed here only, blur <= 8px |
| Section heading | 1.5rem, 500, display | |
| Subheading, ghost title | 1.125rem, 600, interface | |
| Body | 1rem (16px), 400, line-height 1.6, interface | |
| Small, captions | 0.875rem, 400, `--text-muted` | 14px is the floor; nothing smaller |
| Evidence | 0.875rem, mono | Digits in the meter do not jump |

## Spacing, radius, elevation
- Spacing: the 4px scale above. App panels use 16 to 24px; landing sections use 96px vertically on desktop and 64px on mobile.
- Radius: `--radius-sm` on buttons, inputs and chips; `--radius` on panels and the landing preview frame; 0 on framed grid cells. The meter track is the only pill.
- Elevation: three levels (page, panel, raised), separated by the surface step and a 1px `--border-decor`. `--shadow-pop` only on popovers and marker labels.

## Focus, targets, layout
- `:focus-visible { outline: 3px solid var(--focus-ring); outline-offset: 3px; }` on every interactive element. Never `outline: none` without a replacement. No `overflow: hidden` on an ancestor that would clip the ring.
- Primary controls >= 44x44 CSS px. Nothing interactive below 24x24.
- Three regions: Séance Table (input + lenses), Haunted Page (stage), Ledger. Side by side at >= 1024px, stacked below.
- Media queries use literal values (custom properties do not work in them): 480, 768, 1024, 1280px.

## Impact encoding on ghost markers (never color alone)
critical: 40px, 3px solid outline · serious: 36px, 2px solid · moderate: 32px, 2px dashed · minor: 28px, 1px dotted. Each marker also carries the text label (e.g. "Critical").

## Species glyphs (inline SVG sprite, 32x32 viewBox, one `<symbol>` each, shared ghost silhouette plus one cue)
Faded: dotted dissolving hem · Nameless: blank name tag · Lost: compass needle · Poltergeist: scattered sparks · Imp: small horned silhouette · Hex: hexagon outline · Babel: speech bubble with "?" · Doppelganger: two overlapped ghosts · Shackle: chain link · Wisp: plain flame-like wisp.
The sprite is custom and lives in `src/ui/glyphs/`. It is not part of the icon family below.

## Icons
- Lucide via `lucide-react` (ISC license, checked in the npm metadata; keep the notice with the credits). Import each icon by name (`import { Undo2 } from 'lucide-react'`); never `import *`, never look icons up by string name, so unused icons are tree-shaken.
- Stroke 1.5, 20px, `currentColor`. An icon next to a text label is `aria-hidden="true"`. An icon-only button has an accessible name and a 44px target.
- Species glyphs and Lucide icons never appear mixed in one row.

## Motion
Animate only `transform` and `opacity`. At most 3 animated layers at once (fog drift, ghost bob, meter fill). Nothing flashes more than 3 times per second. Everything non-essential stops under `prefers-reduced-motion: reduce` and under `html[data-motion="reduced"]` (in-app toggle).
UI transitions use `--dur-fast` or `--dur-base` with `--ease-out`. The meter keeps `--dur-meter`. The landing page has one in-view reveal: 8px rise and fade over `--dur-reveal`, once, never repeated; under reduced motion it shows the final state at once. No parallax, scroll-jacking or cursor-following effects, with one exception: the landing page's opt-in Effects (spec 06 Requirement 12). They are off until the visitor turns them on and never run under reduced motion. Each is small: a few painting layers shift by at most 32 px, the 3D view leans by at most 3 degrees, a lantern light inside the paintings and three small spirits follow a mouse, and section links use the browser's own smooth scrolling. Nothing scroll-jacks and nothing moves on its own. While they run they are layers beyond the three above.

## Forced colors [STRETCH, spec 04 R11 and spec 06 R10]
Support `@media (forced-colors: active)`: use system colors (`CanvasText`, `Canvas`, `Highlight`), borders instead of shadows, keep glyph outlines visible.

## Landing (spec 06)
- Files: `src/landing/landing.css` adds the editorial layer on top of the shared `tokens.css` and `fonts.css`. The app never loads `landing.css`.
- Mobile first, one column; content capped at 1200px (the app is fluid up to 1600px). No horizontal scroll at 320 CSS px. Text readable at 200% zoom.
- Framed grid: cells with radius 0 separated by 1px `--border-decor` hairlines; the hairlines stay when the grid collapses to one column. Controls inside cells still use `--border-control`.
- Display headline in `--font-display` at the landing display size; support text in `--font-ui`; facts and numbers from the snapshot in `--font-mono`.
- Logo: one ghost silhouette whose hem is a dashed outline, a single path in one color (`currentColor`), legible at 16px (favicon) and 200px (hero). Next to the wordmark it is `aria-hidden`; on its own it has an accessible name. The wordmark is set in `--font-display`.
- Labels "Recorded" use text plus the mono face, never color alone.
