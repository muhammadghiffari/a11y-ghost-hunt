---
inclusion: always
---
# Structure steering

## Layout
```
src/core/       types, constants, species, wcag, level, ghosts (mapper), diff, report, sanitize, srcdoc, acceptMessage, color, tabOrder
src/runner/     runner.js (plain JS, injected into the audited page)
src/lenses/     cvd (matrices, simulate), svgFilters, lensState
src/exorcism/   recipes/, plan, apply, contrast, htmlDiff
src/ui/         components/, styles/ (tokens.css first), state/, glyphs/
src/demo/       cursed-bakery.html, haunted-hotel.html, seance-blog.html (static, no scripts)
cli/            index.ts, audit.ts, gate.ts, baseline.ts, summary.ts
tests/          core/, lenses/, exorcism/, ui/, cli/, e2e/, arbitraries.ts
baseline/       demos.json (golden ghost ids per demo)
reports/        generated, git-ignored
docs/           KIRO_USAGE.md, DEMO_SCRIPT.md, PROMPTS.md, WORKFLOW_BRIEF.md, KEYBOARD.md
scripts/hooks/  shell scripts called by .kiro/hooks
.kiro/          steering/, specs/, hooks/, agents/, settings/
```

## Spec to folder map
01-audit-engine: core, runner · 02-lenses: lenses, core/color, core/tabOrder · 03-exorcism: exorcism · 04-haunted-ui: ui, demo · 05-ci-gate: cli, baseline, .github/workflows

## Conventions
- A test file mirrors its source path (`src/core/level.ts` -> `tests/core/level.test.ts`).
- Property tests are named `Property N: <statement>` and cite `Validates: Requirements x.y`.
- Commit messages cite the spec: `feat(core): ghost mapper [01-R3]`.
- One React component per file in `src/ui/components` (PascalCase); state hooks in `src/ui/state`.
