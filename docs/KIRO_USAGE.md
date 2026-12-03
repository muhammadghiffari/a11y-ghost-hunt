# How I used Kiro

> This is the write-up the Kiroween form asks for. It is a skeleton: every `TODO(observed)` must be replaced with something that actually happened while building. Do not write outcomes you did not see. Judges read this next to the repository, so an honest "this did not work, here is why" beats a polished claim. Delete this note and the guidance lines before submitting.

**One-paragraph summary** TODO(observed): what the project is and the three most important ways Kiro shaped how it was built.

**How the specs were produced** TODO(observed): say plainly what you did (for example "I drafted the five specs in a chat with Claude, then opened them in Kiro, asked Kiro to review requirements for gaps, changed X and Y, and executed the tasks one at a time"). Name any change Kiro suggested that you accepted or rejected.

Spec 07 (browser extension): the brief was written in chat with Claude by the owner and the architect on 2026-12-03, and Kiro formalised it into the spec files in `.kiro/specs/07-browser-extension/`.

---

## 1. Kiro IDE, CLI, Web and Crew: what I tried and how they differ
Guidance: the form asks about the differences. Use each surface for a real task, then compare. Suggested real tasks: IDE for spec execution and hooks; CLI for a headless check or a quick refactor (`kiro-cli chat`); Web for a small bounded task from the browser; Crew if you build the bonus app (skip otherwise and say so).

| Surface | What I used it for | What was good | What was awkward |
|---|---|---|---|
| IDE | TODO(observed) | TODO(observed) | TODO(observed) |
| CLI | TODO(observed) | TODO(observed) | TODO(observed) |
| Web | TODO(observed) | TODO(observed) | TODO(observed) |
| Crew | TODO(observed) or "not used" | | |

## 2. Spec-driven development vs. vibe coding
Guidance: do both on purpose once. Spec-driven: spec 01 task by task. Vibe: one small, bounded thing (for example the fog animation or microcopy polish) by chat. Then compare speed, rework and correctness.
- Spec-driven: TODO(observed): where the requirements caught a mistake before code existed; where a task was too big or too vague.
- Vibe: TODO(observed): what was fast, what had to be redone.
- My rule of thumb after this: TODO(observed).

## 3. Steering
Files: [`product.md`](../.kiro/steering/product.md), [`tech.md`](../.kiro/steering/tech.md), [`structure.md`](../.kiro/steering/structure.md) (always), [`design-system.md`](../.kiro/steering/design-system.md) and [`testing.md`](../.kiro/steering/testing.md) (file match), [`axe-rules-cheatsheet.md`](../.kiro/steering/axe-rules-cheatsheet.md) (auto), [`submission-checklist.md`](../.kiro/steering/submission-checklist.md) (manual, `#submission-checklist`).
- TODO(observed): one concrete moment a steering file changed Kiro's output without me repeating the instruction (for example it used the design tokens, or kept core pure).
- TODO(observed): one moment steering was ignored or too heavy, and what I changed.
- TODO(observed): did the four inclusion modes behave as expected?

## 4. Hooks
Files in [`.kiro/hooks`](../.kiro/hooks): lint on UI save, tests on core save, verify on stop, guard against destructive shell commands, and a disabled self-audit hook.
- TODO(observed): what each hook caught, with one real example (log line, failed run).
- TODO(observed): did the guard hook really block a command? Show the log in `.ghost-hunt/blocked-commands.log` (do not commit it) or describe the event.
- TODO(observed): noise or slowdowns I had to tune (timeouts, matchers).

## 5. Custom agents
File: [`.kiro/agents/a11y-reviewer.json`](../.kiro/agents/a11y-reviewer.json), read-only reviewer.
- TODO(observed): a review it produced that changed my code, and one that was wrong or useless.
- TODO(observed): how its read-only tool list behaved.

## 6. MCP
Configured in [`.kiro/settings/mcp.json`](../.kiro/settings/mcp.json): Playwright MCP. Stretch: own server `audit_html` and `plan_exorcism` (spec 05, Requirement 8).
- TODO(observed): what the agent did with browser access (for example looked at the running app and found a layout or focus bug).
- TODO(observed): if I built the custom server, how the agent used it in the fix loop.

## 7. Property-based testing
More than 60 correctness properties are written in the specs' `design.md` files and implemented with fast-check (`tests/`).
- TODO(observed): the best counterexample a property found: the input, the bug, the fix. This is the single most convincing paragraph in this document if you have one.
- TODO(observed): any property I had to weaken or rewrite, and why.
- TODO(observed): did Kiro's own property-based test support (if I used it) behave differently from my hand-written fast-check tests?

## 8. Powers and other Kiro features
Guidance: the form lists powers. Look at the Powers available in the IDE, try one that is relevant (for example a testing or browser power), and say honestly whether it helped. If you did not use powers, say so and why.
- TODO(observed).
- Agent workflow (`.kiro/workflows/fix-ghosts.json`, see [WORKFLOW_BRIEF.md](WORKFLOW_BRIEF.md)): TODO(observed) or "not built".
- Headless Kiro CLI in CI: TODO(observed) or "not built".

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
TODO(observed): one genuinely unexpected thing, good or bad. (Judges asked for this explicitly.)

## What I would do differently
TODO(observed).
