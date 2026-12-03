---
inclusion: always
---
# A11y Ghost Hunt — product steering

## What we are building
A web accessibility auditor that runs in the browser, for **Kiroween 2026, category Costume Contest** (solo entry, deadline Dec 4 2026 14:00 PT).
**The primary product is a browser extension** (spec 07: Chromium, Manifest V3, Chrome and Edge). On a page the user has open, including `localhost` and pages behind their own login, one click on the toolbar button audits the page in that tab with axe-core. Every violation becomes a **Ghost** drawn on the offending element, and the side panel lists the ghosts in the **Ledger** with the **Haunting Level** and a report export. Nothing leaves the browser, and the core path has no backend.
**The web app is the zero-install demo and the fallback** (specs 01 to 04). It audits the three demo pages, or pasted and uploaded HTML, in a sandboxed frame, and offers **Exorcism**: safe, deterministic fixes and a re-audit that proves the result.
**Lenses** (low vision, color vision, flashlight, keyboard; spec 02) are stretch.
A one-page **landing site** (spec 06) explains the product, points at the extension first and opens the demo.

## Principle: the haunting IS the function
Every spooky element must carry meaning: ghost = one violation, lens = a real impairment simulation, candle trail = the real tab order.
If an effect carries no information, cut it.

## Glossary (use these words in UI, code, docs and commit messages)
Haunt Site · Ghost (one axe violation node) · Shadow (axe "needs review") · Species · Haunting Level (0-100) · Lens · Exorcism · Ledger · Séance Table · Side panel (the extension's panel beside the tab) · Live mode (stretch: the extension audits again when the page changes)

## Scope guardrails
IN: the browser extension (spec 07): an audit of the active tab after the user's click, ghost markers on the page, the side panel with the Ledger, report export, and the privacy and permissions statement. The web app as the demo: one landing page, 3 demo pages, paste/upload HTML, axe-core audit, deterministic fix recipes, JSON/Markdown report, CLI + CI gate.
OUT unless a spec says otherwise: a backend in the core path (backend ideas are stretch only and no MVP task may need one, 07-R14), accounts, runtime LLM calls, crawling or auditing any page other than the one the user clicked on, reading or storing cookies, host permissions, sound, multi-page audits, Chrome Web Store publishing. The web app strips scripts, so pages that need JavaScript are audited with the extension, not the web app.
Anything not covered by a spec in `.kiro/specs`: say so and ask before adding it. A small finished, polished product beats many half-done features.

## Priorities
`[MVP]` requirements before `[STRETCH]`. Gate (spec 07 task 4): Fri 4 Dec 2026 06:00 WIB (Thu 3 Dec 23:00 UTC). If the extension core (audit, overlay, side panel) is not green by then, live mode and the Exorcism preview are cut and the extension ships as an alpha beside the web app.

### MVP (frozen; anything not listed here or in a spec as `[MVP]` waits)
The extension (spec 07), in build order:
1. Spike: Playwright with the extension, a strict CSP, `activeTab` in tests, frames and shadow roots (07 task 0)
2. Build, a manifest with only `activeTab`, `scripting` and `sidePanel`, and the CI artifact (07-R10, R6.1)
3. Audit of the active tab after the user's click (07-R1, R2)
4. Side panel with the Ledger and the Haunting Level (07-R4)
5. Ghost markers on the page (07-R3)
6. Failure handling (07-R7)
7. Report export (07-R5)
8. Privacy and permissions statement, honest limits and the README install steps (07-R6, R9, R10.5)
9. Accessibility of the extension's own UI (07-R8)

The web app (specs 01 to 06), built and kept green as the demo:
10. Sanitizer (01-R1)
11. Sandboxed audit, proven first by the sandbox spike (01-R2, 01 task 6.0)
12. Ghosts and Shadows (01-R3)
13. Haunting Level (01-R4)
14. Ledger (04-R3)
15. Ghost markers on the Stage (04-R2)
16. Shared color utilities, used by Exorcism (02-R9)
17. Auto recipes for color contrast, meta viewport and positive tabindex (03-R2.1, 2.3, 2.4)
18. Assisted alt text (03-R3, `image-alt`)
19. Undo and redo, with a history cap (03-R5)
20. Re-audit with a ghost diff (01-R6, 03-R5.2)
21. Three demo pages (04-R8)
22. CLI with `--fail-on` and a baseline (05-R1 to R3)
23. Staged CI (05-R5)
24. Self-audit of the app and the landing page (04-R7, 05-R6, 06-R9)
25. One landing page that points at the extension first (spec 06)

STRETCH, in build order once the gate passes: live mode (07-R11), Exorcism preview with undo and Copy fix (07-R12), live mode polish (07-R13), then the lenses: low vision and color vision (02-R1 to R3), flashlight (02-R4), keyboard candles (02-R5), then focus-visibility heuristic and phantom ghosts (02-R6, R7), shareable lens link and deep links (02-R8, 04-R12), forced-colors stylesheet (04-R11, 06-R10), dissolve animation (04-R13), localhost URL targets for the CLI (05-R9), custom MCP server (05-R8), headless Kiro CI review (05-R7), and backend ideas as proposals only (07-R14).

### Cut order (when time runs out, drop in this order)
1. Every STRETCH item, last-built first. At the gate, live mode and the Exorcism preview are the first to go.
2. Landing page section 04 (Built to be checked) (06-R5). Section 03 opens with the extension (06-R11) and stays; its lens samples (06-R4) are already stretch. Sections 01, 02 and 05 stay.
3. Assisted recipes (03-R3): first `html-has-lang`, `document-title` and the `aria-label` recipes; alt text goes last. A cut recipe falls back to manual guidance (03-R4), so its ghosts are still listed and explained.

Nothing else in the MVP list is cut. If more must go, stop and decide with the author.

## Copy and tone
- Spooky microcopy is welcome, but every message must also be complete in plain language without the joke, e.g. "3 Faded Ghosts: low-contrast text (WCAG 1.4.3)".
- Species names describe the defect, never the people affected. No fear language about disability. English only.
- Never say a page is accessible, compliant, passes WCAG or is certified. A clean audit is not a certificate (07-R9, 06-R8).

## Definition of done (any task)
Unit and property tests pass · `npm run lint` and `npm run typecheck` clean · no new serious/critical self-audit ghosts · keyboard path works · `prefers-reduced-motion` respected · commit message cites the spec requirement, e.g. `feat(core): sanitizer [01-R1]`. Extension tasks also pass `npm run build:ext` (with its release check) and the `extension` Playwright project.
