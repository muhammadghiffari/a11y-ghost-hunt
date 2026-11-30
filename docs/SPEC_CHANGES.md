# Spec changes from the Phase 0 review (2026-11-29)

Input: `docs/review/PHASE0_AUDIT.md`, sections E (risks), G (landing page) and H (design system), written outside Kiro. It was treated as input, not as truth. Each row below is one decision. Numbers quoted from the review were checked against the real `design.md` and `requirements.md` files before use.

Validation: `node scripts/check-specs.mjs` passes. Every JSON file under `.kiro/` parses. No application code, `package.json`, lockfile or `.github/` file was created; `.gitignore` and `LICENSE` are unchanged.

## Section E: engineering risks

| Finding | Decision | Files changed | Reason |
|---|---|---|---|
| E1 MVP freeze: tag flashlight, keyboard candles, deep links, forced colors, dissolve, MCP server, headless Kiro review and localhost URLs as stretch | ACCEPT | `steering/product.md`, `specs/02-lenses/{requirements,design,tasks}.md` | Only flashlight and keyboard candles were still MVP; the other six were already `[STRETCH]` in their tasks.md. 02-R4 and R5 are relabelled `[STRETCH]` too, so requirements and tasks agree, and 02-R1.1 now shows toggles only for built lenses. |
| E1 MVP list and cut order in product.md | ACCEPT | `steering/product.md` | Written as given: stretch items first, then landing sections 03 and 04, then assisted recipes, with alt text cut last because it is on the MVP list. |
| E1 "cut the other stretch items" | MODIFY | `steering/product.md` | They are kept as tagged stretch items in a build order instead of deleted. The tag and the cut order already keep them out of the MVP, and deleting them would break requirement numbers. |
| E1 about 25 required properties | MODIFY | `steering/testing.md`, all `tasks.md` | 27 are required. The review's list was checked: 01 Property 5 is "one node, one ghost", not an id property, but it is kept. Added 01 Property 16 (the postMessage trust boundary), 01 Property 17 (new, selector drift), 03 Property 16 (new, history) and 04 Property 10 (already a required task). Left optional, with reasons: 03-P5 (follows from P3 and P4), 02-P8, 04-P4. Required property tasks lost their `*`. |
| E2 sandbox spike first | MODIFY | `specs/01-audit-engine/{requirements,design,tasks}.md` | Added as task 6.0, the first sub-task of task 6, so no existing task number moves. Task 6 is renamed "Sandbox spike, then input validation and sanitizer". New criterion 01-R2.10 makes the spike testable. Added one thing the review did not ask for: a test-only path that feeds the fixture to `buildSrcdoc` unsanitized, so the CSP and the sandbox are proven on their own, not only behind the sanitizer. |
| E3 evidence of Kiro use | REJECT (no edit in this pass) | none | This is a working practice, not spec text. `product.md` already requires spec-cited commit messages, and `docs/KIRO_USAGE.md` was out of scope. |
| E4 CLI parity depends on jsdom | ACCEPT | `specs/05-ci-gate/{requirements,design,tasks}.md`, `steering/tech.md` | 05-R1.3 drops jsdom: esbuild bundles the core in memory and `sanitizeHtml` and `buildSrcdoc` run in the Playwright page with Chromium's `DOMParser`. New 05-R6.5 and task 6.3 add the `<template>`, SVG and unclosed-tags parity fixture. jsdom stays as a Vitest-only dev dependency. |
| E5 srcdoc inherits the parent CSP | ACCEPT | `steering/tech.md` | Recorded as a hard rule: no app-level `script-src` (and no sandbox or CSP change) without re-running the spike test. The review marked this as expected but untested, and the spike is where it gets tested. |
| E6 landing page plus app on Pages | ACCEPT | new `specs/06-landing-page/`, `steering/{tech,structure}.md`, `specs/04-haunted-ui/tasks.md` | Two Vite entry points, no router. Spec 04 task 1.2 now writes `app/index.html`, because the root `index.html` belongs to spec 06. |
| E7 font plan contradicts spec 04 | ACCEPT | `steering/design-system.md`, `specs/04-haunted-ui/{requirements,design,tasks}.md` | 04-R5.5 now requires self-hosted, same-origin fonts with system fallbacks and no third-party origin. 04-R10.1 is unchanged and enforces this. |
| E8 selector drift in head | MODIFY | `specs/01-audit-engine/{requirements,design,tasks}.md`, `specs/03-exorcism/{requirements,design,tasks}.md` | Both fixes, combined. Selectors resolve against the audited document (new 01-R2.9, `buildAuditDocument` and `stripInjected`, Property 17). A head selector that is not unique there is downgraded to manual (03-R1.3). The old blanket ban on positional head selectors is dropped, because it would make the review's own acceptance case (fix `meta-viewport` in a head with several metas) impossible. |
| E9 redo and pre-apply preview | ACCEPT | `specs/03-exorcism/{requirements,design,tasks}.md` | New 03-R5.7 (redo), R7.5 (before/after preview for assisted and contrast fixes), `history.ts`, and Property 16 (undo, redo, undo is byte-identical). I also added Property 17 (the preview equals the apply), so the preview cannot show something other than what gets written. |
| E10 baseline ids churn | ACCEPT | `specs/05-ci-gate/{requirements,tasks}.md` | New 05-R3.7 and task 7.5: the README must explain the churn and recommend `--exact` only for static pages. The README itself was not edited. |
| E11 lens rendering differs by browser | ACCEPT | `specs/02-lenses/{requirements,design,tasks}.md`, `specs/05-ci-gate/{requirements,design,tasks}.md`, `docs/ci/gate.reference.yml` | New 02-R3.7 names the browsers (current Chrome, Edge, Firefox; Safari best effort) and adds a pixel-sample test. Testing Firefox conflicted with 05-R5.3 ("Chromium only"), so R5.3 now lets the `e2e` job install Firefox for the lens tests only. |
| E12 Stop hook runs the whole suite | ACCEPT | `hooks/verify-on-stop.json`, `scripts/hooks/verify.sh`, new `hooks/test-after-task.json`, new `scripts/hooks/test-all.sh` | Stop runs lint and typecheck only (timeout lowered from 300 s to 120 s). The suite runs on `PostTaskExec`, the post-task trigger named in the kiro.dev hook docs. |
| E12 guard hook (PermissionRequest) | MODIFY | `hooks/guard-destructive-shell.json`, `scripts/hooks/guard-shell.sh` | Kept, with a "test once" note in the description and the script header: PermissionRequest fires only when a call would prompt, so switch to PreToolUse if it does not block. JSON has no comments and the docs do not say whether unknown keys are allowed, so the note lives in `description`, which the docs define as documentation only. |
| E12 file-save hooks fire only for agent saves | REJECT | none | That is the intended scope: the hooks guard the agent's edits. |
| E13 agent tool selector | MODIFY | `agents/a11y-reviewer.json` | `tools` is now `["read"]` (the docs say `read` covers `grep_search`; `grep` is a 2.x name). Added `deny` rules for `fs_write` and `shell` next to the existing `fs_read` allow. Resources: with spec 06 the 13 preloaded files totalled 99,028 characters, 972 below the documented 100,000 limit, and past the limit Kiro silently skips the remaining files. They are now six steering files (28,420 characters). The agent's prompt already tells it to read the relevant `requirements.md` itself. |
| E14 SVG SMIL is not stripped | ACCEPT | `specs/01-audit-engine/{requirements,design,tasks}.md` | Decided to strip it: new 01-R1.9 removes `animate` and `set` elements that target `href` or `xlink:href`, adds the `smilHref` count and extends Property 1. Without this, the CSP is the only layer for this vector, against the design's "a sanitizer bug alone still runs nothing" principle. The vector is also in the spike fixture. |
| E15 history cap | ACCEPT | `specs/03-exorcism/{requirements,design}.md` | `HISTORY_MAX = 50` including the original, which is always kept (03-R5.8). |
| E15 progress, cancel, 500 KB timing | REJECT (for now) | none | axe-core reports no progress, cancel adds state for a rare case, and the 10 s timeout with Retry already bounds the wait. Revisit if the spike shows slow audits. |
| E (end) run CI jobs in parallel | REJECT (for now) | none | 05-R5.1's strict chain is the documented pitch, and the user's step list did not ask for it. Revisit if a run takes over about 10 minutes. |

## Section G: landing page

| Finding | Decision | Files changed | Reason |
|---|---|---|---|
| Five sections (hero, preview, lenses, built to be checked, final CTA and footer) | ACCEPT | `specs/06-landing-page/*` | Requirements 2 to 6, one per section. |
| Positioning, headline and support line | ACCEPT | `specs/06-landing-page/{requirements,design}.md` | The copy is kept verbatim as an editable proposal. 06-R2.1 sets the rule (at most four short sentences, no superlatives), not the wording. The review's "one claim per sentence" is dropped, because its own third sentence holds three claims. |
| Primary CTA to `/app/`; deep-link CTA if deep links ship | ACCEPT | `specs/06-landing-page/{requirements,design}.md` | The link is built from `BASE_URL`, so it works under `/<repo>/`. The deep-link variant is conditional, because deep links are stretch. |
| Preview from a committed JSON snapshot of a real demo audit, using the app's components | MODIFY | `specs/06-landing-page/*` | Accepted, with one change: the hero and preview show a recorded screenshot instead of the live demo page. The demo contains violations on purpose, and embedding it would put them into the landing page's own axe audit. The snapshot also stores rects (the Report drops them), and a freshness test compares its ids with `baseline/demos.json`. |
| No testimonials, logos, counts or awards | MODIFY | `specs/06-landing-page/requirements.md` | Applied as stated, and stricter than the review: no counts of tests or properties either, even once CI produces them (06-R5.3, R8.1). Ghost counts from the snapshot are allowed, because they are the recorded data. |
| Branding: single-path ghost mark | ACCEPT | `steering/design-system.md`, `specs/06-landing-page/*` | Single color, works at 16 px and 200 px, `aria-hidden` next to the wordmark, named when alone. |
| Responsive strategy | ACCEPT | `steering/design-system.md`, `specs/06-landing-page/requirements.md` | Mobile first, 320 px reflow, 200% zoom, 44 px targets. |
| Two Vite entry points, shared tokens, fonts, logo and glyphs | ACCEPT | `specs/06-landing-page/*`, `steering/{tech,structure}.md` | Same as E6. |
| Budgets (under 150 KB JS, no axe-core, about 150 KB fonts) | MODIFY | `specs/06-landing-page/{requirements,design,tasks}.md` | The size numbers are targets to measure, and an overrun prints a warning without failing CI. "No axe-core or runner in the landing bundle" is a hard rule instead, because it is structural and cheap to check from the Vite manifest. |
| Quality gates (axe on `/`, keyboard, reduced motion, reflow, one h1, skip link, zoom allowed) | ACCEPT | `specs/06-landing-page/*` | 06-R9. The self-audit adds `/`. |
| Forced colors on the landing page | MODIFY | `specs/06-landing-page/requirements.md` | Moved to `[STRETCH]` (06-R10), consistent with the MVP freeze that makes the forced-colors stylesheet stretch. |
| No landing polish before the vertical slice works (Dec 1) | ACCEPT | `specs/06-landing-page/{requirements,tasks}.md` | Stated as the time box: one day, after the slice works. |

## Section H: design system

| Finding | Decision | Files changed | Reason |
|---|---|---|---|
| Keep every Midnight Crypt color | ACCEPT | `steering/design-system.md` | The original token block is unchanged, byte for byte. |
| New primitives (fg-2, line, line-strong, accent-hover, radius-sm, spacing 48/64/96, durations, easing, shadow, font tokens) | ACCEPT | `steering/design-system.md` | Contrast was recomputed with the WCAG formula and matches the review. The review's "n/a" cells for accent-hover are filled in (15.64 on bg-1, 14.20 on bg-2). |
| Semantic roles; Property 10 written against them | ACCEPT | `steering/design-system.md`, `specs/04-haunted-ui/{design,tasks}.md` | The contrast pair list now lives in design-system.md. Spec 04 task 1.4 extends the test with the new pairs. |
| Typography: Newsreader, Geist, Geist Mono via `@fontsource-variable`, Latin, swap, system fallbacks | ACCEPT | `steering/design-system.md`, `steering/tech.md` | The npm metadata confirms OFL-1.1 for all three packages at version 5.3.0. The packages' `index.css` also declares latin-ext, Cyrillic and Vietnamese faces, so `fonts.css` declares only the Latin `wght` files (about 110 KB in the package listing, not yet measured in a build). |
| Text glow allowed only on the app page title | ACCEPT | `steering/design-system.md` | Narrows the old "headings" rule, as proposed. |
| Icons: Lucide, ISC, one-by-one imports; custom species sprite | ACCEPT | `steering/design-system.md`, `steering/tech.md` | The npm metadata confirms `lucide-react` is ISC. Lucide is never mixed with species glyphs in one row. |
| Motion tokens and the single in-view reveal | ACCEPT | `steering/design-system.md` | Existing motion rules kept; reduced motion shows the final state. |
| Breakpoints, spacing, radius, elevation | ACCEPT | `steering/design-system.md` | |
| Landing section in the design system | ACCEPT | `steering/design-system.md` | |
| `::selection` in violet | REJECT | none | It carries no information (product principle), and selected text on violet would need its own contrast pair. |
| Full component-state matrix (hover, active, disabled, destructive and so on) | REJECT (for now) | none | Not requested in this pass, and 04-R5 already covers focus, targets and non-color cues. Only the "no clipping of the focus ring" rule was added. Worth a follow-up. |
| Change 04-R5.5; keep 04-R10.1 | ACCEPT | `specs/04-haunted-ui/requirements.md` | Same as E7. |
| Font and icon setup task | ACCEPT | `specs/04-haunted-ui/tasks.md` | New task 1.5. |
| Do not create DESIGN.md | ACCEPT | none | No DESIGN.md exists. |

## Other changes made while reconciling

| Finding | Decision | Files changed | Reason |
|---|---|---|---|
| 01 design said JSON is written "with `<` escaped as `<`" | ACCEPT (fix) | `specs/01-audit-engine/design.md` | Pre-existing typo; it now says `\u003c`, which is what prevents `</script>` breakout. |
| Step 10: `verify` script and Node 22 | ACCEPT | `steering/tech.md`, `specs/05-ci-gate/{requirements,design,tasks}.md`, `docs/ci/gate.reference.yml` | Node 22 or newer. `fs/promises.glob`, used by the CLI design, is stable from 22.17. The CI skeleton now uses `node-version: 22`, so copying it satisfies 05-R5.2. |
| Orphan scripts | ACCEPT | `steering/tech.md` | Added `check:specs` and `snapshot:landing` to the npm script list, so the new checker and the spec 06 script have a name to run them by. |
| Step 11: spec checker | ACCEPT | new `scripts/check-specs.mjs`, `steering/structure.md` | Checks requirement, criterion and property numbering, requirement and property links from tasks and design, property titles in tasks, steering front matter, and the required-property table in testing.md. I verified it fails on injected faults of every kind. On this repo it found no problems. |

# Spec changes from the sandbox review (2026-11-30)

Input: `docs/reviews/2026-11-30-sandbox.md`, findings F1 and F4. Only `.kiro/specs/01-audit-engine/design.md` was edited. `requirements.md` was not touched (see the open point at the end).

| Change | Decision | Files changed | Reason |
|---|---|---|---|
| F1: `sanitizeHtml` returned the last pass when no fixed point was reached | ACCEPT, reject the page | `design.md` (signature, algorithm, flowchart, Property 2, React glue, Error Handling), `src/core/sanitize.ts`, `src/ui/state/useAudit.ts` | `sanitizeHtml` returns `Result` and `ok: true` only from the pass that reproduced its input. After `MAX_SANITIZE_PASSES` it returns `NO_FIXED_POINT`, and `useAudit` shows "This page cannot be audited safely." with no srcdoc and no frame. Removing `<plaintext>` instead would change content and element order (R1.7). `MAX_SANITIZE_PASSES` stays 4: raising it does not help `<plaintext>`. |
| R1.6 (idempotent) | CLARIFIED in design.md | `design.md` Property 2, "What R1.6 and R1.7 promise" | Holds for every input the sanitizer accepts. Inputs with no fixed point within `MAX_SANITIZE_PASSES` get `NO_FIXED_POINT`, and the property discards them with `fc.pre`. Measured: 0 of 20,000 `htmlWithInjections` samples (seed 42) were rejected, so in practice the property never discards one. `<plaintext>hi` and the exact-cap input are covered by unit tests instead. |
| R1.7 and Property 3 | CLARIFIED in design.md, no behavior change | `design.md` "What R1.6 and R1.7 promise", Property 3 | Content preservation holds for inputs whose first parse survives serialization. This was already how the Property 3 test was written (`survivesSerialization`); the design text now says so. |
| F4: `<link>` with any `rel` other than stylesheet or icon was kept | ACCEPT | `design.md` (`SanitizeReport`, algorithm), `src/core/constants.ts`, `src/core/sanitize.ts` | Such links (preconnect, dns-prefetch, prefetch, prerender, preload, modulepreload, import) are removed and counted as `removed.link`. A link is kept only if every `rel` token is `stylesheet`, `icon` or `shortcut` and at least one is `stylesheet` or `icon`. This also removes `canonical`, `manifest`, `alternate` and links without `rel`, which the review did not name; they do nothing in the sandbox. Decided by the prompt: "rel is not stylesheet or icon". |
| `stripInjected` text | CORRECTED in design.md, no behavior change | `design.md` selector-drift section | The code already removed only the first-position CSP meta and the marked scripts in `<head>`; the design said "every marked node". |
| `useAudit` signature | CORRECTED in design.md, no behavior change | `design.md` React glue | The code is `useAudit(width, options)` with `run(source)`, not `useAudit(sourceHtml, width)`. It returns the raw runner `payload`, not `ghosts` and `shadows`: `mapResults` does not exist yet and will run outside the hook. `prepare` now returns a `Result`. The `AuditFrame` line now says the iframe is rendered only while `srcDoc` is not `null`, which is how the component already worked. |

Open point for the author: R1.2, R1.3 and R1.7 in `requirements.md` still read as before. R1.3 does not list `<link>`, and R1.2 has no sentence for `NO_FIXED_POINT`. The review asks for a sentence in each. They were left alone because this change was scoped to `design.md`.
