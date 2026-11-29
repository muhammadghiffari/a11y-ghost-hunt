---
inclusion: always
---
# Tech steering

## Stack
TypeScript (strict) · Vite · React 18 · Vitest + fast-check (property tests) · Playwright + @axe-core/playwright (e2e and CLI) · axe-core (browser runner) · zod (report schemas) · ESLint + eslint-plugin-jsx-a11y + Prettier · `diff` (line diffs) · esbuild (bundles `src/core` for the CLI's in-page run) · `@fontsource-variable/newsreader`, `@fontsource-variable/geist`, `@fontsource-variable/geist-mono` (self-hosted fonts, OFL-1.1) · `lucide-react` (icons, ISC).
Node 22 or newer, npm. Pin `axe-core` to an **exact** version (no `^`) so demo baselines stay stable. Commit the lockfile.
jsdom is a dev dependency for Vitest only (`// @vitest-environment jsdom`). The CLI does not use it: it runs the sanitizer and srcdoc builder inside the Playwright page with the browser's own `DOMParser` (spec 05, Requirement 1.3).

## Hard rules
- User HTML is untrusted. Parse it with DOMParser (inert), sanitize it, and render it only in `<iframe sandbox="allow-scripts">`. **Never** add `allow-same-origin`. The audited document carries a CSP meta that blocks all network. The parent accepts a postMessage only if `event.source` is the iframe's window and the nonce matches.
- `about:srcdoc` frames inherit the parent page's CSP, so an app-level `script-src` (meta tag or header) would also apply inside the audit frame and block the nonce-carrying runner; every audit would time out. Do not add any app-level `script-src` restriction (or change the sandbox attribute or CSP) without re-running the sandbox spike test (`tests/e2e/sandbox-spike.spec.ts`, spec 01 task 6.0).
- No runtime network: no CDN scripts, fonts or analytics. Fonts are self-hosted from the same origin. axe-core is bundled (`import axeSource from 'axe-core/axe.min.js?raw'`) and only into the tool, never the landing page.
- The iframe runner is a **plain JS file with no imports** (`src/runner/runner.js`, loaded with `?raw`). Do not serialize TypeScript functions with `toString()`; bundlers inject helpers that break them.
- `src/core` is pure TypeScript: no DOM, no React, no I/O. The exceptions are `sanitize.ts` and `srcdoc.ts`, which receive a `DOMParser` as a parameter.
- Core functions return values or discriminated unions (`{ ok: true, value } | { ok: false, error }`). They do not throw for expected failures. No `any`, no default exports.
- Tunable numbers (limits, weights, axe tags, widths) live in `src/core/constants.ts`, never inline.

## npm scripts to create
`dev` · `build` · `preview` · `lint` · `typecheck` · `test` (unit + property) · `test:unit` · `test:e2e` · `verify` (lint, typecheck, test, in that order, stopping at the first failure) · `audit:self` · `audit:demos` · `cli` · `snapshot:landing` (spec 06) · `check:specs` (`node scripts/check-specs.mjs`)

## Build and hosting
Static site with two Vite entry points: `index.html` (landing page, spec 06) and `app/index.html` (the tool). No router library. Vite `base` comes from `VITE_BASE` (GitHub Pages serves under `/<repo>/`). Deploy with GitHub Pages from CI. The live URL must work with no login, and `/<repo>/app/` must load directly.

## Kiro usage (judged, so keep it visible)
Specs drive all feature work. Steering uses all four inclusion modes. Hooks live in `.kiro/hooks/*.json`. The repo ships `/.kiro` (never git-ignore it) and nothing secret inside it.
