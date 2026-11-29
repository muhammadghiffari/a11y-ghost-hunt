---
inclusion: always
---
# A11y Ghost Hunt — product steering

## What we are building
A browser-only web accessibility auditor for **Kiroween 2026, category Costume Contest** (solo entry, deadline Dec 4 2026 14:00 PT).
Load an HTML page, audit it with axe-core, and every violation becomes a **Ghost** haunting the offending element.
**Lenses** simulate low vision and color-vision deficiency (MVP), and later a restricted field of view and keyboard-only use (stretch).
**Exorcism** applies safe, deterministic fixes and re-audits to prove the result.
A one-page **landing site** (spec 06) explains the product and opens the tool.

## Principle: the haunting IS the function
Every spooky element must carry meaning: ghost = one violation, lens = a real impairment simulation, candle trail = the real tab order.
If an effect carries no information, cut it.

## Glossary (use these words in UI, code, docs and commit messages)
Haunt Site · Ghost (one axe violation node) · Shadow (axe "needs review") · Species · Haunting Level (0-100) · Lens · Exorcism · Ledger · Séance Table

## Scope guardrails
IN: static client-side app, one landing page, 3 demo pages, paste/upload HTML, axe-core audit, 2 lenses (2 more as stretch), deterministic fix recipes, JSON/Markdown report, CLI + CI gate.
OUT unless a spec says otherwise: backend, accounts, runtime LLM calls, crawling live URLs in the browser, sound, multi-page audits, JS-driven pages (scripts are stripped).
Anything not covered by a spec in `.kiro/specs`: say so and ask before adding it. A small finished, polished product beats many half-done features.

## Priorities
`[MVP]` requirements before `[STRETCH]`. Cut line: if the MVP of specs 01-06 is not green by Dec 1, drop every STRETCH item.

### MVP (frozen; anything not listed here or in a spec as `[MVP]` waits)
1. Sanitizer (01-R1)
2. Sandboxed audit, proven first by the sandbox spike (01-R2, 01 task 6.0)
3. Ghosts and Shadows (01-R3)
4. Haunting Level (01-R4)
5. Ledger (04-R3)
6. Ghost markers on the Stage (04-R2)
7. Low-vision lens and color-vision lens, with the shared color utilities (02-R1 to R3, R9)
8. Auto recipes for color contrast, meta viewport and positive tabindex (03-R2.1, 2.3, 2.4)
9. Assisted alt text (03-R3, `image-alt`)
10. Undo and redo, with a history cap (03-R5)
11. Re-audit with a ghost diff (01-R6, 03-R5.2)
12. Three demo pages (04-R8)
13. CLI with `--fail-on` and a baseline (05-R1 to R3)
14. Staged CI (05-R5)
15. Self-audit of the app and the landing page (04-R7, 05-R6, 06-R9)
16. One landing page (spec 06)

STRETCH, in build order once the MVP is green: flashlight lens (02-R4), keyboard candles lens (02-R5), then focus-visibility heuristic and phantom ghosts (02-R6, R7), shareable lens link and deep links (02-R8, 04-R12), forced-colors stylesheet (04-R11, 06-R10), dissolve animation (04-R13), localhost URL targets (05-R9), custom MCP server (05-R8), headless Kiro CI review (05-R7).

### Cut order (when time runs out, drop in this order)
1. Every STRETCH item, last-built first.
2. Landing page sections 03 (Lenses) and 04 (Built to be checked) (06-R4, R5). Sections 01, 02 and 05 stay.
3. Assisted recipes (03-R3): first `html-has-lang`, `document-title` and the `aria-label` recipes; alt text goes last. A cut recipe falls back to manual guidance (03-R4), so its ghosts are still listed and explained.

Nothing else in the MVP list is cut. If more must go, stop and decide with the author.

## Copy and tone
- Spooky microcopy is welcome, but every message must also be complete in plain language without the joke, e.g. "3 Faded Ghosts: low-contrast text (WCAG 1.4.3)".
- Species names describe the defect, never the people affected. No fear language about disability. English only.

## Definition of done (any task)
Unit and property tests pass · `npm run lint` and `npm run typecheck` clean · no new serious/critical self-audit ghosts · keyboard path works · `prefers-reduced-motion` respected · commit message cites the spec requirement, e.g. `feat(core): sanitizer [01-R1]`.
