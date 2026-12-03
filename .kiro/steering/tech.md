---
inclusion: always
---
# Tech steering

## Stack
TypeScript (strict) · Vite · React 18 · Vitest + fast-check (property tests) · Playwright + @axe-core/playwright (e2e and CLI) · axe-core (browser runner) · zod (report schemas) · ESLint + eslint-plugin-jsx-a11y + Prettier · `diff` (line diffs) · esbuild (bundles `src/core` for the CLI's in-page run, and the extension's service worker and content script) · `@fontsource-variable/newsreader`, `@fontsource-variable/geist`, `@fontsource-variable/geist-mono` (self-hosted fonts, OFL-1.1) · `lucide-react` (icons, ISC).
Two surfaces. **Primary: the browser extension** (spec 07): Chromium, Manifest V3 (Chrome and Edge), the `chrome.action`, `chrome.sidePanel`, `chrome.scripting`, `chrome.runtime` and `chrome.tabs` APIs, no extension framework or polyfill; Firefox is untested and not claimed. **Demo: the web app** (specs 01 to 04) on GitHub Pages. The extension adds no runtime dependency; the dev dependency `@types/chrome` waits for the owner's approval (spec 07 task 1.1).
Node 22 or newer, npm. Pin `axe-core` to an **exact** version (no `^`) so demo baselines stay stable. Commit the lockfile.
jsdom is a dev dependency for Vitest only (`// @vitest-environment jsdom`). The CLI does not use it: it runs the sanitizer and srcdoc builder inside the Playwright page with the browser's own `DOMParser` (spec 05, Requirement 1.3).

## Hard rules
- User HTML is untrusted. Parse it with DOMParser (inert), sanitize it, and render it only in `<iframe sandbox="allow-scripts">`. **Never** add `allow-same-origin`. The audited document carries a CSP meta that blocks all network. The parent accepts a postMessage only if `event.source` is the iframe's window and the nonce matches.
- `about:srcdoc` frames inherit the parent page's CSP, so an app-level `script-src` (meta tag or header) would also apply inside the audit frame and block the nonce-carrying runner; every audit would time out. Do not add any app-level `script-src` restriction (or change the sandbox attribute or CSP) without re-running the sandbox spike test (`tests/e2e/sandbox-spike.spec.ts`, spec 01 task 6.0).
- No runtime network: no CDN scripts, fonts or analytics. Fonts are self-hosted from the same origin. axe-core is bundled (`import axeSource from 'axe-core/axe.min.js?raw'`) into the tool, and copied from the pinned package into the extension, never into the landing page.
- The iframe runner is a **plain JS file with no imports** (`src/runner/runner.js`, loaded with `?raw`). Do not serialize TypeScript functions with `toString()`; bundlers inject helpers that break them.
- `src/core` is pure TypeScript: no DOM, no React, no I/O. The exceptions are `sanitize.ts` and `srcdoc.ts`, which receive a `DOMParser` as a parameter.
- Core functions return values or discriminated unions (`{ ok: true, value } | { ok: false, error }`). They do not throw for expected failures. No `any`, no default exports.
- Tunable numbers (limits, weights, axe tags, widths) live in `src/core/constants.ts`, never inline.

## Hard rules for the extension (spec 07)
- Permissions are exactly `activeTab`, `scripting` and `sidePanel`; `storage` only with a task that needs it. No `host_permissions`, `content_scripts`, `web_accessible_resources`, `externally_connectable` or remote code. The release check of `npm run build:ext` fails the build otherwise (spec 07 Properties 1 and 12).
- Inject with `chrome.scripting.executeScript({ files })` only, never `func`, so no function is passed as source text (the same reason as the runner rule above).
- The audit runs `axe.run` with `preload: false`: axe-core 4.14.1 otherwise fetches cross-origin stylesheets with `XMLHttpRequest`.
- The overlay is one `aria-hidden` host with a closed shadow root, styled through the CSSOM only, with `pointer-events: none` and nothing focusable. It never changes the page's own elements, focus or accessibility tree.
- The side panel accepts a content-script message only on its own port, with the current run id and a valid schema (spec 07 Property 3). Strings from the page are rendered as React text only.
- No extension code reads cookies, page storage, form values or network traffic. Only the fields the Report needs leave the page (spec 07 Property 2), and nothing leaves the browser.
- The e2e build differs from the release build only by a host permission for `http://127.0.0.1/*` and its name; the release check proves the release has neither.
- Browser behaviour that spec 07 marks "unverified, to be confirmed by the spike" (U1 to U40) is not a fact to build on until `docs/EXTENSION_LOG.md` records a measurement.

## npm scripts to create
`dev` · `build` · `preview` · `lint` · `typecheck` · `test` (unit + property) · `test:unit` · `test:e2e` · `verify` (lint, typecheck, test, in that order, stopping at the first failure) · `audit:self` · `audit:demos` · `cli` · `snapshot:landing` (spec 06) · `check:specs` (`node scripts/check-specs.mjs`) · `build:ext` and `build:ext:e2e` (spec 07)

## Build and hosting
Static site with two Vite entry points: `index.html` (landing page, spec 06) and `app/index.html` (the tool, now the demo). No router library. Vite `base` comes from `VITE_BASE` (GitHub Pages serves under `/<repo>/`). Deploy with GitHub Pages from CI. The live URL must work with no login, and `/<repo>/app/` must load directly.
The extension is built apart from the site: `npm run build:ext` writes `dist-ext/` (a folder for "Load unpacked") and `dist-ext.zip`, which the existing `build` job uploads as a CI artifact. A human publishes GitHub releases; Chrome Web Store publishing is out of scope.

## Kiro usage (judged, so keep it visible)
Specs drive all feature work. Steering uses all four inclusion modes. Hooks live in `.kiro/hooks/*.json`. The repo ships `/.kiro` (never git-ignore it) and nothing secret inside it.
