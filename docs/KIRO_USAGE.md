# How I used Kiro

> Written with Claude's help from the repository record and from the final reports of the Kiro sessions. Where I did not observe something, this document says so instead of guessing.

**Summary.** A11y Ghost Hunt is a Chromium browser extension (plus a zero-install web demo) that turns axe-core violations into ghosts drawn on the page, lists them in a side-panel Ledger, and can copy a safe fix prompt for a coding agent. Kiro shaped the build in three ways: seven specs with EARS requirements and 90 correctness properties, executed task by task in Kiro Web sessions; steering files and hooks kept in the repository; and a spike-first rule for the extension, where spec 07's task 0 measured real browser behaviour before any feature code existed.

**How the specs were produced.** The first drafts of the specs were written in a chat with Claude (Anthropic), which also acted as architect and reviewer for the whole project: it wrote the task prompts and reviewed each pull request, and it wrote no application code. Kiro wrote all application code, tests and spec text in Kiro Web sessions. Every pull request was merged by a human only after the required CI checks (`repo-hygiene`, `lint`, `typecheck`, `unit-and-property`, `build`, `e2e`) passed. Spec 07 (browser extension): the brief was written in chat with Claude on 2026-12-03, and Kiro formalised it into `.kiro/specs/07-browser-extension/`.

---

## 1. Kiro IDE, CLI, Web and Crew
| Surface | What I used it for | What was good | What was awkward |
|---|---|---|---|
| Web | Everything: every spec task, the landing page, the extension, the tests. One bounded task per session, each ending in a pull request. | Sessions run in the cloud with a pre-installed Chromium, so they could build the extension and measure it in a real browser, and they keep working while I am away. | Sessions have no network beyond package registries, so they could not read the W3C pages or check URLs. They said so in their reports instead of pretending. |
| IDE | Not used. | | |
| CLI | Not used. | | |
| Crew | Not used. | | |

## 2. Spec-driven development vs. vibe coding
I did not run a separate vibe-coding experiment, so I cannot compare the two on evidence. All work followed the specs; a session got one task group, a file list it owned, a time box, and the verification commands it had to run.
- Where the specs caught a mistake before code existed: spec 01's own property 6 was too weak (recorded under "Audit engine" below), and spec 07's spike measured that `sidePanel.open()` needs a user gesture and that a PDF tab is not refused by the browser, so the design was changed before the feature code was written.
- Where a task was too big: the first extension prompts needed splitting by file ownership so two sessions could run side by side without touching the same files.

## 3. Steering
Files: [`product.md`](../.kiro/steering/product.md), [`tech.md`](../.kiro/steering/tech.md), [`structure.md`](../.kiro/steering/structure.md) (always), [`design-system.md`](../.kiro/steering/design-system.md) and [`testing.md`](../.kiro/steering/testing.md) (file match), [`axe-rules-cheatsheet.md`](../.kiro/steering/axe-rules-cheatsheet.md) (auto), [`submission-checklist.md`](../.kiro/steering/submission-checklist.md) (manual).
Every session prompt told the agent to read `.kiro/steering` first. I did not record a single moment where steering alone changed an output, so I make no claim about the four inclusion modes beyond the fact that they are configured.

## 4. Hooks
Six hooks are in [`.kiro/hooks`](../.kiro/hooks): lint on UI save, tests on core save, tests after each task, verify on stop, a guard against destructive shell commands, and a disabled self-audit hook. The implementation sessions ran in Kiro Web, and I did not record any hook firing there. I did not run the guard hook's test. Verification ran instead in the CI gate (`gate.yml`, six required jobs) and in the verification commands each session had to run and report.

## 5. Custom agents
[`.kiro/agents/a11y-reviewer.json`](../.kiro/agents/a11y-reviewer.json) is a read-only reviewer. I did not record a review it produced, so I claim none. Reviews of each pull request were done by Claude in the planning chat, from a read-only clone.

## 6. MCP
[`.kiro/settings/mcp.json`](../.kiro/settings/mcp.json) configures the Playwright and Chrome DevTools MCP servers. I did not record the agent using them. The sessions used the Playwright library directly, with the Chromium installed in the session, to build the extension and measure it (headless Chrome for Testing 159).

## 7. Property-based testing
The specs hold 90 correctness properties (37 required for the MVP), implemented with fast-check. What they found, all recorded by the agents:
- A real spec gap: spec 01's property that ghost ids are unique was too weak, because `ghostId('r', ['a >> b'])` equals `ghostId('r', ['a', 'b'])`. Details under "Audit engine" below.
- A mutant of `hauntingLevel` that lost one point above a weight passed two properties until a second generator with long arrays was added.
- A real bug in the Overlay colours: Property 6 (marker contrast) failed after the brand tokens changed, and the colours were updated (ring 20.16:1, chip 16.59:1).
- Property tests use random seeds in CI. One red run on `main` turned out to be a timeout (5,430 ms against 5,000 ms), not a counterexample, and the slow tests got explicit timeouts. No property was weakened to make it pass; Property 5 was rewritten once, because spec 07's marker spreading changed the behaviour it described.
- The agents checked that their properties can fail by planting mutations by hand (for example in the injection-error classifier and the marker spread) and confirming a property went red.

## 8. Powers and other Kiro features
Powers: not used. Agent workflow and headless Kiro CLI in CI: not built.

## Sandbox spike (spec 01, task 6.0)
Observed on the first run of `tests/e2e/sandbox-spike.spec.ts` (Chromium, `vite preview`):
- The pipeline works as designed: axe-core runs from a nonce-carrying script inside `<iframe sandbox="allow-scripts">` under `default-src 'none'`, and ghosts with non-zero rects reach the parent. No change to the CSP or the sandbox was needed.
- Playwright reports a `request` event for an image the CSP blocked, with failure text `csp`. A live server on another port received no hit. The test therefore lists CSP-blocked requests apart from real attempts.
- Neither the CSP nor the sandbox stops `<meta http-equiv="refresh" content="0; url=...">`. On the test-only unsanitized path the frame navigated itself to the target and the server received the request. Only the sanitizer (R1.3) removes it. The unsanitized test asserts that this is the only request that escapes.
- Removing the CSP `<meta>` from the srcdoc makes the unsanitized test fail with the `script`, `onerror` and `onerror-external` canaries set, so the canary check can fail.
- A canary the page tries to set with `parent.name = ...` throws in an opaque-origin frame even when the page's script runs, so it proves nothing. The fixture also posts `{ canary }` to the parent, which a running script can do, and a nonce-carrying probe shows that channel works.

## Audit engine (spec 01 tasks 2 to 5, 9 to 11; spec 04 task 9)
Recorded by the agent in a Kiro Web session on 2026-12-02 (branch `feat/engine`). Edit it into your own words.
- Right: the tasks were small enough to do one commit each, and the design's signatures (`ghostId`, `mapResults`, `buildReport`, `parseReport`) were used as written. The level formula, the bands and the report fields needed no interpretation.
- Spec gap found while writing a generator: Property 6 says ids are unique "given that rule ids contain no `::`". That is not enough. `ghostId('r', ['a >> b'])` equals `ghostId('r', ['a', 'b'])`, and `ghostId('a:', [':b'])` equals `ghostId('a', ['::b'])`. axe never writes such selectors or rule ids, so the test states the extra precondition and pins both collisions. `design.md` was not changed.
- A property that passed when it should not have: a mutant of `hauntingLevel` that lost one point above weight 300 passed Properties 10 and 11, because fast-check mostly generates short arrays. A second generator with long lists (and an exhaustive 0 to 400 check) now catches it.
- Property 13 and `-0`: `buildReport` writes `-0` as `0` because JSON cannot keep it. With that line removed, Property 13 fails and fast-check shrinks the counterexample to one ghost with `contrastRatio: -0`.
- Wrong: the agent's own arithmetic in a level example (expected 60, the formula gives 41 for W = 15), caught by the test run. A mutation check also left three mutants in `src/core/ghosts.ts` at once because the backup path was read-only; they were reverted by hand and the suite re-run.
- axe surprise while building the Haunted Hotel: a `placeholder` counts as an accessible name for the `label` rule in axe-core 4.14.1, so a field with only a placeholder is no ghost. The demo now uses visible text that is not a label.

## Where Kiro surprised me
- The spike paid for itself. Spec 07's task 0 found that zod 4 runs `new Function('')` when a schema is built, which violates the extension page's content security policy. No spec had predicted it. The fix is a small `zodConfig.ts` that switches zod to its non-eval mode, found by the audit task and recorded in `docs/EXTENSION_LOG.md`.
- Honesty under constraint. Told to build a table from the W3C page, the session could not reach the site, did not invent the table, and reported that its WCAG table and 113 source URLs were "not verified" (`docs/SOURCES.md`).
- A process slip. One session installed a dependency (Three.js) before telling me. I reviewed it afterwards and accepted it (MIT licence, exact version, no new install scripts).

## What I would do differently
- Write the spike for the browser extension on day one instead of after the web app.
- Run a real hook test in the IDE or CLI. I left that unchecked, so I cannot say whether the hooks behave.
- Plan the deploy and the Devpost text earlier. The live URL and the submission text were the last things done, hours before the deadline.
