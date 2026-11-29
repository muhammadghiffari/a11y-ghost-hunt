---
inclusion: always
---
# Structure steering

## Layout
```
index.html      landing page entry (spec 06)
app/index.html  tool entry (spec 04); two Vite entry points, no router
public/         favicon.svg
src/core/       types, constants, species, wcag, level, ghosts (mapper), diff, report, sanitize, srcdoc, acceptMessage, color, tabOrder
src/runner/     runner.js (plain JS, injected into the audited page)
src/lenses/     cvd (matrices, simulate), svgFilters, lensState
src/exorcism/   recipes/, plan, apply, contrast, htmlDiff
src/ui/         components/, styles/ (tokens.css, fonts.css first), state/, glyphs/
src/landing/    main.tsx, components/, landing.css, snapshot.ts, previewModel.ts, snapshot/ (committed JSON + screenshot)
src/demo/       cursed-bakery.html, haunted-hotel.html, seance-blog.html (static, no scripts)
cli/            index.ts, args.ts, audit.ts, browserEntry.ts (esbuild entry for the in-page core), gate.ts, baseline.ts, format.ts, summary.ts
tests/          core/, lenses/, exorcism/, ui/, landing/, cli/, e2e/, fixtures/, arbitraries.ts
baseline/       demos.json (golden ghost ids per demo)
reports/        generated, git-ignored
docs/           KIRO_USAGE.md, DEMO_SCRIPT.md, PROMPTS.md, WORKFLOW_BRIEF.md, KEYBOARD.md, SPEC_CHANGES.md, ci/, review/
scripts/        check-specs.mjs (spec consistency checker), landing-snapshot.ts, audit-self.ts
scripts/hooks/  shell scripts called by .kiro/hooks
.kiro/          steering/, specs/, hooks/, agents/, settings/
```

## Spec to folder map
01-audit-engine: core, runner · 02-lenses: lenses, core/color, core/tabOrder · 03-exorcism: exorcism · 04-haunted-ui: ui, demo, app/index.html · 05-ci-gate: cli, baseline, .github/workflows · 06-landing-page: landing, index.html, public

## Conventions
- A test file mirrors its source path (`src/core/level.ts` -> `tests/core/level.test.ts`).
- Property tests are named `Property N: <statement>` and cite `Validates: Requirements x.y`.
- Commit messages cite the spec: `feat(core): ghost mapper [01-R3]`.
- One React component per file in `src/ui/components` and `src/landing/components` (PascalCase); state hooks in `src/ui/state`. Components used by both pages live in `src/ui/components`.
- Run `node scripts/check-specs.mjs` after editing anything in `.kiro/specs` or `.kiro/steering`.
