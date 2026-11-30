# How I used Kiro

> This is the write-up the Kiroween form asks for. It is a skeleton: every `TODO(observed)` must be replaced with something that actually happened while building. Do not write outcomes you did not see. Judges read this next to the repository, so an honest "this did not work, here is why" beats a polished claim. Delete this note and the guidance lines before submitting.

**One-paragraph summary** TODO(observed): what the project is and the three most important ways Kiro shaped how it was built.

**How the specs were produced** TODO(observed): say plainly what you did (for example "I drafted the five specs in a chat with Claude, then opened them in Kiro, asked Kiro to review requirements for gaps, changed X and Y, and executed the tasks one at a time"). Name any change Kiro suggested that you accepted or rejected.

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

## Where Kiro surprised me
TODO(observed): one genuinely unexpected thing, good or bad. (Judges asked for this explicitly.)

## What I would do differently
TODO(observed).
