---
inclusion: always
---
# Structure steering

Two surfaces share one core: the browser extension (`src/extension`, spec 07) is the primary product, and the web app (`app/`, `src/ui`) is the zero-install demo.

## Layout
```
index.html      landing page entry (spec 06)
app/index.html  tool entry, the demo (spec 04); two Vite entry points, no router
public/         favicon.svg
src/core/       types, constants, species, wcag, level, ghosts (mapper), diff, report, sanitize, srcdoc, acceptMessage, color, tabOrder
src/runner/     runner.js (plain JS, injected into the audited page)
src/extension/  manifest.ts, background.ts (service worker), messages.ts, tabTarget.ts, injectionErrors.ts, release.ts, privacyText.ts, limitsText.ts
src/extension/content/  main.ts, audit.ts, overlay.ts, overlayModel.ts; live.ts, liveSchedule.ts, preview.ts (stretch)
src/extension/panel/    panel.html, main.tsx, components/, state/ (the side panel)
src/lenses/     cvd (matrices, simulate), svgFilters, lensState
src/exorcism/   recipes/, plan, apply, contrast, htmlDiff
src/ui/         components/, styles/ (tokens.css, fonts.css first), state/, glyphs/
src/landing/    main.tsx, components/, landing.css, snapshot.ts, previewModel.ts, snapshot/ (committed JSON + screenshot)
src/demo/       cursed-bakery.html, haunted-hotel.html, seance-blog.html (static, no scripts)
cli/            index.ts, args.ts, audit.ts, browserEntry.ts (esbuild entry for the in-page core), gate.ts, baseline.ts, format.ts, summary.ts
tests/          core/, lenses/, exorcism/, ui/, landing/, cli/, extension/, e2e/ (e2e/extension/ for the extension project), fixtures/, arbitraries.ts
baseline/       demos.json (golden ghost ids per demo)
reports/        generated, git-ignored
dist-ext/       generated extension build, plus dist-ext.zip; to be git-ignored once the owner allows the .gitignore edit
docs/           KIRO_USAGE.md, DEMO_SCRIPT.md, PROMPTS.md, WORKFLOW_BRIEF.md, KEYBOARD.md, SPEC_CHANGES.md, EXTENSION_LOG.md, MANUAL_EXTENSION_CHECK.md, ci/, review/
scripts/        check-specs.mjs (spec consistency checker), landing-snapshot.ts, audit-self.ts, build-ext.mjs (extension build, release check, zip)
scripts/hooks/  shell scripts called by .kiro/hooks
.kiro/          steering/, specs/, hooks/, agents/, settings/
```

## Spec to folder map
01-audit-engine: core, runner · 02-lenses: lenses, core/color, core/tabOrder · 03-exorcism: exorcism · 04-haunted-ui: ui, demo, app/index.html · 05-ci-gate: cli, baseline, .github/workflows · 06-landing-page: landing, index.html, public · 07-browser-extension: extension, scripts/build-ext.mjs, tests/extension, tests/e2e/extension

## Conventions
- A test file mirrors its source path (`src/core/level.ts` -> `tests/core/level.test.ts`).
- Property tests are named `Property N: <statement>` and cite `Validates: Requirements x.y`.
- Commit messages cite the spec: `feat(core): ghost mapper [01-R3]`.
- One React component per file in `src/ui/components`, `src/landing/components` and `src/extension/panel/components` (PascalCase); state hooks in `src/ui/state` and `src/extension/panel/state`. Components used by more than one surface live in `src/ui/components`.
- The modules at the top of `src/extension` are pure (no `chrome.*`, no DOM) except `background.ts`; browser APIs live only in `background.ts`, `content/` and `panel/`.
- Run `node scripts/check-specs.mjs` after editing anything in `.kiro/specs` or `.kiro/steering`.
