---
inclusion: fileMatch
fileMatchPattern: ["src/ui/**", "**/*.css"]
---
# Design system: "Midnight Crypt"

Dark, high-contrast, quiet by default. The page stays readable; the haunting lives in the Stage and in small, meaningful accents.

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

## Verified contrast (computed 2026-11-26 with the WCAG formula; re-verified by test)
| Token | on bg-0 | on bg-1 | on bg-2 |
|---|---|---|---|
| fg-0 | 16.50 | 15.49 | 14.06 |
| fg-1 | 9.76 | 9.16 | 8.32 |
| accent | 15.76 | 14.79 | 13.43 |
| accent-2 | 8.64 | 8.11 | 7.36 |
| impact-critical | 7.19 | 6.75 | 6.13 |
| impact-serious | 9.87 | 9.27 | 8.41 |
| impact-moderate | 13.43 | 12.61 | 11.45 |
| impact-minor | 12.12 | 11.38 | 10.33 |
| focus | 19.69 | 18.49 | 16.78 |

Dark text (`--bg-0`) on a filled accent or impact color: accent 15.76, accent-2 8.64, critical 7.19, serious 9.87, moderate 13.43, minor 12.12.
Rules: body text uses `--fg-0` (AAA). All text >= 4.5:1. Non-text UI and focus indicators >= 3:1. Impact color is never the only signal.

## Typography
System stacks only (no webfonts): body `ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`; headings `ui-serif, Georgia, "Times New Roman", serif`.
Base 16px, line-height 1.6, nothing below 14px. Text glow (`text-shadow`) only on headings, blur <= 8px.

## Focus, targets, layout
- `:focus-visible { outline: 3px solid var(--focus); outline-offset: 3px; }` on every interactive element. Never `outline: none` without a replacement.
- Primary controls >= 44x44 CSS px. Nothing interactive below 24x24.
- Three regions: Séance Table (input + lenses), Haunted Page (stage), Ledger. Side by side at >= 1024px, stacked below.

## Impact encoding on ghost markers (never color alone)
critical: 40px, 3px solid outline · serious: 36px, 2px solid · moderate: 32px, 2px dashed · minor: 28px, 1px dotted. Each marker also carries the text label (e.g. "Critical").

## Species glyphs (inline SVG sprite, 32x32 viewBox, one `<symbol>` each, shared ghost silhouette plus one cue)
Faded: dotted dissolving hem · Nameless: blank name tag · Lost: compass needle · Poltergeist: scattered sparks · Imp: small horned silhouette · Hex: hexagon outline · Babel: speech bubble with "?" · Doppelganger: two overlapped ghosts · Shackle: chain link · Wisp: plain flame-like wisp.

## Motion
Animate only `transform` and `opacity`. At most 3 animated layers at once (fog drift, ghost bob, meter fill). Nothing flashes more than 3 times per second. Everything non-essential stops under `prefers-reduced-motion: reduce` and under `html[data-motion="reduced"]` (in-app toggle).

## Forced colors
Support `@media (forced-colors: active)`: use system colors (`CanvasText`, `Canvas`, `Highlight`), borders instead of shadows, keep glyph outlines visible.
