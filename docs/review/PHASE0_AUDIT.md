# A11y Ghost Hunt: Phase 0 Audit

Independent review written by Claude outside Kiro, 27 to 28 Nov 2026, for the Kiroween 2026 entry A11y Ghost Hunt. Nothing in this file is Kiro output. Section S lists what was verified and what was not.

## A. Executive architecture verdict

**The architecture is sound; the plan around it is not yet.** The shape is right: a pure TypeScript core, a sandboxed runner, attribute-only fixes, and a CLI that reuses the same core. What is unsound is the scope, the sequencing and a handful of unchecked assumptions. Nothing has run, so every judgment below is about the design, not about working software.

**Strong, keep as is**

- Defense in depth for hostile HTML: inert parse, sanitizer, `sandbox="allow-scripts"` without `allow-same-origin`, a CSP that blocks the network, a per-run nonce, and a schema-checked message that must come from the frame's own window.
- A pure, deterministic core (ghost ids, ordering, level, report), which is exactly what property-based testing is good at.
- Exorcism limited to attribute edits, idempotent and reversible, with "applied, still haunted" as an honest outcome.
- Honest claims: the product never says a page is accessible, and it audits itself.
- The design tokens, whose contrast ratios were computed and are re-tested.

**Weak or missing**

- Scope: 200 criteria and 66 properties for about 7 working days (E1).
- The sandbox path has never run, and everything depends on it (E2).
- No landing page, no routing or shell strategy, and a font plan that contradicts two requirements (E6, E7).
- Undo without redo, and no preview before a fix is applied (E9).
- The CLI's jsdom dependency adds a parity risk the browser engine would remove (E4).
- Hook and agent configuration has details to correct (E12, E13).

**What must change before implementation starts**

1. Run the 2-hour sandbox spike first: hostile page in, ghosts out.
2. Freeze the MVP cut in the task lists (E1), inside Kiro, and keep the cut list in `product.md`.
3. Add a spec for the landing page and app shell with two Vite entry points; change requirements 5.5 and 10.1 and `design-system.md` together, never one without the others.
4. Drop jsdom from the CLI plan: bundle the core and run it in the Playwright page.
5. Add redo and a pre-apply preview to spec 03.
6. Correct the hook triggers and the agent's tool list.
7. Decide how the spec origin will be disclosed (E3).

Nothing here needs new infrastructure. Every change either removes work or protects the demo path.

## B. Implementation status

The ZIP is a planning pack, not a product: 48 files of specs, steering, configuration and documentation, and zero lines of application code. I listed the ZIP and the working folder on 2026-11-27; there is no `package.json`, no `src/`, no `cli/`, no `tests/`, no Playwright config, no demo page, no baseline file and no git repository. Nothing has been run in Kiro.

| Component | Status | Evidence and caveat |
| --- | --- | --- |
| 7 steering files | Present, unverified in Kiro | Front matter and inclusion modes pass my script. Whether Kiro loads them as intended has not been observed. |
| 5 specs (15 files) | Specified, not implemented | 200 acceptance criteria, 66 correctness properties, 57 top-level tasks. A script confirmed every task and property reference points to a real requirement. Consistent on paper only. |
| 5 hooks + 5 shell scripts | Partly verified | `PostFileSave`, `Stop` and `PreToolUse` match the [hook schema page](https://kiro.dev/docs/ide/whats-new-v1/hooks/); `PermissionRequest` is on the [hook types page](https://kiro.dev/docs/hooks/types/) but not in the v1 schema list, so test it. The guard script returned the expected exit code in 20 of 20 cases; the other scripts exit 0 without a `package.json`. No hook has run inside Kiro. |
| Custom agent `a11y-reviewer` | Present, unverified | Field names match the docs' example (`name`, `description`, `tools`, `resources`, `prompt`); the tool names `read` and `grep` are not confirmed. |
| `mcp.json` (Playwright MCP) | Present, unverified | Never started. |
| `.github/workflows/gate.yml` | Present, not operational | Eight jobs call npm scripts that do not exist, and `npm ci` needs a lockfile. It cannot go green yet. |
| README, KIRO\_USAGE, DEMO\_SCRIPT, MANUAL\_A11Y\_CHECK, KNOWN\_ISSUES | Templates | 59 placeholders (`TODO(you)`, `TODO(observed)`, name fields) that only real work can fill. |
| Application, audit engine, lenses, exorcism, UI | Missing | Specified in specs 01 to 04. |
| CLI, baseline, unit, property, integration and E2E tests | Missing | Specified in specs 01 to 05. `baseline/demos.json` must be generated from real audits. |
| Demo pages, deployment, live URL | Missing | Specified; no Pages configuration beyond the workflow. |
| **Landing page, routing, branding** | **Missing, and not specified** | The pack has a first-run screen, not a landing page. This is a gap against your new requirement and needs its own spec (sections G and N). |
| Self-audit, parity test, golden demo audit | Specified, not implemented | Depend on the app and the CLI existing. |

Tested and verified so far: the consistency script, the guard script, and the exit behavior of the hook scripts. Everything else is an intention.

## C. Eligibility and submission risks

Nothing in the rules blocks you, but three things can still disqualify the entry: thin evidence of Kiro use, undisclosed pre-existing work, and a live URL that dies before judging ends (Jan 29). Facts below were read from the [official rules](https://kiroween.devpost.com/rules) and the [event page](https://kiroween.devpost.com/) on 2026-11-27.

| Topic | What the rules say | Your status |
| --- | --- | --- |
| Submission window | Oct 30, 9:00 am to Dec 4, 2:00 pm PT. "No extensions will be granted." | Deadline is Sat Dec 5, 05:00 WIB. Internal target: submit Fri Dec 4, noon WIB. |
| Kiro credits | Request due Dec 1, 12:00 pm PT; redeem by Dec 4; credits expire Dec 31. Credits "may be provided"; a wrong Kiro or AWS ID "may not be approved". | Due Wed Dec 2, 03:00 WIB. I cannot see whether you sent the request: confirm it. |
| Judging period | Dec 16, 2026 to Jan 29, 2027; winners around Feb 3. | The live URL must stay free and working until Jan 29. |
| Who may enter | At least the age of majority where you reside; teams up to 3. Excluded "including, but not limited to": Quebec, Argentina, Brazil, Italy, Philippines, Russia, Cuba, Iran, North Korea, Syria, Belarus, Crimea, DNR, LNR, UAE and OFAC-sanctioned countries. | Indonesia is not listed. Students may enter. |
| New work only | "Projects must be newly created by the Entrant after the start of the Hackathon Submission Period." Standard frameworks, libraries and templates are allowed; "you must disclose any other pre-existing code or work". | Fine if nothing predates Oct 30. README has a Disclosure section, still TODO. |
| Kiro use | Built "using Kiro (IDE, CLI, Web, and/or Kiro Crew)". "Insufficient use of Kiro will result in disqualification at the Judges' sole discretion." "Judges must understand how effectively you used Kiro." | The biggest risk. See risk 1. |
| Repository | Public GitHub (not GitLab or Bitbucket); license file detectable in the About section; `/.kiro` at the root; never in `.gitignore`. | No repo yet. The pack's `.gitignore` does not ignore `.kiro` (checked). LICENSE still has a name placeholder. |
| Demo video | Under 3 minutes, public on YouTube, "the Project functioning on the device for which it was built", no third-party trademarks or copyrighted music. | Not made. |
| Testing access | Working URL, free to test until judging ends; failure to provide access "may result in disqualification". | Not deployed. |
| Language | Non-English material needs an English translation. | Keep everything in English. |

### Risks, ranked

1. **Kiro-use evidence (high).** The five specs were drafted in a Claude chat, not in Kiro. The rules say nothing about other AI tools (I searched the text for it), but "insufficient use" is judged at sole discretion. Fix: review and edit the specs inside Kiro first, execute every task in Kiro, commit per task, keep screenshots of Kiro sessions, and say plainly in the README and `docs/KIRO_USAGE.md` how the specs were made. Do not paste application code written outside Kiro into the repo.
2. **Credits and plan access (high).** Credits are discretionary, and Kiro Web needs a paid plan (see section I). Plan the work so it still finishes on the Free tier's 50 credits plus whatever the hackathon grants.
3. **Pre-existing work (medium).** Anything from earlier projects, templates or purchased assets must be listed in the README. When in doubt, disclose.
4. **URL longevity (medium).** Keep the GitHub Pages site up until at least Jan 29, and do not rename the repository after submitting, because that changes the URL.
5. **Age of majority (low, check once).** The rule uses the age where you reside. Indonesian statutes are commonly cited with both 18 and 21 (not verified in this audit). If there is any doubt, ask Devpost support now, not after the deadline.
6. **Student prize (medium).** "All members of a submitting team must be students"; proof of enrollment may be requested, and late proof can lead to disqualification from consideration. The prize table lists a 1-year Kiro Pro Max subscription and $1,500 in one row; the rules do not clearly say both are awarded, so do not plan around both.
7. **Third-party licenses (low).** axe-core is MPL-2.0 (check the license file at install and keep it unmodified); any font must be self-hosted with its license; choose an icon set whose license you have read (section H); no copyrighted music or stock art in the video.
8. **Bonus prizes are competitive, not guaranteed.** Social Blitz has 5 winners, Bonus Blog up to 100, and Best Demo is limited to the top 10% by overall score. The Social Blitz post must start with `#KiroweenHackathon26`; the blog must say it was written for Kiroween 2026 and sit on a third-party platform.
9. **Stage One theme fit (low).** Costume Contest asks for a "haunting user interface that's polished and unforgettable", with spooky elements that serve the app's function. The ghost-as-violation concept fits; decorative-only horror would not.

Judging may include "automated AI-driven analysis" next to human judges, so keep the README and write-up plain, structured and checkable.

## D. Five-category judging assessment

These are my estimates, not official results. The rules give 10 points per criterion, equally weighted, and say judging may combine experts, peers and automated analysis. "Today" scores only what exists as evidence: no app, so it is mostly paper. "If shipped" assumes the MVP in section E1 is built, deployed and filmed well.

| Criterion | Today | If shipped | Evidence | Levers that move it |
| --- | --- | --- | --- | --- |
| Potential Impact | 5 | 6-7 | Real audience (developers, accessibility teams), but the space is crowded (axe DevTools, Lighthouse, WAVE). A paste-or-upload auditor is narrower than a live-URL one. | The CLI gate with a ratchet baseline gives it a workflow; honest limits in the UI; a clear before/after proof. |
| Technological Implementation | 4 | 7-8 | Spec depth is unusual: sandbox with CSP and nonce, deterministic recipes, property-based testing, parity of CLI and app, staged CI. All of it is unproven until built. | The sandbox spike (E2), property tests that find a real bug, green pipeline, self-audit report. Cut breadth, keep depth. |
| Design | 3 | 7-9 | A design system exists on paper; no screen exists. The category itself rewards a "polished and unforgettable" haunting UI, so this criterion carries extra weight for you. | One coherent art direction (section H), a distinctive logo, a landing page that is also accessible, redundant impact encoding. |
| Innovation / Idea | 5 | 5-6 | Ghost-as-violation is a fresh skin, but accessibility auditing is not new. The differentiators are lenses plus verified Exorcism plus the CI ratchet. | Make the lens-to-ghost link visible (what a lens reveals), and demonstrate verification, not just detection. |
| Presentation | 2 | 6-8 | No video, README or live URL yet. Best Demo is decided from this score, within the top 10% overall. | Landing page as first impression, a tight 2:45 video with voiceover, a README that answers the five questions in 30 seconds. |

Totals: roughly 19 of 50 today, and a plausible 31 to 38 if shipped. I cannot calibrate against other entries, which are not visible. The honest read: Technological Implementation and Design are where this entry can win, Innovation is the weak criterion, and Presentation is the cheapest to improve. Since each criterion carries equal weight, a flawless video with a modest app scores better than a strong app nobody can understand in a minute.

## E. Prioritized engineering risks

Fifteen risks; three are P0. P0 can sink the submission, P1 breaks a core promise, P2 costs quality or time, P3 is polish. Each entry gives the failure, the fix, the spec it touches, an acceptance test and how to verify it. These are my assessments from reading the specs, not observed failures: nothing has been built.

### P0

**E1. The scope exceeds the calendar.** *Failure:* 200 acceptance criteria, 66 properties and 57 tasks, plus a landing page and a new design system, in about 7 working days, solo. On Dec 3 you have a half-built lens, no video and a red pipeline. The judges' own advice was one complete solution, simple scope, no "150 features". *Fix:* freeze an MVP now. Keep: sanitizer, sandboxed audit, ghosts, level, Ledger, markers, low-vision and color-vision lenses, three auto recipes (contrast, viewport, tabindex) plus assisted alt text, undo and redo, re-audit diff, three demos, CLI with `--fail-on` and baseline, staged CI, self-audit, one landing page. Move flashlight and keyboard-candle lenses to the first stretch slot, and cut the other stretch items. Reduce the 66 properties to the roughly 25 that guard security and correctness (sanitizer 1-3, srcdoc 4, ghost ids 5-6, level 10-11, report round trip 13, color math, exorcism safety, gate monotonicity and ratchet, marker layout). *Spec:* all `tasks.md` files. *Accept:* by Tue Dec 1, 22:00 WIB one demo page goes audit, ghost, lens, auto exorcism, re-audit on the live URL. *Verify:* you run it in a private window; CI is green.

**E2. The sandbox pipeline is unproven.** *Failure:* the whole product rests on `srcdoc` + `sandbox="allow-scripts"` + nonce CSP + a runner posting axe results from an opaque origin. If any link fails (axe blocked by the CSP, zero-size frame giving empty rects, message dropped) every later feature is blocked, and you find out on day 3. *Fix:* a 2-hour spike first: hostile fixture in, ghosts out, nothing else. *Spec:* 01 tasks 6-9. *Accept:* a page with `<script>`, `onerror`, `javascript:` links and a `<meta refresh>` is audited, the app's storage and DOM stay untouched, and ghosts arrive with rects. *Verify:* Playwright test with that fixture, run in CI.

**E3. Evidence of Kiro use is the disqualification lever.** *Failure:* specs written in a Claude chat, code pasted from elsewhere, a single big commit: "insufficient use of Kiro" is decided at the judges' sole discretion. *Fix:* review the specs in Kiro first, execute tasks in Kiro, commit per task with the spec reference, screenshot sessions as you go, disclose the spec origin. *Spec:* `docs/KIRO_USAGE.md`, README Disclosure. *Accept:* at least 15 task commits whose messages cite a requirement; the write-up cites real episodes. *Verify:* `git log --oneline` read by someone else.

### P1

**E4. CLI parity depends on jsdom.** *Failure:* the CLI sanitizes with jsdom and the app with Chrome's `DOMParser`; serialization differs on odd markup, so ghost ids diverge and the parity test passes only on the three demos. *Fix:* drop jsdom. Bundle `src/core` with esbuild into one script, inject it into the Playwright page and call the same `sanitizeHtml` with the browser's `DOMParser`. Fewer dependencies, one engine. *Spec:* 05 requirement 1.3, `cli/audit.ts`. *Accept:* the parity test also passes on a fixture with `<template>`, SVG and unclosed tags. *Verify:* Playwright parity test.

**E5. An app-level CSP would silently break the audit.** *Failure:* `about:srcdoc` frames inherit the parent's CSP, so a strict `script-src` added to the app (a natural hardening step Kiro may suggest) blocks the nonce-carrying runner, and every audit times out. I expect this from the CSP spec but have not tested it. *Fix:* record the rule in `tech.md`: no app-level `script-src` restriction without re-running the sandbox test. *Spec:* 01 requirement 2, `tech.md`. *Accept:* the sandbox test stays green after any header or meta change. *Verify:* run it in the spike.

**E6. Landing page plus app on GitHub Pages.** *Failure:* a client-side router makes deep links such as `/app` return 404 on Pages. *Fix:* two Vite entry points, `index.html` (landing) and `app/index.html` (tool), no router library, shared tokens. Real page loads also reset focus and titles for screen readers. *Spec:* new spec 06 (section G), `vite.config.ts`. *Accept:* both URLs load directly and by refresh on the deployed site. *Verify:* Playwright against `vite preview` with the production base path.

**E7. The font plan contradicts two requirements.** *Failure:* spec 04 requires system fonts only and no external request; the new direction wants Newsreader and Geist. Loading from a CDN breaks the privacy test; ignoring the conflict breaks the spec. *Fix:* self-host via `@fontsource` packages, update requirement 5.5 and `design-system.md` together, keep WOFF2 under about 150 KB total, `font-display: swap`. *Spec:* 04 R5.5, R10.1. *Accept:* the privacy test passes with zero cross-origin requests. *Verify:* Playwright request log.

### P2

**E8. Selectors can drift in `<head>`.** The CSP `<meta>` is inserted as the first child of `<head>`, which shifts `nth-child` selectors for head elements, while Exorcism resolves selectors in the parent's parse. *Fix:* resolve selectors against the same document that was audited, or downgrade non-unique head selectors to manual. *Spec:* 01 design (`buildSrcdoc`), 03 R1. *Accept:* a `meta-viewport` ghost is fixed on a page whose head has several metas. *Verify:* unit test plus the viewport demo.

**E9. Undo exists, redo does not, and there is no pre-apply preview.** Your journey lists undo and redo and confirmations; spec 03 has "Undo last" and "Reset" only, and shows the diff after applying. *Fix:* history with an index (cheap) and a before/after preview on assisted and contrast fixes. *Spec:* 03 R5, R7. *Accept:* undo, redo, undo restores the same source byte for byte. *Verify:* property test on the history.

**E10. Baseline ids churn on real sites.** Ghost id is rule plus selector, so inserting a sibling renames `nth-child` selectors and shows old ghosts as new. Fine for static demos, noisy elsewhere. *Fix:* keep ids, state the limit in the README, use `--exact` only for demos. *Spec:* 05 R3. *Accept:* README documents it. *Verify:* review.

**E11. Lens rendering differs by browser.** SVG `feColorMatrix` filters on an iframe behave differently in Safari. *Fix:* declare supported browsers (current Chrome, Edge, Firefox; Safari best effort), say so in the UI, test Chromium and Firefox. *Spec:* 02 R3. *Accept:* simulated swatch colors match the TypeScript math within a tolerance in both engines. *Verify:* Playwright pixel sample.

**E12. Hook configuration has three weak spots.** `verify-on-stop` runs lint, typecheck and all tests after every agent turn (up to 300 s); file-save hooks fire for the agent's saves, not your manual ones; `PermissionRequest` is documented but absent from the v1 schema page. *Fix:* run the full suite on the post-task trigger, keep only lint and typecheck on stop, and test the guard once. *Spec:* `.kiro/hooks`. *Accept:* a recorded hook run. *Verify:* in Kiro.

**E13. The custom agent lists a tool selector the docs do not name.** `tools: ["read", "grep"]`: the docs list `read`, `write`, `shell`, `web`, `subagent` and do not mention `grep`. *Fix:* `["read"]` plus `permissions` rules that deny write and shell. Also keep resources under the 100,000-character limit. *Spec:* `.kiro/agents/a11y-reviewer.json`. *Accept:* the agent loads and cannot edit. *Verify:* ask it to edit a file.

**E14. The sanitizer's coverage of SVG tricks is untested.** SMIL (`<animate attributeName="href">`) is not on the removal list. CSP and the sandbox contain it, so this is defense in depth. *Fix:* add the vector to the hostile fixture and decide whether to strip it. *Accept:* fixture stays inert. *Verify:* Playwright.

### P3

**E15. Performance and limits.** A 512 KB page with a 10 s timeout may time out on slow laptops, and the undo stack keeps whole strings. *Fix:* cap history at 50, show progress, allow cancel, and say what the limits are. *Verify:* audit a generated 500 KB page and watch the clock.

On the CI chain: the strict serial order is a good story but slower than needed. Run lint, typecheck and unit tests in parallel, then build, then E2E, then self-audit and demo-audit in parallel, then deploy. It still reads as a staged pipeline and saves several minutes per push (section K).

## F. Aura and Awwwards reference research

**I could not inspect any Aura component or any Awwwards site visually, so I cannot honestly shortlist three references.** Both sites render their galleries in the browser; the fetch tool returned page metadata, not content. A real browser session is not available on your current plan, so the limitation stands until you supply screenshots. I did not invent references, names or observations.

| Reference | What I could read | Status |
| --- | --- | --- |
| [Aura components gallery](https://www.aura.build/browse/components?order=popular&time=month&page=1) (your URL) | Only the head metadata: title "Aura – AI Website Builder". The list is client-rendered. | Not inspected (0 of 12) |
| Aura design-system pages: [process-orchestration-hero](https://aura.build/design-systems/process-orchestration-hero), [atelier-veda-spatial-mechanics](https://aura.build/design-systems/atelier-veda-spatial-mechanics), [aura-smart-ai-assistant](https://aura.build/design-systems/aura-smart-ai-assistant) | Head metadata only: no fonts, colors or tokens. | Not inspected |
| [Awwwards home](https://www.awwwards.com/) (your URL) | Sections for nominees, directory and market; no featured sites. | Not inspected |
| [Awwwards typography winners](https://www.awwwards.com/inspiration_search/winner_category_typography/?page=1) | Five entries with studio and badge text: Exat typeface (Studio Size), Seasoned (Koto), Mat Voyce (Uncommon), Stripe BFCM Machine (Devin Jacoviello), Lifeworld by Olafur Eliasson (WeTransfer). All carry Typography Honors, a Developer Award and a Site of the Day date in 2024-2025. No screenshots, no URLs. | Metadata only |
| Awwwards Sites of the Day, page 2 | Fetch blocked: the site's robots rules could not be read. I did not work around it. | Not read |

One usable fact: the Aura pages set the viewport to `maximum-scale=1, user-scalable=no`, which blocks zoom. An accessibility product must never copy that. The Awwwards metadata supports only a weak inference: typographic craft and developer finish are what that list rewards, which fits the direction below.

### The direction, decided from the product, not from the galleries

**Midnight Crypt, editorial edition.** Keep the existing dark ink palette and ectoplasm green. Add a serif display face for headlines, a clean sans for the interface, hairline-framed grid sections with 01 / 02 / 03 numerals, and one accent. The landing page is editorial and large-typed; the app is dense, flat and bordered. Reasons: the Costume Contest rewards a haunting but polished interface; a type-led identity is cheap to build, robust on small screens and easy to keep accessible; and it avoids the generic dark-SaaS look without needing image assets or heavy animation. Section H gives the exact tokens.

### What would make this a real reference study

Spend 20 minutes in your own browser: open the Aura gallery, pick up to six components that match the briefs below, screenshot each (desktop and a phone-width view if possible), and send them. I will then answer the eight questions you listed (what is good, which patterns to use, what not to copy, which surface, accessibility, responsive behavior, complexity, schedule fit) for each, and confirm or change the direction. Nothing else in this plan waits for it.

1. A hero with a very large serif headline over a dark ground, small monospace metadata, one call to action.
2. A product-preview frame: a bordered window with annotations or a side panel ("preview plus meta").
3. A framed grid or 01 / 02 / 03 process section with hairline dividers.

Reject on sight: glass blur behind text, scroll-jacking, cursor-following effects, text over busy imagery, and any component that needs more than CSS and a few lines of script.

## G. Landing page strategy

**Build one landing page of five sections, time-boxed to a single day, whose hero and preview show real results rather than pictures of results.** The structure you proposed has an interactive preview, a features section and a how-it-works section that would repeat each other, so I merged them. A judge who spends 30 seconds should leave knowing what it does, seeing it work, and holding a button that opens the real tool.

**Positioning.** *See accessibility bugs the way people hit them, fix the safe ones, prove it.* Headline (serif, large): "Every accessibility bug is a ghost." Support line: "Paste a page. Each violation haunts the element that causes it. Put on a lens to feel the problem, exorcise the safe fixes, and re-audit to prove it. Runs in your browser; your HTML never leaves it." Final wording is yours to edit; keep one claim per sentence and no superlatives.

| # | Section | What it shows | Real or recorded |
| --- | --- | --- | --- |
| 01 | Hero | Headline, support line, primary CTA "Launch Ghost Hunt", secondary "See how it works". Visual: the Cursed Bakery demo with real ghost markers. | Markers come from a committed audit snapshot of the real demo, labeled as such |
| 02 | Hunt, investigate, exorcise | A bordered preview with three numbered steps: click a ghost to see its Ledger row; toggle a lens on it; view the real fix diff and the recorded re-audit result. | Lens toggles are live (CSS and SVG filters). Diff and re-audit are recorded from a real run and labeled "recorded" |
| 03 | Lenses | Four swatches of the same sample under each lens, with the one-line explanation of what it simulates. | Live |
| 04 | Built to be checked | Stack, the sandbox model as one small diagram, the CI pipeline stages, links to the repo, the self-audit report, the license and the axe-core credit. | Facts only; test counts appear only once CI produces them |
| 05 | Final CTA and footer | Same primary CTA; repository, documentation, about, licenses. | n/a |

**Primary CTA** always goes to `/app/` (the tool), where the first-run state offers "Haunt the Cursed Bakery" in one click. If spec 04's deep links ship, the CTA becomes `/app/#demo=cursed-bakery` and the audit starts on arrival. Secondary CTAs only scroll.

**Product preview approach.** The preview imports the same marker, Ledger-row and diff components as the app and reads one committed JSON snapshot produced by the CLI's demo audit. That keeps it honest (same code, real data), cheap (no axe on the landing page, so the page stays light), and consistent (a change in the app changes the preview). Do not fake a live audit with a timer.

**Do not invent** testimonials, logos, user counts, awards or benchmarks, and do not add pricing or "trusted by". The credibility section uses verifiable facts only.

**Branding.** One distinctive, scalable SVG mark: a ghost silhouette whose hem is a dashed outline, drawn as a single path in one color so it works at 16 px as a favicon and at 200 px in the hero; wordmark in the serif display face. Decorative next to the wordmark (`aria-hidden`), named when alone. The ten species glyphs in the app stay custom SVG, separate from the icon family.

**Responsive strategy.** Mobile-first single column. Hero headline scales with `clamp(2.5rem, 7vw, 5.5rem)`; the preview stacks (steps above, panel below); the framed grid collapses to one column with hairlines kept; no horizontal scroll at 320 CSS px; targets at least 44 px; text readable at 200% zoom.

**Relationship to the app.** Two Vite entry points, no router library: `index.html` (landing) and `app/index.html` (tool). They share `tokens.css`, `fonts.css`, the logo and the glyph sprite. The landing adds `landing.css` (editorial scale, framed grid, in-view reveals); the app keeps its dense, flat styles. Budgets to aim for, to be measured not assumed: landing under 150 KB gzipped JavaScript, no axe-core on first load, fonts under about 150 KB.

**Quality gates for the landing page.** The CI self-audit also scans `/` with axe; keyboard-only walkthrough of every control; reduced motion shows the final state immediately; forced-colors keeps the framing visible; reflow at 320 px; one `<h1>`; skip link; the viewport meta never disables zoom.

**How it helps with judging.** Presentation: a first impression and a 30-second explanation before the video plays. Design: the editorial craft is visible without opening the tool. Impact: it names the audience and the workflow. Technological credibility: the sandbox and pipeline are shown, not claimed. The risk is time. Rule: no landing polish until the vertical slice of the app works (Tue Dec 1), but the tokens, fonts and logo are decided now so the two surfaces look like one product.

## H. Design-system proposal (not applied)

**Keep every Midnight Crypt color, and add a typographic and structural layer on top.** The existing palette is already verified (I recomputed the WCAG ratios for this report and they match the table in `design-system.md`). What it lacks is a type system, a muted text step, hairlines, a semantic layer, the landing's section rhythm and an icon rule. This proposal changes only `.kiro/steering/design-system.md` and the one spec line that conflicts with it. No `DESIGN.md` is created. In Phase 0 nothing is edited; Prompt 0 in section N edits these files, and Prompt 4 puts the tokens, fonts and icons into code.

**Direction: "Midnight Crypt, editorial edition."** Serif display type, a quiet grotesque for the interface, monospace for evidence, hairline frames instead of shadows, color reserved for meaning. I could not open Aura or Awwwards (section F), so the table below evaluates the option categories in your brief against this product's constraints. It is my decision, not a record of Aura presets.

| Aura category | Pick | Why | Rejected |
| --- | --- | --- | --- |
| Font pairing | Newsreader (display) + Geist (interface) + Geist Mono (evidence) | Serif gives the hero a voice; sans keeps a dense Ledger readable; mono suits selectors, rule ids and diffs | All-sans geometric (looks like every dev tool); horror display faces (hurt legibility, cliché) |
| Color direction | Keep Midnight Crypt, green for action, violet for secondary | Already contrast-verified, meaning-first | Light "paper" mode (a second contrast matrix to maintain); neon gradients (decoration without meaning) |
| Design mode | Dark only, `color-scheme: dark` | Matches spec 04 R5.1; less to verify | Auto light/dark |
| Spacing | 4 px base scale; app dense; landing sections 96 px apart | Two densities from one scale | Fluid-everything spacing |
| Radius | 6 px for controls, 12 px for panels, 0 for the framed grid | The sharp grid is the editorial signature | Pill buttons everywhere |
| Elevation | Surface steps plus 1 px hairlines; one popover shadow | Shadows vanish on dark and in forced colors | Glassmorphism, glow stacks |
| Motion | Fog drift, marker bob, meter fill, one in-view reveal | Restrained; each has a reduced-motion state | Scroll-jacking, parallax, cursor effects |
| Sections | The five from section G | Fits one day of work | Long scrolling marketing page |
| Polish | Hairline frames; mono numerals in the meter; one consistent focus ring; `::selection` in violet | Cheap, visible, accessible | Custom scrollbars, hover-only effects |
| Icons | Lucide for UI, custom SVG sprite for the ten species | See below | Solar (CC BY 4.0 needs attribution); emoji (inconsistent, unlabeled) |

### Typography

| Role | Family | Size and weight | Notes |
| --- | --- | --- | --- |
| Landing display | Newsreader | `clamp(2.5rem, 7vw, 5.5rem)`, 400, line-height 1.02, letter-spacing -0.02em | No text glow here |
| Page title (app) | Newsreader | 2rem, 500 | Glow allowed on this heading only, blur 8 px or less (existing rule) |
| Section heading | Newsreader | 1.5rem, 500 |  |
| Subheading, ghost title | Geist | 1.125rem, 600 |  |
| Body | Geist | 1rem, 400, line-height 1.6 | Nothing below 14 px |
| Small, captions | Geist | 0.875rem, 400, `--fg-2` | 14 px is the floor |
| Evidence | Geist Mono | 0.875rem | Selectors, rule ids, diffs; the Haunting Level number also uses it so digits do not jump |

Fallback stacks stay the current system stacks, so a failed font load looks the same as today. Use `font-display: swap`, the Latin subset only, and preload only the display font file used above the fold. Budget to aim for: about 150 KB of fonts in total, to be measured; drop the italic if it is over. Confirm each package's license text when installing (my expectation is the SIL Open Font License, not yet read from the packages) and keep the notice in the repository.

### Tokens (additions and a semantic layer)

Existing tokens are unchanged. The new primitives:

```css
:root {
  --fg-2: #8F89A8;            /* muted text: captions, placeholders */
  --line: #2E2A44;            /* decorative hairline only, never the only boundary of a control */
  --line-strong: #6B6590;     /* control borders, marker outlines, unselected radios */
  --accent-hover: #A5FFCB;    /* hover for filled accent controls */
  --radius-sm: 6px;           /* --radius stays 12px */
  --space-12: 48px; --space-16: 64px; --space-24: 96px;
  --dur-fast: 120ms; --dur-base: 200ms; --dur-reveal: 500ms;
  --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
  --shadow-pop: 0 8px 24px rgb(0 0 0 / 0.45);   /* popovers and marker labels only */
  --font-display: "Newsreader Variable", ui-serif, Georgia, "Times New Roman", serif;
  --font-ui: "Geist Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-mono: "Geist Mono Variable", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
```

Contrast of the new text and boundary tokens, computed here on 27 Nov with the WCAG formula and to be re-verified by the token test:

| Token | on bg-0 | on bg-1 | on bg-2 | Rule it must meet |
| --- | --- | --- | --- | --- |
| `--fg-2` `#8F89A8` | 5.92 | 5.56 | 5.04 | 4.5 for text: passes |
| `--line-strong` `#6B6590` | 3.65 | 3.42 | 3.11 | 3.0 for UI boundaries: passes |
| `--accent-hover` `#A5FFCB` | 16.66 | n/a | n/a | Dark text on it, 16.66: passes |
| `--line` `#2E2A44` | 1.44 | 1.35 | 1.22 | Decorative only, exempt; must never be the only edge of a control |

Semantic roles, which components use so a re-skin touches one block: `--surface-page` (bg-0), `--surface-panel` (bg-1), `--surface-raised` (bg-2), `--text-primary` (fg-0), `--text-secondary` (fg-1), `--text-muted` (fg-2), `--border-decor` (line), `--border-control` (line-strong), `--action-bg` (accent), `--action-bg-hover` (accent-hover), `--action-fg` (bg-0), `--link` (accent), `--highlight` (accent-2), `--focus-ring` (focus), and `--impact-*` unchanged. Components never reference raw hex values or the primitive names directly, and Property 10's pair list is written against the semantic names.

### Spacing, radius, elevation

- **Spacing:** the existing 4, 8, 12, 16, 24, 32 plus 48, 64, 96. App panels use 16 to 24; landing sections use 96 vertically on desktop and 64 on mobile.
- **Radius:** 6 px on buttons, inputs and chips; 12 px on panels and the preview frame; 0 on the framed grid cells. The meter track is the only pill.
- **Elevation:** three levels only, page, panel, raised, separated by the surface step and a 1 px `--line`. `--shadow-pop` is used on hover labels. Under `forced-colors` every shadow becomes a real border.

### Motion

Animate only `transform` and `opacity`, at most three animated layers at once, nothing flashing more than three times a second (existing rules). New: UI transitions use `--dur-fast` or `--dur-base` with `--ease-out`; the landing's one in-view reveal moves 8 px and fades once over `--dur-reveal` and never repeats; the Haunting meter keeps `--dur-meter`. Under `prefers-reduced-motion: reduce` and `html[data-motion="reduced"]` everything non-essential stops and reveals show their final state at once. No parallax, no scroll-jacking, no cursor-following effects.

### Icons

Lucide icons imported one by one (tree-shaken), stroke 1.5, 20 px, `currentColor`. An icon next to a text label is `aria-hidden`; an icon-only button has an accessible name and a 44 px target. Species glyphs stay the custom 32 by 32 sprite from the current file and are never mixed with Lucide in one row. License: Lucide is ISC as far as I know; confirm in the package and keep the notice.

### Breakpoints and layout

Mobile-first. Media queries use literal values (custom properties cannot be used inside them): 480 px (large phone), 768 px (tablet), 1024 px (the existing side-by-side threshold), 1280 px (wide). Landing content is capped at 1200 px; the app is fluid up to 1600 px. The three regions of the app stack in the order Séance Table, Haunted Page, Ledger below 1024 px.

### Components and states

- Every interactive component defines default, hover, `:focus-visible`, active, disabled and, where it applies, selected, pressed and error. Hover never carries meaning alone.
- Focus is the existing 3 px `--focus-ring` outline with 3 px offset everywhere, including inside framed cells (no `overflow: hidden` on an ancestor that would clip it).
- Buttons: primary is filled `--action-bg` with `--action-fg` text; secondary is transparent with a `--border-control` edge; destructive is never green. Disabled controls keep their text at 4.5:1 or are `aria-disabled` and explain why.
- Selected and pressed states change a shape cue (a check glyph, a thicker edge), not only a color.
- Ghost markers keep the impact encoding of the current file; selection adds a white outer ring and shows the label.
- Forms: visible label, helper text in `--text-muted`, error text beside the control with a glyph and the next step.

### Accessibility of the design system itself

Every text and background pair is listed in the Property 10 test; adding a token without a pair fails review. Impact color is never the only signal. Targets are 44 px for primary controls and at least 24 px for anything interactive. The landing and the app both pass the self-audit in section K. `color-scheme: dark` is set so native controls match.

### What changes when this is applied (Prompt 0 in section N)

| File | Change |
| --- | --- |
| `.kiro/steering/design-system.md` | Replace the Typography section; add the new primitives, the semantic layer, motion tokens, the Icons section and a Landing section |
| `.kiro/specs/04-haunted-ui/requirements.md`, R5.5 | Change "system font stacks only and no external font" to "self-hosted, same-origin fonts only, with system fallbacks; no third-party origin". R10.1 (same-origin requests only) already allows this and the e2e request recorder keeps enforcing it |
| `.kiro/specs/04-haunted-ui/tasks.md` | Add a task for font and icon setup; extend the token contrast test with the new pairs |
| `.kiro/steering/tech.md` and `structure.md` | Add the font and icon packages and the landing folder |
| New `.kiro/specs/06-landing-page/` | Requirements, design and tasks for section G, written by Kiro in Prompt 0 |

Risk if skipped: the fonts and the landing would be added by hand-edits that contradict a spec, which a judge reading `.kiro` would notice as the specs and the code disagreeing.

## I. Kiro workflow

**Run the build in Kiro IDE, and use every other surface only where it produces a real, recordable result.** "Insufficient use of Kiro" is a disqualification at the judges' sole discretion, so the proof is a commit history where each task commit follows a Kiro task, plus evidence captured at the moment it happens. Claude stays outside the build: it reviews diffs and specs you paste in, drafts prompts and wording, and writes no application code that replaces Kiro's work. Your README already has to disclose that the specs were first drafted in a chat with Claude; keep that sentence.

Kiro facts below were read from the official docs on 26 to 27 Nov (see section S). Anything marked *test it* is not confirmed by the docs and must be tried once before you rely on it.

| Surface | Use it? What it is responsible for, and when | Steps | Files touched and output | Verification and Devpost evidence |
| --- | --- | --- | --- | --- |
| **Kiro IDE** | **Yes, primary.** All spec execution, all code, hooks, steering. From Prompt 0 to the end | Open the repo; confirm five specs appear in the panel; run one task per session; read the diff; run `npm run verify`; commit with the spec reference | Everything under `src/`, `cli/`, `tests/`, plus `.kiro/specs/*/tasks.md` checkboxes. Output: one commit per task | `npm run verify` green before each commit. Evidence: screenshot of the task list with checkmarks at three points in time; `git log` showing task-sized commits; a screenshot of a hook firing |
| **Kiro CLI** | **Yes, small.** A second view on the same repo from the terminal: run the reviewer agent on a branch and one bounded refactor. Day 3 to 4 | `kiro-cli chat` with `--agent a11y-reviewer` for a read-only review of a diff. Headless flags (`--no-interactive`, `--trust-tools`) exist, but headless use needs an API key on paid plans, so treat CI use as optional | Writes `docs/reviews/<date>-<topic>.md` (review text only). No source edits from the reviewer | Output file saved and committed. Evidence: terminal screenshot with the date; a sentence in `KIRO_USAGE.md` on what was easier or harder than the IDE |
| **Kiro Web** | **Only if your plan includes it** (the docs list it for Pro and above; check your account and the credit grant). One bounded task from the browser, such as adding tests for one module, on its own branch. Day 4 at the earliest | Start the task from the repo; review the proposed pull request as you would any other; Web does not merge on its own | A PR with a clear scope; nothing on main until you review it | Merge only after CI is green. Evidence: the PR link and a screenshot. If your plan lacks it, write "not used: plan" in `KIRO_USAGE.md` and describe the difference from the docs instead, labeled as documentation, not experience |
| **Kiro Crew** | **No.** The docs describe it as a local, open-source personal agent, outside what this build needs | None | None | Say "not used" in `KIRO_USAGE.md` with the reason. The template already allows "not used" for Crew |
| **Specs** | **Yes, the backbone.** Requirements, design and tasks per feature. Prompt 0 reconciles them; later prompts execute them. Spec 06 is new (landing page) | Review in Kiro first; accept or reject each proposed change and write down why; then execute tasks in order | `.kiro/specs/01` to `06`. Output: updated specs plus a short change log in `docs/SPEC_CHANGES.md` | Run `scripts/check-specs.mjs` after the edit (numbering, requirement references, property links), a small script Kiro writes in Prompt 0. Evidence: the change log, the accepted and rejected suggestions |
| **Steering** | **Yes.** Already written: `product`, `tech`, `structure` (always), `design-system` and `testing` (file match), `axe-rules-cheatsheet` (auto), `submission-checklist` (manual) | Edit `design-system.md` and `tech.md` in Prompt 0; keep files short because always-on steering costs context on every request | `.kiro/steering/*` | Evidence: one moment where steering changed output without being repeated (tokens used, `core` kept pure), and one where it was ignored or too heavy, noted when it happens |
| **Hooks** | **Yes, five exist.** Lint on UI save, tests on core save, verify on stop, a shell guard, and a disabled full self-audit. Turn each on only when the command it runs exists | Day 1: ask Kiro to run `rm -rf /tmp/x` and see whether the guard stops it. The guard uses `PermissionRequest`, which the hook-types page documents but the v1 schema list does not, so **test it**; if it does not block, switch to `PreToolUse`, which is documented to block on exit code 2 | `.kiro/hooks/*.json`, `scripts/hooks/*.sh`, a local log in `.ghost-hunt/` (not committed) | Evidence: a real log line or screenshot of a blocked command and of a failed lint on save. If a hook is noisy, tune its timeout and record the change |
| **Custom agent** | **Yes, one.** `a11y-reviewer`, read-only, run at checkpoints after Prompts 5, 8, 10 and 12 | Fix the tool list first: replace `["read","grep"]` with `["read"]` plus an explicit `permissions` block (see section E), then run it on a diff | `.kiro/agents/a11y-reviewer.json`; reviews in `docs/reviews/` | Evidence: one review that changed the code and one that was wrong or useless, both saved |
| **MCP** | **Yes, Playwright MCP** (already in `.kiro/settings/mcp.json`) for looking at the running app: focus order, clipped outlines, marker position. The stretch custom server is out unless Prompt 11 finishes early | Start the dev server; ask the agent to open the landing and the app at 375 and 1280 px and report what it sees | `.kiro/settings/mcp.json` only; screenshots to `docs/media/` | Evidence: a layout or focus bug it found, with the fix commit. Do not claim a bug it did not find |
| **Property-based testing** | **Yes.** More than 60 properties are written in the specs and implemented with fast-check through tasks. Try Kiro's own PBT support once if the IDE offers it (not verified), and compare | Implement each property in the task that owns it; keep a counterexample log | `tests/**`, `docs/PBT_LOG.md` | The best real counterexample (input, bug, fix) is the strongest paragraph for judges. Write only counterexamples that were actually found |
| **Powers** | **Try one, honestly.** Open the Powers list in the IDE on Day 2 and install one that fits (a browser or testing power); keep it only if it helps | Try it on a real task, then decide | Whatever it adds under `.kiro/` | Evidence: what it did, or "tried, did not help, because". Not using any is acceptable if stated |

**Evidence rules.** Capture a screenshot or log at the moment something happens, because rewriting from memory on Dec 3 produces claims you did not observe. Keep screenshots in `docs/media/kiro/` with the date in the file name. Every `TODO(observed)` in `docs/KIRO_USAGE.md` gets filled from that folder or is deleted; none is filled with a guess. Do not commit credentials, tokens or `.ghost-hunt/` logs.

**Vibe versus spec.** Do one bounded vibe task on purpose (for example the fog animation or microcopy polish, 30 minutes) and compare with a spec task on speed, rework and correctness. The comparison is half a page of the write-up and a judge-visible fact that you understand both modes.

**Commit discipline.** One branch per prompt, conventional commit messages referencing the spec and task (`feat(core): sandbox runner, spec 01 task 4`), no single "add everything" commit. This is what makes the process visible.

## J. Model, effort and credit routing

**Default to Auto, spend Opus 5.5 where a mistake is expensive to find later, and use Sonnet 5.5 as the working model for scoped code.** The numbers below were read from Kiro's own pages on 27 Nov (links in section S). Which models you can pick depends on your plan, and I do not know what plan the Kiroween credit grant will put you on, so check the model picker before relying on any row.

**Verified facts**

| Item | Value as documented | Source note |
| --- | --- | --- |
| Auto | 1.0x, the baseline; available on every plan including Free; Kiro says to "start with Auto for most work" | model-selection page |
| Claude Sonnet 5.5 | 1.3x, 1M context; Kiro: "fast, scoped coding, bug fixes, and review" | available-models, model-selection |
| Claude Opus 5.5 | 2.0x, 1M context; Kiro: "when you're stuck on a complex problem or need sustained multi-file work" | same |
| Claude Haiku 5.5 | 0.06x up to 100K tokens, **0.3x above 100K**; no effort control is listed for it | available-models, effort pages |
| GPT-5.6 Sol / Terra / Luna | 4.4x / 2.2x / 0.6x up to 272K tokens, doubled above 272K | available-models |
| Claude Fable 5.2 | 6x, **Enterprise only**, admin-enabled, experimental | available-models. Not available to you |
| Free plan | 50 credits; "Open-weight models and Claude Sonnet 4.5" only | pricing page |
| Pro / Pro+ / Pro Max / Power | $20 / $40 / $100 / $200 per month; 1,000 / 2,000 / 5,000 / 10,000 credits; add-on credits $0.04 each | pricing page |
| Credit expiry | Monthly credits do not roll over; add-on credits expire 12 months after purchase | pricing page |
| Effort levels | `low`, `medium`, `high`, `xhigh`, `max`; the picker shows only the levels the current model supports; Sonnet 5.5 and Opus 5 support effort (not every model supports all five); lower effort uses fewer credits | effort page |

**What I could not verify:** how many credits one prompt costs (it varies with the work), how large the Kiroween grant is, and whether it unlocks Pro-tier models. The effort page names Sonnet 5.5 and Opus 5 as supporting effort but does not name Opus 5.5, so the effort slider may be missing for Opus 5.5. If it is, leave Opus 5.5 at its default level and put the extra effort on Sonnet 5.5 or Opus 5 instead. Do not budget in absolute credits until you have measured (rule below).

**Routing table**

| Work | Model and effort | Why | Basis |
| --- | --- | --- | --- |
| Spec reconciliation and initial architecture (Prompt 0, Prompt 2) | Opus 5.5, `high` | One-off, multi-file, sustained reasoning; the cost is a few requests | Kiro guidance for Opus plus my judgment |
| Security review of the sandbox, sanitizer and postMessage handling (once, after Prompt 2) | Opus 5.5, `xhigh`, or `max` if the first pass is unconvinced | Effort page names security analysis as the use for `max`; a missed hole here is the worst bug in the project | Effort page |
| Normal implementation (a task that copies an existing pattern) | Auto | Cheapest sensible default | Kiro guidance |
| Complex implementation (sandbox runner, color math, exorcism engine, baseline ratchet) | Sonnet 5.5, `high`; escalate to Opus 5.5, `high`, after two failed verification runs | Scoped but subtle; escalate on evidence, not on feeling | My judgment |
| UI implementation and polish | Sonnet 5.5, `medium`, with the Playwright MCP loop | Many small visual iterations; speed matters more than depth | My judgment |
| Debugging | Sonnet 5.5, `high`; if two loops fail, Opus 5.5, `xhigh`; `max` only for deadlocks such as CSP or iframe behavior | Effort page: `max` for difficult debugging | Effort page |
| Writing tests and properties | Sonnet 5.5, `medium`; `high` for tricky generators | Pattern-heavy; properties need correct generators more than raw depth | My judgment |
| Docs, README, `KIRO_USAGE` skeleton edits | Haiku 5.5 or Auto, keep context under 100K tokens | Cheap; above 100K Haiku's multiplier is 5 times higher | available-models |
| Final review of the whole diff | Opus 5.5, `high`, plus the `a11y-reviewer` agent, plus my independent read of what you paste | A different pair of eyes at the end is worth more than more effort | My judgment |

Not used: GPT-5.6 models (higher multipliers with no need shown) and Fable (not available).

**Practical rule for raising or lowering effort**

1. Start one notch lower than your instinct. Medium is the default for scoped code.
2. Raise by one level only when the same task failed verification twice, or the task changes a security boundary or a cross-file invariant. Raise the model before you raise past `high`.
3. Lower to `low` or Auto for mechanical edits: renames, formatting, adding cases to an existing test pattern, copy changes.
4. `max` is for security analysis and genuine deadlocks, a handful of times in the whole project.
5. Keep context lean. Always-on steering files are paid for on every request, and Haiku and GPT models cost more past a context threshold.

**Measure early.** After Prompt 1 and again after Prompt 3, write down the credits each prompt consumed from Kiro's usage panel, with the model and effort used. Multiply by the remaining prompts. If you have spent more than a third of your budget before the vertical slice works (Tue Dec 1), drop the default to Auto and cut stretch items first. Credits that the grant gives you must be redeemed before Dec 4 per the form, and the request itself is due Dec 1 at 12:00 PT, which is Wed Dec 2 at 03:00 WIB. File it today.

**Where to set it.** In the IDE, the model button in the chat input opens the Model panel, and an Effort slider appears when the model supports it. It applies from your next message, and the model button's tooltip shows the current level. Effort controls appear only for local sessions. In the CLI, `/model` chooses and persists a level, `/effort <level>` changes it for the session, and `chat.modelDefaults` in `.kiro/settings/cli.json` sets per-model defaults. If you commit a workspace `cli.json`, keep secrets out of it.

## K. GitHub, CI and CD plan

**The existing `gate.yml` is a sound staged design but it is not operational and it is slower and looser than it needs to be.** I read all 185 lines. It cannot run today because the repository has no `package.json`, no lockfile and none of the scripts it calls, and `baseline/demos.json` does not exist. That is expected; the fix is ordering, not rewriting.

**Findings on `gate.yml`**

| # | Finding | Why it matters | Fix |
| --- | --- | --- | --- |
| 1 | Needs `package-lock.json` and scripts `lint`, `typecheck`, `test`, `build`, `test:e2e`, `audit:self`, `audit:demos` | The first push would show a red pipeline on an empty skeleton | Do not commit `.github/workflows/` in the first commit. Prompt 1 adds it together with `package.json` so the first run is on a real skeleton |
| 2 | Eight jobs strictly in series, each repeating `npm ci` | Slow feedback when you have about seven days and each push waits for a long chain (duration not measured; each job repeats checkout, Node setup and install) | Run `lint`, `typecheck`, `unit-and-property` and a new `repo-hygiene` in parallel, then `build`, then `e2e`, `self-audit` and `demo-audit` in parallel, then `deploy`. The graph still reads as a pipeline for the video |
| 3 | `e2e` and `self-audit` rebuild at base `/` while `deploy` rebuilds at `/<repo>/` | The artifact that was tested is not the artifact that ships; a wrong asset path shows up only in production | Build once with `VITE_BASE=/<repo>/`, upload as an artifact, test that, deploy that |
| 4 | No test of the live URL | The judging requirement is a working public URL | Add `smoke-live` after `deploy`: Playwright opens the Pages URL in a fresh context, runs the demo and checks no console error and no cross-origin request |
| 5 | `on: push` for every branch plus `pull_request` | Branches with a pull request run the gate twice | `push` on `main` only, `pull_request` for everything else |
| 6 | Node `20` | Node 20's end of life is reported as 30 Apr 2026 (search results, for example endoflife.date; confirm at nodejs.org) | Use Node 22 or 24, set `engines` in `package.json` and an `.nvmrc`, and use the same version locally |
| 7 | No `timeout-minutes`, third-party actions pinned by tag | A hung browser job burns the clock; tags can move | Add `timeout-minutes: 15`; keep official `actions/*` on tags, pin anything else by SHA |
| 8 | Playwright report path depends on config that does not exist yet | Artifact upload silently empty (`if-no-files-found: ignore`) | Set the reporter output in `playwright.config.ts` in Prompt 1 |
| 9 | Nothing protects `.kiro` or the license | Rule violation would be silent | `repo-hygiene` job below |
| 10 | Pages needs a one-time setting (Settings, Pages, source: GitHub Actions) | `deploy` fails with an environment error otherwise | Manual step at the start of Prompt 13 in section N |

**`repo-hygiene` job (fast, no install).** Fails if `git check-ignore .kiro` succeeds, if `git ls-files .kiro` is empty, if `LICENSE` is missing, if `.kiro/` contains a file matching common secret patterns, or (from Dec 3, as a warning before) if `TODO(you)`, `<YOUR NAME>` or `TODO(observed)` remain in `README.md` or `docs/`. This turns three submission rules into a red check.

**Branches and commits.** One branch per prompt (`feat/<area>`, `fix/<area>`, `docs/<area>`), Conventional Commits with the spec and task in the body, small commits. Open a pull request for each branch even though you work alone: the description lists the spec task, the Kiro prompt used, the verification output and a screenshot for UI work, and the PR history is the second form of evidence next to `.kiro`. **Merge with "Rebase and merge" or a merge commit, not squash**: squashing collapses the task-by-task history into one commit per PR.

**Protected `main`** (repository ruleset; available on public repositories). Require a pull request before merging with **zero required approvals** (a solo account cannot approve its own PR), require the status checks `lint`, `typecheck`, `unit-and-property`, `repo-hygiene`, `build`, `e2e`, `self-audit` and `demo-audit`, block force pushes and deletion, require branches to be up to date. Do not enable "require signed commits" or "require approvals" now; they would block you. Before the ruleset exists, the first commit goes straight to `main`.

**Least privilege for agents and tokens**

| Actor | Allowed | Not allowed |
| --- | --- | --- |
| Kiro IDE and CLI on your machine | Edit files, run the project scripts, commit to a feature branch | Push to `main`, change repository settings, read secrets. Do not put a GitHub token in the agent's environment; you push with your own git login |
| Kiro Web (if your plan has it) | One repository, one branch, opens a PR (the docs say it never merges on its own) | Admin rights; any other repository. Grant the Kiro GitHub app access to this repository only |
| `a11y-reviewer` agent | Read files | Write, shell, web |
| GitHub Actions | `contents: read` by default; `pages: write` and `id-token: write` only on `deploy` | Secrets in MVP jobs (there are none). `KIRO_API_KEY` stays out unless you enable the optional job, and never goes in `.kiro` |

**You approve, every time:** merging to `main`, creating or rotating a secret, changing repository, branch-protection or Pages settings, deleting a branch, tag, release or repository, adding a dependency (read its name, license and what its install script runs before accepting), and anything that changes what is deployed. Enable secret scanning and push protection in the repository settings (free on public repositories as far as I know; check the setting page).

**Deployable to judges without sign-in.** Pages on a public repository is public. Never delete or rename the repository, force-push `main` or disable Actions between now and Jan 29, because the Devpost form requires a working URL through judging (Dec 16 to Jan 29). The same URL goes in the README, the Devpost form and the video description; open it in a private window logged out before submitting.

**Optional, only if time remains:** a `kiro-review` job in headless mode (the YAML comment already shows the flags seen on 26 Nov; it needs `KIRO_API_KEY`, and the docs I read tie headless use to paid plans). If you skip it, `KIRO_USAGE.md` says "not built".

## L. Schedule to Dec 4 (Jakarta time)

**Submit on Friday Dec 4 at noon WIB, which leaves 17 hours of slack before the Devpost deadline (Sat Dec 5, 05:00 WIB), and treat that slack as emergency room, not planned work.**

*Schedule drawing (the online document shows it as a timeline; the table below has the same dates).* Work lanes: Specs and setup, Nov 27 to 28. Sandbox and audit engine, Nov 28 to 30. UI: ghosts, Ledger, lenses, Nov 29 to Dec 1. Exorcism and re-audit, Nov 30 to Dec 1. Landing page and CLI, Dec 1 to 2. Hardening, CI, deploy, Dec 2 to 3. Docs, video, submission, Dec 3 to 4. Gates and deadlines (WIB): MVP cut line Dec 1, 22:00. Credit request closes Dec 2, 03:00. Code freeze Dec 3, 22:00. Submit target Dec 4, noon. Hard deadline Dec 5, 05:00.

The lanes overlap on purpose. A bar runs from the day its first prompt starts to the day its last one finishes, so it can begin the evening before its main working day. The core is built first, the visual layers go on top of it, and the landing page comes only after the vertical slice works.

**Assumption, not a fact:** I do not know your class and exam timetable. The table assumes about 45 focused hours in total (3 on Friday evening, 8 on Saturday, 8 on Sunday, 5 each on Monday, Tuesday and Wednesday, 8 on Thursday, 3 on Friday morning). Tell me which days you lose and I will redo the table; the cut order below absorbs a lost day without changing the end date.

**Update, Sat 28 Nov, 12:45 WIB:** Friday evening has passed and I have no record that the credit request or Prompt 0 were done. Do both first, now (Prompt 0 takes about 90 minutes), then Prompt 1. Gate G1 keeps its 22:00 time tonight; if it is missed, follow the decision point below, and do not start Prompt 4 early.

| Day (WIB) | Hours | Prompts and work (numbers refer to section N) | Gate: what must be true to continue |
| --- | --- | --- | --- |
| Fri 27 Nov, evening | 3 | File the credit request first (30 minutes). Create the public repo, first commit without `.github/`. Prompt 0 | Specs reconciled and pushed. Credit request submitted |
| Sat 28 Nov | 8 | Prompt 1 (skeleton and CI), Prompt 2 (sandbox pipeline, then the security review) | **G1, 22:00:** real axe results come back from the sandboxed iframe for the Cursed Bakery in Playwright Chromium, and CI is green on the skeleton |
| Sun 29 Nov | 8 | Prompt 3 (audit engine), Prompt 4 (tokens, fonts, app shell) | **G2:** the app audits the Cursed Bakery and shows a ghost list from real results |
| Mon 30 Nov | 5 | Prompt 5 (markers and meter), Prompt 6 (Ledger), start Prompt 7 (lenses) | **G3:** clicking a marker moves focus to its Ledger row; the Ledger works by keyboard alone |
| Tue 1 Dec | 5 | Finish Prompt 7 (color-vision and low-vision lenses first), Prompt 8 (Exorcism and undo), Prompt 9 (re-audit) | **MVP cut line, 22:00:** audit, ghost, fix, re-audit and undo all work end to end. If not, run the cut order now |
| Wed 2 Dec | 5 | Credit request closed at 03:00. Prompt 10 (landing page), Prompt 11 (CLI and baseline) | Landing page passes the self-audit; CLI exits 0 and 1 correctly |
| Thu 3 Dec | 8 | Prompt 12 (hardening), Prompt 13 (deploy and live smoke test), Prompt 14 (docs). Screen reader pass. Record the video in the daytime. Draft the blog post and the social post | **Code freeze, 22:00:** only fixes that unblock submission after this. Live URL passes the smoke test |
| Fri 4 Dec, morning | 3 | Upload the video (public, captions), last read of README and `KIRO_USAGE.md`, fill the Devpost form, open everything logged out | Submitted by 12:00 WIB |

**Cut order, always from the bottom up.** I extended the order in your `START_HERE.md`.

1. Every `[STRETCH]` item: deep links, the forced-colors stylesheet, the dissolve animation, the custom MCP server, the headless Kiro review job.
2. Landing page sections 03 and 04 polish: keep hero, preview, CTA and footer.
3. Flashlight and keyboard lenses.
4. Assisted Exorcism recipes (keep the auto ones).
5. The CLI baseline ratchet (keep `audit` and its exit code).
6. Kiro Web, CLI side tasks and the Powers trial, with an honest "not used" line in the write-up.

**Never cut:** the sandboxed audit, ghosts and the Ledger, the color-vision lens, auto Exorcism with re-audit and undo, a clean self-audit, the staged CI, a video with voiceover, the live URL, and a tracked `.kiro` folder.

**Decision points.** If G1 fails on Saturday night, stop all UI work and spend Sunday on the sandbox alone, using the mitigations listed for the sandbox risk in section E. If the Tuesday cut line fails, apply cut items 1 to 3 immediately and do not start the landing page. After Thursday 22:00, nothing new is added.

**Other deliverables, with a place in the week.** The Social Blitz post must start with `#KiroweenHackathon26` and be in your own words (Thursday). The bonus blog post is drafted Thursday and published before you submit, if the rules require it; read the exact blog and Social Blitz conditions on the rules page when you write them, because I verified only the points listed in section C. The Best Student Project fields (LinkedIn, campus email, year and major, school name) and your proof of enrollment are prepared on Wednesday, not on Friday morning.

### Demo and presentation strategy

- **The video is the first thing judges watch, so rehearse it twice and record in the daytime on Thursday.** Your draft in `DEMO_SCRIPT.md` is well structured, but its time column adds up to 2:58, only two seconds inside the limit, and YouTube shows the length to the second. Aim for 2:40 to 2:50 and measure it on the YouTube page.
- **Say only what is true at the time of recording.** The script says "more than sixty correctness properties" and "five specs"; replace these with the real count from the CI output and the real number of specs (six if spec 06 exists). Fill the `TODO(observed)` in the Kiro segment with something you saw, or cut the sentence.
- **Open on proof, not on explanation:** a real page with ghosts in the first five seconds, then the live URL on screen early and at the end.
- **Spend the middle on the loop that makes this more than a viewer:** ghost, lens, fix with diff, re-audit, undo. The CLI and CI segment can be shorter than the draft if time is tight.
- **Make the video itself accessible:** correct captions, readable text at 125% zoom, no flashing.
- **Devpost gallery:** five images in this order: landing hero, a haunted page with markers, a lens comparison, the Exorcism diff with the meter dropping, the CI graph. Write the "how I built it" section from `docs/KIRO_USAGE.md` and link the `.kiro` folder directly.

## M. The first Kiro IDE prompt (Prompt 0)

**The first prompt writes no application code: it makes Kiro reconcile the specs with this review, so that every later prompt builds against a spec that is correct.** I considered starting with the sandbox spike, because it is the biggest technical risk (E2). I put the spec pass first for three reasons. The spike's acceptance test and the CSP rule (E5) must be in the spec before Kiro codes against it. Letting Kiro accept, change or reject each finding is real, visible Kiro work that answers the "insufficient use of Kiro" risk (E3). And it takes about 90 minutes. The spike is the first code prompt (Prompt 2), and no feature code is written before its gate G1 passes.

**Before you paste it (about 30 minutes, tonight)**

1. File the Kiroween credit request if you have not (due Wed Dec 2, 03:00 WIB).
2. Create the public GitHub repository, copy the pack into its root, **leave out `.github/`** for now, after moving its gate.yml file to docs/ci/gate.reference.yml (Prompt 1 turns that file into the real workflow, together with a real `package.json`), and replace `<YOUR NAME>` in `LICENSE`. Delete `_personal/` from the repo copy and keep your own copy elsewhere.
3. Save this report as `docs/review/PHASE0_AUDIT.md` (export it to Markdown from the document menu, or use the file I send with this report) and make the first commit: `chore: add Kiro specs, steering and independent review`. The review is disclosed as written by Claude outside Kiro; that is the honest account and it is not a rule violation (section C).
4. Open the repository in Kiro IDE and confirm the Specs panel lists five specs. If it does not, tell Kiro to create specs with those names and paste the files, and write that down for `KIRO_USAGE.md`.
5. Choose **Opus 5.5 with effort `high`** in the model picker if your plan offers it, otherwise Auto (section J). Use a normal chat session, not "create a new spec".

**Paste this**

```text
TASK: documentation-only reconciliation of this repository's Kiro specs. Do NOT create application code, package.json, lockfiles, or any file under .github/. Do not edit .gitignore or LICENSE.

CONTEXT
- This repo is a planning pack for A11y Ghost Hunt, a browser-only accessibility auditor for the Kiroween 2026 hackathon. Read first: .kiro/steering/*.md and .kiro/specs/*/{requirements,design,tasks}.md.
- docs/review/PHASE0_AUDIT.md is an independent review that Claude wrote OUTSIDE Kiro. Read only its sections E (risks), G (landing page) and H (design system). Treat it as input, not as truth. For EVERY finding or recommendation you act on, decide ACCEPT, MODIFY or REJECT and give a one-line reason. If you disagree with something, say so instead of silently skipping it.

RULES FOR EDITING
- Minimal diffs. Keep existing requirement, property and task numbers stable. Put new tasks at the end of a spec's list or as sub-tasks (for example 6.1) so every existing reference stays valid.
- Every new requirement uses EARS wording and carries an acceptance criterion. Every new property is linked to a requirement.

DO, in this order:
1. MVP FREEZE (E1). In every tasks.md, tag these [STRETCH]: flashlight lens, keyboard/tab-order candle lens, deep links, forced-colors stylesheet, dissolve animation, custom MCP server, headless Kiro CI review, localhost URL targets. Keep as MVP: sanitizer, sandboxed audit, ghosts, Haunting Level, Ledger, markers, low-vision and color-vision lenses, auto recipes for color contrast, meta viewport and positive tabindex, assisted alt text, undo AND redo, re-audit diff, three demo pages, CLI with --fail-on and baseline, staged CI, self-audit, one landing page. Write the MVP list and the cut order (stretch items first, then the landing page sections 03 and 04, then assisted recipes) into .kiro/steering/product.md. In testing.md list the roughly 25 properties that are REQUIRED for MVP (sanitizer, srcdoc, ghost ids, level, report round trip, color math, exorcism safety, gate monotonicity and ratchet, marker layout). Map them to the real property numbers in each design.md; do not trust any numbers from the review without checking.
2. SANDBOX SPIKE (E2, E5, E14). In spec 01 add a first task before the current task 6: a spike with a hostile fixture (script tag, onerror attribute, javascript: link, meta refresh, SVG SMIL animate on href) that must be audited inside the sandboxed iframe with ghosts and rects arriving at the parent, while the app's own DOM and storage stay untouched. Add to tech.md: about:srcdoc frames inherit the parent's CSP, so no app-level script-src restriction may be added without re-running the sandbox test.
3. LANDING PAGE (E6, review section G). Create .kiro/specs/06-landing-page/ with requirements.md, design.md and tasks.md. Content: five sections (hero, hunt-investigate-exorcise preview, lenses, built-to-be-checked, final CTA and footer), two Vite entry points (index.html for the landing page, app/index.html for the tool, no router library), shared tokens and fonts, the preview reads a committed JSON snapshot of a real demo audit and labels recorded parts as recorded, no testimonials, logos, counts or awards, budgets stated as targets to measure, the landing page is also audited with axe in CI. Update structure.md and tech.md.
4. DESIGN SYSTEM AND FONTS (E7, review section H). Update .kiro/steering/design-system.md: keep every existing color token, add the new primitives, semantic roles, motion tokens, icons (Lucide, ISC, one-by-one imports; custom SVG sprite for species glyphs) and a Landing section as proposed. Replace the Typography section: Newsreader (display), Geist (interface), Geist Mono (evidence), self-hosted via @fontsource-variable packages, Latin subset, font-display swap, system stacks as fallback. Change spec 04 requirement 5.5 to self-hosted same-origin fonts with system fallbacks and no third-party origin; requirement 10.1 stays. Add a font-and-icon setup task and extend the token contrast test pair list. Do not create a DESIGN.md.
5. UNDO, REDO, PREVIEW (E9, E15). In spec 03 requirements 5 and 7, add redo, a before/after preview for assisted and contrast fixes before they are applied, and a history cap of 50 entries. Add a property: undo, redo, undo restores the same source byte for byte.
6. SELECTOR DRIFT (E8). In spec 01 design (buildSrcdoc) and spec 03 requirement 1: selectors are resolved against the same document that was audited, and a non-unique selector inside head is downgraded to manual.
7. CLI WITHOUT JSDOM (E4). In spec 05 requirement 1.3 and the design: drop jsdom; bundle src/core with esbuild and run it inside the Playwright page with the browser's own DOMParser. Add: the parity test also covers a fixture with template, SVG and unclosed tags.
8. HOOKS AND AGENT (E12, E13). verify-on-stop runs only lint and typecheck; the full test suite moves to the post-task trigger. Change the a11y-reviewer agent tools to ["read"] plus permission rules that deny write and shell, and check that its resources stay under the documented limits. Keep the guard hook but add a comment that PermissionRequest must be tested once; if it does not block, switch to PreToolUse. Validate every JSON file you touched.
9. SMALL ITEMS (E10, E11). Spec 05 requirement 3: README must state that baseline ids can churn when siblings are inserted. Spec 02 requirement 3: declare supported browsers (current Chrome, Edge and Firefox; Safari best effort) and test Chromium and Firefox.
10. SCRIPTS. In tech.md add a `verify` script (lint, typecheck, test) to the list of npm scripts, and state the Node version as 22 or newer.
11. CHECKER. Create scripts/check-specs.mjs (Node, no dependencies) that fails if any task cites a missing requirement, any property lacks a requirement link, property or requirement numbers are duplicated or skipped, or any steering file lacks front matter. Run it and fix what it finds.

OUTPUT
- Write docs/SPEC_CHANGES.md: one table row per decision with columns finding, ACCEPT/MODIFY/REJECT, files changed, reason.
- Do not commit. Print `git status` and `git diff --stat`, then the output of `node scripts/check-specs.mjs`, then a list of anything you were unsure about or want a human to decide.

DONE WHEN: check-specs passes; spec 06 has three files; product.md holds the MVP list and the cut order; design-system.md has the new token block and no DESIGN.md exists; requirement 5.5 is changed; every JSON file parses; no application code or workflow file was created; .gitignore and LICENSE are unchanged.
```

**After Kiro answers**

- Read `docs/SPEC_CHANGES.md` before accepting anything. Where Kiro rejected a finding with a good reason, keep its decision. Where Kiro skipped something silently, ask once.
- Take a screenshot of the accept, modify and reject table for the write-up, with the date.
- Run the checker yourself: `node scripts/check-specs.mjs`.
- Commit: `docs(spec): reconcile specs after independent review`, with the list of decisions in the body.
- Time box: if this is still going after 90 minutes, commit what is correct, write the rest down in `docs/SPEC_CHANGES.md` as open items, and move on to Prompt 1.

**Why this is the right first move.** It is cheap, it cannot break anything, it puts the MVP cut inside the repository where Kiro and the judges can see it, and it makes the specs and the later code agree, which is the evidence for "spec-driven" that a reader of `.kiro` can check.

**Windows note (added 28 Nov).** The five hook commands call `bash scripts/hooks/<name>.sh`. On native Windows, `bash` may be missing, or may be the WSL launcher, and then the hooks fail without anyone noticing. If you work on native Windows, run Prompt 0b (`prompts/P00b_portable_hooks.txt` in the handover zip) right after Prompt 0: Kiro rewrites the five hook scripts as Node scripts that run the same everywhere, with tests. On Linux, macOS or inside WSL, skip it. I have not run the hooks on Windows; this is a risk found by reading the commands, not an observed failure.

## N. Kiro prompts in dependency order

**Fifteen prompts, one per working session: Prompt 0 is in section M, Prompts 1 to 14 are below.** Each one is paste-ready and carries its objective, specs, scope, constraints, acceptance criteria, tests, verification commands and definition of done. The model and effort line above each block comes from the routing table in section J. Spec task numbers are the ones in your files today; Prompt 0 may add sub-tasks but keeps existing numbers stable. Property numbers for spec 04 are from its `design.md`; for spec 01 I use the grouping from E1, which Kiro must re-check against `design.md` before relying on it.

**Use the ground rules block at the top of every session.** Paste it first, then the prompt.

```text
GROUND RULES (apply to every prompt)
- Work on the branch named in the prompt. One task at a time, in spec order. The spec files are the source of truth; if code and spec disagree, stop and tell me.
- Read .kiro/steering and the spec files named in the prompt before writing code.
- Do only what is in SCOPE. Anything else you notice goes in a "noticed" list at the end. Do not fix it.
- No new dependency without telling me its name, version, license and what its install script runs. Pin exact versions. Commit the lockfile.
- TypeScript strict, no `any`, no default exports. src/core stays pure.
- Do not mark a task done until its verification command has passed. Never claim a test passed that you did not run; paste the last lines of the real output.
- One commit per task: `type(scope): summary`, with `Spec NN task M` in the body.
- Do not edit .gitignore, LICENSE, .kiro/hooks or .kiro/agents unless the prompt says so. Never write a secret into any file.
FINAL REPORT: tasks done; commands run with the last lines of their output; failures and skips; things noticed; what a human should review.
```

### Prompt 1: Skeleton and CI wiring

**Model:** Sonnet 5.5, effort `medium` (pattern work). **Branch:** `feat/skeleton`. **Time box:** 90 minutes (Sat morning).

```text
OBJECTIVE: a repository that installs, lints, typechecks, tests, builds two entry points and has a green CI run, with no product logic yet.
SPECS: spec 01 task 1; .kiro/steering/tech.md and structure.md; spec 06 design for the entry-point layout.
SCOPE:
- package.json with the scripts in tech.md (dev, build, preview, lint, typecheck, test, test:unit, test:e2e, cli) plus `verify` = lint + typecheck + test. Exact version pins, lockfile, `engines` and .nvmrc for Node 22 or newer. Do not add audit:self or audit:demos yet.
- tsconfig strict; Vite with TWO HTML entries (index.html = landing placeholder, app/index.html = app placeholder), `base` from VITE_BASE; ESLint with jsx-a11y, Prettier; Vitest with fast-check and one sample property; Playwright config for Chromium only with reporter output in playwright-report/ and a webServer that runs `vite preview` under the production base path.
- Folder layout from structure.md, with placeholder files only.
- .github/workflows/gate.yml: adapt docs/ci/gate.reference.yml (the pack's original, then delete it) with Node 22, push only on main plus pull_request, timeout-minutes, and parallel stages. Include ONLY jobs whose scripts exist now: repo-hygiene (fails if .kiro is git-ignored or untracked, or LICENSE is missing), lint, typecheck, unit-and-property, build (uploads dist as an artifact), e2e. Leave the later stages as a commented list.
OUT OF SCOPE: any audit logic, real UI, deploy job.
CONSTRAINTS: no dependency beyond what tech.md names; axe-core pinned exactly if installed now.
ACCEPTANCE: `npm ci` works from a clean clone; dist/index.html and dist/app/index.html both exist; one Playwright smoke test opens both pages through vite preview at the production base path and checks each has one h1; the CI run on the pull request is green; `git check-ignore .kiro` exits non-zero.
TESTS: the sample property, the smoke test.
VERIFY: npm ci && npm run verify && npm run build && npx playwright install chromium && npm run test:e2e
DONE: pull request open with CI green; the README "Run it" section is still true (change Node 20 to 22).
```

**You check:** the Actions graph has parallel stages and is green; the first commit on `main` is the specs commit, and this work arrives through a pull request.

### Prompt 2: Sandbox pipeline, then a security review

**Model:** Sonnet 5.5, effort `high` for the build; then Opus 5.5, effort `xhigh` (or `max`) for the review. **Branch:** `feat/sandbox`. **Time box:** 4 to 5 hours including the review (Sat). This is gate G1.

```text
OBJECTIVE: hostile HTML in, ghosts out, nothing else. Prove the sandbox pipeline before any feature is built.
SPECS: spec 01 spike task (added in Prompt 0) and tasks 6, 7, 8; tech.md hard rules.
SCOPE:
- Task 6: input validation and sanitizer (takes a DOMParser as a parameter).
- Task 7: srcdoc builder (CSP meta, per-run nonce, runner) and message acceptance (event.source is the iframe window, nonce matches, zod schema).
- Task 8: plain-JS runner (src/runner/runner.js, no imports, loaded with ?raw) and AuditFrame. Selectors are resolved against the same document that was audited.
- A hostile fixture with: a script tag, onerror attribute, javascript: link, meta refresh, SVG SMIL animate on href, and a 500 KB page for the size limit.
OUT OF SCOPE: Ghost types, species, level, UI beyond a bare button that runs the audit, lenses, fixes.
CONSTRAINTS: never allow-same-origin; axe-core pinned exactly and bundled, no network; no app-level script-src CSP; messages from any other source or nonce are ignored; tunable numbers in constants.ts.
ACCEPTANCE: the hostile page is audited and raw axe results with element rects arrive in the parent; the page's script never runs (a flag it tries to set on the parent stays unset); the app's DOM and localStorage are unchanged; a forged message with the wrong nonce or wrong source is ignored; the audit times out cleanly after the limit instead of hanging.
TESTS: unit tests for sanitizer and message acceptance, the required spec 01 properties for sanitizer and srcdoc (use the numbers in design.md), and a Playwright test for the hostile fixture that also records all requests and fails on any non-same-origin request.
VERIFY: npm run verify && npm run build && npm run test:e2e
DONE: gate G1 passed in CI on the pull request.
```

Then, as a **separate request** in a new session with Opus 5.5 at `xhigh`:

```text
REVIEW ONLY, no edits. Read src/core/sanitize.ts, src/core/srcdoc.ts, src/runner/, the AuditFrame component and the hostile fixture test. Try to find ways for audited HTML to: run script in the parent, read or write parent storage or DOM, make a network request, forge or replay a message, exhaust memory or time, or escape the CSP (include SVG, SMIL, meta refresh, base href, srcdoc nesting, data and blob URLs, form actions). For each finding give severity, a concrete input, the code line, and a proposed fix. Also list anything you checked and found safe. Write the result to docs/reviews/<date>-sandbox.md. Do not claim an exploit works unless you ran it.
```

Fix confirmed findings in a follow-up task with Sonnet 5.5 at `high`, add each as a fixture, and keep the review file. **You check:** open the app in a private window, run the hostile fixture, watch the network panel stay quiet.

### Prompt 3: Audit engine and demo pages

**Model:** Sonnet 5.5, effort `high` (property-heavy core). **Branch:** `feat/engine`. **Time box:** 4 hours (Sun morning).

```text
OBJECTIVE: turn raw axe results into Ghosts, Shadows, a Haunting Level and a report, and have three fictional demo pages to audit.
SPECS: spec 01 tasks 2, 3, 4, 5, 9, 10 and checkpoint 11; spec 04 task 9 (demo pages); steering axe-rules-cheatsheet.
SCOPE: types, species mapping and WCAG extraction (task 2); ghost mapper with stable ids (3); Haunting Level and levelLabel (4); ghost diff (5); minimal intake UI that loads a demo, pastes HTML or uploads a file and lists ghosts as plain semantic HTML (9); report schema, JSON export and import round trip (10); three demo pages with fictional brands, cursed-bakery first, each with a known mix of defects (spec 04 R8).
OUT OF SCOPE: markers, Ledger styling, lenses, fixes, CLI.
CONSTRAINTS: src/core stays pure; ids are deterministic (rule plus selector); the mapper never throws for expected failures; levels clamp to 0 to 100.
ACCEPTANCE: the app audits the Cursed Bakery in the sandbox and lists ghosts from real axe results with species, impact and WCAG criteria; Shadows (axe incomplete) are listed separately and do not change the level; a report exported and re-imported is identical; the level is monotone when ghosts are added.
TESTS: the required MVP properties for ghost ids, level and report round trip (numbers from spec 01 design.md); example tests for the species mapping; one e2e for the Cursed Bakery flow.
VERIFY: npm run verify && npm run test:e2e
DONE: gate G2 passed: the app shows a real ghost list for the Cursed Bakery in CI.
```

### Prompt 4: Shared design system and app shell

**Model:** Sonnet 5.5, effort `medium`. **Branch:** `feat/design-system`. **Time box:** 3 hours (Sun afternoon).

```text
OBJECTIVE: put the design system into code once, so the app and the landing page share it.
SPECS: spec 04 task 1 (tokens, base styles, shell), task 5 (Séance Table), the font-and-icon task added in Prompt 0; .kiro/steering/design-system.md.
SCOPE: tokens.css exactly as in design-system.md (primitives and semantic roles), base.css (reset, typography, focus ring, 44 px targets), fonts.css with @fontsource-variable Newsreader, Geist and Geist Mono (Latin subset, swap, system fallbacks), Lucide icons imported one by one, the glyph sprite placeholder, the app shell (skip link, header with motion toggle, nav, main, footer with the privacy sentence), the Séance Table (demo buttons, paste box, file input, width radios, Haunt button, notices, first-run state) and the token contrast test.
OUT OF SCOPE: markers, Ledger, lenses, the landing page content.
CONSTRAINTS: components use semantic tokens only, never raw hex; no third-party origin; nothing interactive under 24 px and primary controls 44 px; focus ring 3 px with 3 px offset; color-scheme: dark; no !important.
ACCEPTANCE: the token test passes for every declared text and boundary pair including the new ones (Property 10); axe reports no violations on the shell at 375 and 1280 px; the request log shows zero cross-origin requests; the total size of font files is reported in the final report; the motion toggle and prefers-reduced-motion both stop animation.
TESTS: token contrast unit test; component tests for the Séance Table validation messages (aria-describedby, aria-invalid); Playwright axe scan of the shell.
VERIFY: npm run verify && npm run build && npm run test:e2e
DONE: screenshots of the shell at 375 and 1280 px saved to docs/media/.
```

**You check:** with Playwright MCP, ask the agent to open the app at both widths and report clipped focus outlines. Keep one result for the write-up.

### Prompt 5: Ghost visualization

**Model:** Sonnet 5.5, effort `medium`, with the Playwright MCP loop. **Branch:** `feat/ghost-view`. **Time box:** 3 hours (Mon morning).

```text
OBJECTIVE: ghosts appear on the offending elements, and the Haunting meter shows the level.
SPECS: spec 04 tasks 2, 4, 6 and the marker and meter parts of 8; design-system.md (marker encoding, species glyphs, motion).
SCOPE: pure layoutMarkers and meterText modules; the Stage scroll region (focusable, named); GhostOverlay (aria-hidden); GhostMarker as a button with tabindex -1 and Escape to dismiss the label; the cap notice; the ten species glyphs as a custom SVG sprite (32 by 32); HauntMeter with role=meter; fog, bob and meter-fill motion limited to three animated layers.
OUT OF SCOPE: Ledger rows and filters, lenses.
CONSTRAINTS: impact is encoded by size, border width and style plus a text label, never by color alone; animate transform and opacity only; markers stay inside the Stage and have distinct centers; layout is deterministic.
ACCEPTANCE: Properties 1 to 4 and 9 of spec 04 pass; every marker of the Cursed Bakery sits on its element at 375, 768 and 1280 px; hover and selection show the label, the label stays while hovered and Escape dismisses it; reduced motion shows a static state.
TESTS: fast-check properties 1 to 4 and 9; Testing Library for HauntMeter attributes; a Playwright check that marker boxes lie inside the Stage.
VERIFY: npm run verify && npm run test:e2e
DONE: screenshots of the haunted Cursed Bakery at three widths in docs/media/.
```

**You check:** run the `a11y-reviewer` agent on this branch's diff and save its output to `docs/reviews/`.

### Prompt 6: Ledger

**Model:** Sonnet 5.5, effort `medium`. **Branch:** `feat/ledger`. **Time box:** 3 hours (Mon afternoon). This is gate G3.

```text
OBJECTIVE: the accessible, complete list of ghosts, connected to the markers.
SPECS: spec 04 tasks 3 and 7 and the Ledger parts of requirement 3 and 4.
SCOPE: pure applyFilters and announcementText; Ledger with GhostRow (li, h3 with tabindex -1, aria-current), LedgerFilters (aria-pressed plus a check glyph and a thicker edge), ShadowList as details with its explanation, StatusRegion with announce() (clear, then set in a later microtask), the "Show on page" button, selection shared by markers and rows (clicking a marker moves focus to the row heading and announces it).
OUT OF SCOPE: lenses, exorcism.
CONSTRAINTS: the Ledger is the keyboard path; markers are not tab stops; the status region is visually hidden but not display:none; Shadows never affect filters or the meter.
ACCEPTANCE: Properties 5 to 8 pass; filter and announcement text agree with the shown count; a keyboard-only user can reach every ghost, filter, select and "Show on page"; Shadows are separate.
TESTS: fast-check properties 5 to 8; component tests for GhostRow and LedgerFilters; a keyboard-only Playwright flow.
VERIFY: npm run verify && npm run test:e2e
DONE: gate G3 passed; a short screen reader note (tool, browser, what was announced) added to docs/MANUAL_A11Y_CHECK.md if you tried one.
```

### Prompt 7: Lenses (low vision and color vision)

**Model:** Sonnet 5.5, effort `high` (color math). **Branch:** `feat/lenses`. **Time box:** 3 to 4 hours (Mon evening into Tue).

```text
OBJECTIVE: put on a lens and see what the impairment does to the page.
SPECS: spec 02 tasks 1, 2, 3, 6, 7 and 8, limited to the LOW-VISION and COLOR-VISION lenses. Tasks 4 and 5 (tab order) and the flashlight are STRETCH and stay untouched.
SCOPE: color utilities; lens state; color-vision simulation (protanopia, deuteranopia, tritanopia, achromatopsia) with SVG feColorMatrix filters in linearRGB generated from the matrices in the spec; low-vision lens; the lens bar with aria-pressed buttons; swatch data for ghosts that a lens reveals; declared supported browsers.
OUT OF SCOPE: flashlight, keyboard lens, focus visibility, shareable links.
CONSTRAINTS: the matrices come from the spec's cited source, not from memory; the filter applies to the Stage only; a lens never changes the audited source.
ACCEPTANCE: simulated swatch colors match the TypeScript math within the spec's tolerance in Chromium and Firefox; the orange label in the Cursed Bakery becomes hard to see under deuteranopia; one lens is active at a time and the state is announced.
TESTS: fast-check for the color math properties in spec 02; a Playwright pixel sample in both engines.
VERIFY: npm run verify && npm run test:e2e
DONE: before and after screenshots saved to docs/media/.
```

**You check by eye:** compare one filter result with a simulator you trust, because the tests only prove that the code matches its own math (risk 2 in your `START_HERE.md`).

### Prompt 8: Exorcism with undo and redo

**Model:** Sonnet 5.5, effort `high`; escalate to Opus 5.5 at `high` after two failed verification runs. **Branch:** `feat/exorcism`. **Time box:** 4 hours (Tue).

```text
OBJECTIVE: deterministic, reversible fixes, and a visible diff for every change.
SPECS: spec 03 tasks 1 to 8 (including the redo, preview and history-cap changes from Prompt 0); spec 01 buildSrcdoc design for selector resolution.
SCOPE: types and contrast math; selector resolution against the SAME document that was audited, with non-unique selectors inside head downgraded to manual; the plan; AUTO recipes for color contrast (the minimal change that reaches the required ratio), meta viewport and positive tabindex; ASSISTED recipe for image alt text (the user types the text, the tool never invents it); apply and revert with a history index (undo, redo, cap 50); a before/after preview for assisted and contrast fixes before they are applied; the HTML diff; the Exorcism panel ("Exorcise all auto fixes", per-ghost apply, summary of fixed, remaining and new).
OUT OF SCOPE: other recipes, re-audit wiring (Prompt 9), CLI.
CONSTRAINTS: edits are attribute-only except the user's own alt text; every recipe is idempotent; the outcome "applied, still haunted" is reported honestly; never write text on the user's behalf; downloads are built client-side from a Blob.
ACCEPTANCE: applying any recipe twice equals applying it once; undo, redo, undo restores the same source byte for byte; the contrast fix reaches the exact ratio the rule needs without overshooting the palette more than necessary; non-attribute changes are impossible by construction (a property test compares text nodes before and after); a meta-viewport ghost is fixed on a page whose head has several metas.
TESTS: the MVP exorcism-safety, idempotence and history properties of spec 03; contrast math examples including edge ratios; component tests for the panel and the alt-text field validation.
VERIFY: npm run verify && npm run test:e2e
DONE: the Cursed Bakery loses its auto-fixable ghosts in one click and can be restored in one click.
```

### Prompt 9: Re-audit loop and the end-to-end demo

**Model:** Sonnet 5.5, effort `high`. **Branch:** `feat/reaudit`. **Time box:** 3 hours (Tue evening). This is the MVP cut line (22:00).

```text
OBJECTIVE: prove every fix by auditing again, and make the whole demo flow work end to end.
SPECS: spec 03 tasks 9 and 10; spec 01 task 5 (ghost diff) wiring; spec 04 data model (budgets) and task 10 keyboard flow.
SCOPE: re-audit after apply and on demand; summary of ghosts fixed, remaining and new using the ghost diff; levelChangeText ("62 to 31" or "No change: 62") in the meter and the status region; announcements for audit start, finish, fix, undo and redo; measure real ranges over five runs and replace the zero placeholders in tests/e2e/budgets.json; one end-to-end flow (audit, select ghost, lens, auto exorcism, re-audit, undo) and the same flow by keyboard only.
OUT OF SCOPE: landing page, CLI, deploy.
CONSTRAINTS: budgets come from measured runs, not guesses; no sleeps in tests, wait on state.
ACCEPTANCE: on the production build at the production base path, one demo page goes audit, ghost, lens, auto exorcism, re-audit, undo without error; the meter drops and the announcement says by how much; the keyboard-only flow passes.
TESTS: the two Playwright flows; a unit test for the summary of fixed, remaining and new.
VERIFY: npm run verify && npm run build && npm run test:e2e
DONE: MVP cut line passed. Run the a11y-reviewer agent on the diff of Prompts 5 to 9 and save the review.
```

**You check:** run the whole flow in a private window with the keyboard only, and rehearse the video once against it. If the flow is not green here, execute the cut order in section L tonight.

### Prompt 10: Landing page

**Model:** Sonnet 5.5, effort `medium`, with the Playwright MCP loop. **Branch:** `feat/landing`. **Time box:** 4 hours (Wed).

```text
OBJECTIVE: a landing page that explains the product in 30 seconds and opens the tool, built on the shared design system.
SPECS: all tasks of spec 06; design-system.md (Landing section); structure.md.
SCOPE: the five sections (hero, hunt-investigate-exorcise preview, lenses, built-to-be-checked, final CTA and footer); one SVG logo mark (ghost with a dashed hem, one path, one color) used as favicon and wordmark companion; the preview, which reuses the app's marker, Ledger-row and diff components and reads src/landing/snapshot.json, a committed export of a real Cursed Bakery audit, with the fix diff and re-audit numbers labeled "recorded"; live lens toggles on a small sample; the primary CTA links to the app entry (relative to the base path); one in-view reveal that stops under reduced motion; links to the repository, license, axe-core credit and docs.
OUT OF SCOPE: axe-core on the landing page, a router, analytics, any third-party origin, testimonials, logos, user counts, awards, pricing.
CONSTRAINTS: every number or claim on the page comes from the snapshot or from CI output; viewport meta never disables zoom; one h1, skip link, landmarks; no scroll-jacking, parallax or cursor effects; no text over busy imagery.
ACCEPTANCE: axe finds no violations at 375 and 1280 px; reflow works at 320 px with no horizontal scroll; keyboard walkthrough reaches every control in order; reduced motion shows final states; the request log has zero cross-origin requests; the CTA reaches the tool with the base path; the JavaScript size (gzipped) and the font size are measured and reported, with 150 KB each as targets.
TESTS: Playwright axe scan of the landing page, keyboard flow, reduced-motion check, reflow check, request recorder.
VERIFY: npm run verify && npm run build && npm run test:e2e
DONE: screenshots at 375 and 1280 px in docs/media/, used later for the Devpost gallery.
```

### Prompt 11: CLI and baseline

**Model:** Sonnet 5.5, effort `high`. **Branch:** `feat/cli`. **Time box:** 3 hours (Wed evening).

```text
OBJECTIVE: the same engine as a CI gate, with a baseline that can only shrink.
SPECS: spec 05 tasks 1 to 6.
SCOPE: argument parsing; baseline (write, read, ratchet); gate (--fail-on, new-versus-baseline); reports in text, json and md, with the md appended to $GITHUB_STEP_SUMMARY when it is set; the audit host that bundles src/core with esbuild and runs it inside a Playwright page using the browser's own DOMParser (NO jsdom); the demo golden check and the app-versus-CLI parity test; baseline/demos.json generated from real audits and committed.
OUT OF SCOPE: headless Kiro review job, MCP server, localhost URL targets (all STRETCH).
CONSTRAINTS: the CLI never reimplements audit logic; exit code 0 pass, 1 gate failed, 2 usage or runtime error; the baseline can shrink but never silently grow (growth needs --allow-growth).
ACCEPTANCE: parity holds on the three demos and on a fixture with template, SVG and unclosed tags; removing a ghost shrinks the baseline and adding one fails the gate; exit codes are correct for each case; the report formats match the schema.
TESTS: MVP gate-monotonicity and ratchet properties; unit tests for argument parsing; the parity and golden tests.
VERIFY: npm run verify && npm run build && npm run cli -- audit "src/demo/*.html" --fail-on serious ; echo $?
DONE: the README CI snippet can be pasted from a command that really ran.
```

### Prompt 12: Hardening and the staged pipeline

**Model:** Sonnet 5.5, effort `high`. **Branch:** `feat/ci-hardening`. **Time box:** 3 hours (Thu morning).

```text
OBJECTIVE: make the quality gates real and visible.
SPECS: spec 05 task 7; spec 04 task 10; section K of docs/review/PHASE0_AUDIT.md for the pipeline shape.
SCOPE: scripts audit:self (the app audits itself in three states: first run, haunted results, lens plus Exorcism panel; zero serious or critical findings; writes reports/self-audit.md) and audit:demos (golden check against baseline/demos.json); the privacy end-to-end test that records every request through demo, paste, Exorcism and download and fails on any other origin; the keyboard-only flow; the final gate.yml: stage 1 in parallel (repo-hygiene, lint, typecheck, unit-and-property), then build once with VITE_BASE and upload the artifact, then e2e, self-audit and demo-audit in parallel on that artifact, then deploy (disabled until Prompt 13); timeout-minutes on every job; repo-hygiene extended so placeholders (TODO(you), <YOUR NAME>, TODO(observed)) warn now and fail from Dec 3.
OUT OF SCOPE: Pages setup, new features.
CONSTRAINTS: required checks named exactly lint, typecheck, unit-and-property, repo-hygiene, build, e2e, self-audit, demo-audit; no secrets in any job.
ACCEPTANCE: CI is green on the pull request; the self-audit and golden reports upload as artifacts; on a throwaway branch, deliberately break one property and one demo golden and see the pipeline go red, then delete the branch.
TESTS: all of the above are tests.
VERIFY: npm run verify && npm run build && npm run audit:self && npm run audit:demos
DONE: screenshots of the green graph and of the deliberate red run saved with their dates in docs/media/kiro/. You then create the repository ruleset described in section K.
```

### Prompt 13: Deployment

**Model:** Auto, or Sonnet 5.5 at `medium`. **Branch:** `feat/deploy`. **Time box:** 90 minutes (Thu midday).

First, by hand: Settings, Pages, source "GitHub Actions". Then:

```text
OBJECTIVE: a public URL that works with no sign-in, deployed from the artifact that CI tested.
SPECS: spec 05 task 7 (pipeline); tech.md (build and hosting).
SCOPE: enable the deploy job (main only, environment github-pages, permissions pages write and id-token write only on that job) using the downloaded, already tested dist artifact; add a smoke-live job after deploy that opens the deployed landing page and app in a fresh browser context, runs the Cursed Bakery audit, asserts ghosts are shown, no console errors and no cross-origin requests.
OUT OF SCOPE: custom domain, analytics, anything not needed for the URL.
CONSTRAINTS: no secrets; the base path is /<repo>/; do not rename the repository after this point.
ACCEPTANCE: both URLs work by direct load and by refresh; smoke-live is green; the page works in a private window with cookies cleared.
TESTS: smoke-live is the test.
VERIFY: gh run list --limit 3 && curl -sI https://<user>.github.io/<repo>/ | head -1
DONE: the live URL is in README.md and in the repository's About section next to the license.
```

### Prompt 14: Final audit, documents and demo readiness

**Model:** Haiku 5.5 or Auto for the documents (keep context under 100K tokens); Opus 5.5 at `high` for the final review. **Branch:** `docs/final`. **Time box:** 4 hours (Thu afternoon, in parallel with recording).

Part A, documents:

```text
OBJECTIVE: documents that are true.
SCOPE: README.md, docs/KIRO_USAGE.md, docs/DEMO_SCRIPT.md, docs/KNOWN_ISSUES.md, docs/MANUAL_A11Y_CHECK.md.
RULES: replace a TODO(observed) ONLY with something found in docs/media/kiro/, docs/reviews/, docs/SPEC_CHANGES.md, git history or CI output; where there is no evidence, delete the claim and write "not used" or "not built". Do not invent numbers: take property counts, test counts and sizes from real CI output. List only features that exist on main. Disclosure must say how the specs were produced: first drafted in a conversation with Claude outside Kiro, then reviewed, changed and executed in Kiro (only if that is what the history shows).
ACCEPTANCE: no TODO(you), <YOUR NAME> or TODO(observed) remains; every command in the README was run once and works; every link resolves.
VERIFY: the repo-hygiene job passes in strict mode.
```

Part B, final review (Opus 5.5, `high`):

```text
REVIEW ONLY, no edits. Compare the code on main with .kiro/specs: for every MVP requirement, name the test that covers it or say there is none. List requirements that are not implemented, code that no requirement asks for, and any claim in README.md or docs/ that the code does not support. Check the submission rules in .kiro/steering/submission-checklist.md one by one with evidence. Write docs/reviews/final-review.md.
```

Then run the `a11y-reviewer` agent on the whole app once, and send me the three review files you want an independent read of.

### Release quality gates

These apply to the landing page and the app. A gate is passed only with the evidence in the last column.

| Gate | Standard | Evidence |
| --- | --- | --- |
| WCAG 2.2 AA | axe finds no serious or critical issue; the manual checks below cover what axe cannot | `reports/self-audit.md` from CI, landing page included. Automated tools find only part of the problems, so say so in the README |
| Keyboard | Every control reachable in a logical order, no trap, skip link works, markers are not tab stops, the Ledger is the path | Playwright keyboard-only flow and a manual pass |
| Screen reader | One recorded pass: NVDA with Firefox or Chrome on Windows, or VoiceOver with Safari on macOS. Audit start and finish, selection, fix, undo and redo are announced | Tool, browser and date in `docs/MANUAL_A11Y_CHECK.md` |
| Focus | 3 px ring, at least 3:1 against what it sits on, never clipped; focus moves to the results or the row heading after an action | Playwright check plus manual |
| Contrast | Every token pair passes (Property 10); hover, selected and disabled states checked by eye | Token test |
| Reduced motion | OS setting and the in-app toggle both stop non-essential animation; reveals show their final state | Playwright with reduced motion emulated |
| Forced colors | Page stays usable and framing stays visible (the stylesheet is STRETCH, so at least check it) | Playwright with forced colors emulated, a screenshot |
| Responsive | 320, 375, 768 and 1280 px; 200% text zoom; 400% browser zoom; no horizontal page scroll (the named Stage scroll region is the one exception) | Playwright viewport checks |
| Touch targets | 44 px for primary controls, 24 px minimum for anything interactive (WCAG 2.2 criterion 2.5.8) | Playwright bounding-box test |
| States | Loading, empty, error (timeout, invalid input), partial (marker cap) and zero-ghost success ("no automated violations found", never "accessible") exist for every feature | Component and e2e tests |
| Performance | Measure, do not assume: landing JavaScript and fonts each about 150 KB or less as targets; a 500 KB page audits within the time limit with progress shown | Sizes from the build output, one timed run |
| Security | Hostile fixture inert; privacy request recorder green; review file kept; no secrets; new dependencies read before accepting | Tests, `docs/reviews/`, `npm audit` as advisory |
| Cross-browser | Chromium and Firefox tested; Safari best effort and declared in the UI and README | Playwright in both engines |

### Recommended edits to the existing documents (not applied)

These are recommendations only. I changed no file of the pack. Prompt 14 applies the ones that stay true.

| File | Recommended edit |
| --- | --- |
| `README.md` | Change "Needs Node 20 or newer" to Node 22. Align "What it does" with what ships: the flashlight and keyboard-candle lenses are listed but are stretch, so remove them if they are cut. Change "five specs" to the real number. Fill the badge, live URL, video URL, hero image and CI snippet from real values. Add the baseline-id note (ids can churn when siblings are inserted). Fill Disclosure, including how the specs were produced, in plain words |
| `docs/KIRO_USAGE.md` | Change "five specs"; add a short section on Prompt 0 with the accept, modify and reject table from `docs/SPEC_CHANGES.md`; write "not used" for Crew; keep the table for Web as "not used: plan" if that is the truth; add one honest line on model, effort and credits spent; fill each `TODO(observed)` from the evidence folder or delete the sentence |
| `docs/DEMO_SCRIPT.md` | Bring the time column to at most 2:50 (it adds up to 2:58 now); replace "more than sixty correctness properties" and "five specs" with real counts; drop the keyboard-lens segment if that lens is cut; fill or delete the `TODO(observed)` in the Kiro segment; show the live URL on screen early; add about three seconds of the landing hero at the start if time allows |
| `docs/WORKFLOW_BRIEF.md` | Leave as optional. Mark "not built" in the write-up unless Prompt 11 finished early. If built, Kiro authors the file from the brief and it runs on a copy of a demo |
| `docs/KNOWN_ISSUES.md` | Fill only from the self-audit, the manual pass and real limits: Safari lens rendering is best effort; baseline ids churn on real sites; scripts in audited pages are removed, so pages that need JavaScript to render are audited without it; list every stretch feature that was cut under "not built". Write "None known at submission" with a date if it is empty |

### Open decisions for you

1. Tell me the hours you really have each day this week, so I can correct section L.
2. Tell me which Kiro plan you have or will get from the credit grant, so I can confirm which rows of section J apply, and whether Kiro Web exists for you.
3. Optional: the Aura screenshots (section F). Nothing waits for them.
4. If you have any doubt about the age of majority for the rules, ask Devpost support now (section C).
5. Decide that you will disclose the spec origin as written in section C. I recommend it and it costs nothing.

## S. Sources and verification log

**This section says what I read, what I actually ran, and what is still unverified, so you can check the report instead of trusting it.** Facts in this report come from a source named here or from a file I opened. Recommendations are my judgment and are worded as such. Assumptions are labeled. "Test it" marks something to try once in the real product.

### Sources read

| Source | Used for | Status |
| --- | --- | --- |
| Kiroween event page and official rules (https://kiroween.devpost.com/ and the rules page linked from it), plus the rules, judges and transcript files you attached | Section C: dates, eligibility, the Kiro-use rule, repository, video and prize conditions | Read on 27 Nov. I did not keep the exact URL of every page fetched earlier in this work, so re-open the rules page and check each sentence quoted in section C before you submit |
| Kiro model docs: https://kiro.dev/docs/models/available-models/, https://kiro.dev/docs/models/effort/, https://kiro.dev/docs/chat/model-selection/ | Section J: multipliers, context sizes, effort levels, "start with Auto" | Fetched on 27 Nov, before J was written |
| Kiro pricing: https://kiro.dev/pricing/ | Sections I and J: plans, credits, Kiro Web plans, credit expiry | Fetched on 27 Nov |
| Kiro custom agents configuration reference: https://kiro.dev/docs/custom-agents/configuration-reference/ | E13 | Fetched on 26 to 27 Nov |
| Kiro hooks docs (the hook types page and the v1 schema page), Kiro CLI headless docs, Kiro Web, Crew and Powers pages | B, E12, I | Read on 26 to 27 Nov in the earlier part of this work. I did not re-fetch them in the final pass and I do not have their exact URLs in this log; re-check before relying on them |
| Node.js end-of-life: web search results naming endoflife.date and nodejs.org announcements | K finding 6 | Search results only; I did not open the pages. Confirm at nodejs.org |
| Aura components gallery, Aura design-system pages, Awwwards home and typography pages | Section F | Page metadata only; one page was blocked and was not worked around. See section F |
| The pack's own files (48), `gate.yml` (185 lines), `README.md`, `DEMO_SCRIPT.md`, `KIRO_USAGE.md`, `KNOWN_ISSUES.md`, `WORKFLOW_BRIEF.md`, `START_HERE.md`, `design-system.md`, `tech.md`, the five `tasks.md` files and spec 04 | B, E, H, K, M, N | Opened and read |

### What I actually ran

- **Consistency script over the pack**, re-run on 28 Nov: every task reference points to a real requirement, property numbering and links are consistent, JSON files parse, steering front matter is valid, `.gitignore` does not ignore `.kiro`. It reported 200 acceptance criteria, 66 properties, 57 top-level tasks and 59 placeholders.
- **The shell guard script** `guard-shell.sh`: 20 of 20 test cases returned the expected exit code (earlier in this work). It has never run inside Kiro.
- **Contrast ratios** with the WCAG formula in Python on 27 Nov, for the existing and the proposed tokens. The existing values matched the table in `design-system.md`; the new ones are in section H.
- **Time conversions:** Dec 1, 12:00 PT (PST, UTC-8) is Dec 2, 03:00 WIB; Dec 4, 14:00 PT is Dec 5, 05:00 WIB; noon on Dec 4 WIB to 05:00 on Dec 5 WIB is 17 hours.
- **Arithmetic in section D:** the five "today" scores add to 19, and the "if shipped" ranges add to 31 and 38.
- **A final cross-check of this report on 28 Nov**, comparing prompt numbers across sections H, I, J, K, L, M and N, section letters, risk numbers E1 to E15, the 185-line count of `gate.yml`, and the plans that include Kiro Web. It found and I fixed: the line count (was 186), Kiro Web listed for Pro+ and above (the pricing page says Pro and above), three prompt references in H, the name of the spec checker script in I, a pointer to the wrong section in K, the time estimate in M (an hour versus 90 minutes), and a sentence about a Crew prize category that I could not support.
- **The schedule drawing** was rendered and looked at.
- **No project file was changed.** I compared the working folder with the ZIP I delivered earlier: they are byte-identical, and no file in the folder is newer than the ZIP.

### Not verified, and why

- **Nothing has been built or run.** No test, build, CI run or Kiro session happened. Every engineering risk in section E is an assessment from reading specs, not an observed failure.
- **Behavior in Kiro:** whether the `PermissionRequest` hook blocks a command, whether the `grep` tool selector exists, whether Kiro has its own property-based testing feature, which Powers are available, whether Kiro Web exists on your plan, and whether the headless flags work as documented.
- **Credits:** how many credits one prompt costs, how large the Kiroween grant is, and whether it unlocks premium models. The effort slider may be missing for Opus 5.5 (section J).
- **Packages and licenses:** the `@fontsource-variable/*` package names, the font licenses (expected OFL) and the Lucide license (expected ISC) are expectations to confirm at install.
- **Browser behavior:** that `about:srcdoc` inherits the parent's CSP, how SVG SMIL behaves in the sandbox, and how lens filters render in Safari. All untested.
- **Aura and Awwwards content:** not inspected, so no reference was shortlisted.
- **Rules details:** the age of majority that applies to you, and the exact blog and Social Blitz conditions beyond what section C quotes.
- **Your availability:** the hours in section L are my assumption.
- **Node 20 end of life:** from search results, not from the Node.js site.
