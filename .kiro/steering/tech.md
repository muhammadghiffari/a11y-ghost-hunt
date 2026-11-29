---
inclusion: always
---
# Tech steering

## Stack
TypeScript (strict) · Vite · React 18 · Vitest + fast-check (property tests) · Playwright + @axe-core/playwright (e2e and CLI) · axe-core (browser runner) · zod (report schemas) · ESLint + eslint-plugin-jsx-a11y + Prettier · `diff` (line diffs).
Node 20+, npm. Pin `axe-core` to an **exact** version (no `^`) so demo baselines stay stable. Commit the lockfile.

## Hard rules
- User HTML is untrusted. Parse it with DOMParser (inert), sanitize it, and render it only in `<iframe sandbox="allow-scripts">`. **Never** add `allow-same-origin`. The audited document carries a CSP meta that blocks all network. The parent accepts a postMessage only if `event.source` is the iframe's window and the nonce matches.
- No runtime network: no CDN scripts, fonts or analytics. axe-core is bundled (`import axeSource from 'axe-core/axe.min.js?raw'`).
- The iframe runner is a **plain JS file with no imports** (`src/runner/runner.js`, loaded with `?raw`). Do not serialize TypeScript functions with `toString()`; bundlers inject helpers that break them.
- `src/core` is pure TypeScript: no DOM, no React, no I/O. The exceptions are `sanitize.ts` and `srcdoc.ts`, which receive a `DOMParser` as a parameter.
- Core functions return values or discriminated unions (`{ ok: true, value } | { ok: false, error }`). They do not throw for expected failures. No `any`, no default exports.
- Tunable numbers (limits, weights, axe tags, widths) live in `src/core/constants.ts`, never inline.

## npm scripts to create
`dev` · `build` · `preview` · `lint` · `typecheck` · `test` (unit + property) · `test:unit` · `test:e2e` · `audit:self` · `audit:demos` · `cli`

## Build and hosting
Static site. Vite `base` comes from `VITE_BASE` (GitHub Pages serves under `/<repo>/`). Deploy with GitHub Pages from CI. The live URL must work with no login.

## Kiro usage (judged, so keep it visible)
Specs drive all feature work. Steering uses all four inclusion modes. Hooks live in `.kiro/hooks/*.json`. The repo ships `/.kiro` (never git-ignore it) and nothing secret inside it.
