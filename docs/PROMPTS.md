# Kickoff prompts

Use these in the Kiro IDE chat (or the CLI) when you start each piece of work. They assume the steering files load automatically (`always` mode) and that the specs are in `.kiro/specs`.

General rules for every session:
- One task at a time. After each, run `npm run lint && npm run typecheck && npm run test`, then commit with the spec reference, for example `feat(core): sanitizer [01-R1]`.
- If Kiro wants to add something no spec mentions, say "not in a spec, ask me first".
- If a property test fails, show the counterexample and decide: fix the code, or fix the spec first and say so. Never weaken a property silently.

## 0. Review the specs before building (30 minutes, worth it)
```
Read .kiro/steering/*.md and all five specs in .kiro/specs. Do not write code.
List contradictions between specs, requirements that are untestable as written, and tasks that are too large for one session.
For each finding give the file, the requirement number and a suggested edit. Do not apply edits.
```

## 1. Spec 01 (audit engine)
```
Execute spec 01-audit-engine, starting at task 1 (scaffold). Follow tasks.md in order and stop after each top-level task so I can review.
Keep src/core pure as described in tech.md. Pin axe-core to an exact version. Do the optional property tests marked with * in the same session as the code they test.
```
Then, one task at a time: `Execute task 6 of 01-audit-engine (sanitizer and its three property tests).`

## 2. Spec 02 (lenses)
```
Execute spec 02-lenses, tasks 1 to 4 (color utilities, color-vision matrices, SVG filters, low vision). Use the matrices and formulas in design.md exactly. Generate the SVG filter markup from the TypeScript matrices; do not paste numbers twice.
```

## 3. Spec 03 (exorcism)
```
Execute spec 03-exorcism, tasks 1 to 5 (types, plan, contrast fix, auto recipes). The safety invariants in Requirement 6 are the most important thing in this spec: write their property tests before the recipes that must satisfy them.
```

## 4. Spec 04 (haunted UI)
```
Execute spec 04-haunted-ui tasks 1 to 4 (tokens, shell, pure modules for markers, filters and meter text). Use design-system.md for every visual decision. No component yet in this session.
```
Later: `Execute task 9 (demo pages). After writing them, run the audit and write the measured ranges into tests/e2e/budgets.json. Do not guess the ranges.`

## 5. Spec 05 (CI gate)
```
Execute spec 05-ci-gate tasks 1 to 4 (args, baseline, gate, reports): all pure modules with their property tests. No Playwright yet.
```

## 6. Review with the custom agent
Switch to the `a11y-reviewer` custom agent (how depends on the surface and version: check the custom agents page of the Kiro docs; in the CLI it is typically selected with an `--agent` option or an `/agent` command), then:
```
Review the changes since the last commit against spec 04. Report only.
```
If the agent does not appear, check that `.kiro/agents/a11y-reviewer.json` is valid JSON and in the workspace root, and write what you had to do in `docs/KIRO_USAGE.md`.

## 7. Vibe-coding comparison (for the write-up)
Do one small thing without a spec, on purpose, so you can compare: for example
```
Make the fog animation behind the header feel slower and more subtle. Respect reduced motion. Do not touch anything else.
```
Write down in `docs/KIRO_USAGE.md` how it went versus a spec task.

## 8. Final pass
```
#submission-checklist
Verify each item against the repository and tell me what is missing. Do not change files.
```

```
Cross-check docs/DEMO_SCRIPT.md and README.md against the actual app and the test results. List every claim that is not true or not verified.
```
