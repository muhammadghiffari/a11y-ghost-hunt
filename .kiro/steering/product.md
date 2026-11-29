---
inclusion: always
---
# A11y Ghost Hunt — product steering

## What we are building
A browser-only web accessibility auditor for **Kiroween 2026, category Costume Contest** (solo entry, deadline Dec 4 2026 14:00 PT).
Load an HTML page, audit it with axe-core, and every violation becomes a **Ghost** haunting the offending element.
**Lenses** simulate low vision, a restricted field of view, color-vision deficiency and keyboard-only use.
**Exorcism** applies safe, deterministic fixes and re-audits to prove the result.

## Principle: the haunting IS the function
Every spooky element must carry meaning: ghost = one violation, lens = a real impairment simulation, candle trail = the real tab order.
If an effect carries no information, cut it.

## Glossary (use these words in UI, code, docs and commit messages)
Haunt Site · Ghost (one axe violation node) · Shadow (axe "needs review") · Species · Haunting Level (0-100) · Lens · Exorcism · Ledger · Séance Table

## Scope guardrails
IN: static client-side app, 3 demo pages, paste/upload HTML, axe-core audit, 4 lenses, deterministic fix recipes, JSON/Markdown report, CLI + CI gate.
OUT unless a spec says otherwise: backend, accounts, runtime LLM calls, crawling live URLs in the browser, sound, multi-page audits, JS-driven pages (scripts are stripped).
Anything not covered by a spec in `.kiro/specs`: say so and ask before adding it. A small finished, polished product beats many half-done features.

## Priorities
`[MVP]` requirements before `[STRETCH]`. Cut line: if the MVP of specs 01-05 is not green by Dec 1, drop every STRETCH item.

## Copy and tone
- Spooky microcopy is welcome, but every message must also be complete in plain language without the joke, e.g. "3 Faded Ghosts: low-contrast text (WCAG 1.4.3)".
- Species names describe the defect, never the people affected. No fear language about disability. English only.

## Definition of done (any task)
Unit and property tests pass · `npm run lint` and `npm run typecheck` clean · no new serious/critical self-audit ghosts · keyboard path works · `prefers-reduced-motion` respected · commit message cites the spec requirement, e.g. `feat(core): sanitizer [01-R1]`.
