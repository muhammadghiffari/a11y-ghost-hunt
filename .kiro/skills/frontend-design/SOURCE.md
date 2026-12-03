# Source

- Repository: https://github.com/anthropics/skills
- Path in the repository: `skills/frontend-design/`
- Commit: `6e83444ffacecd38b93d1be8381967de84a427f6` (shallow clone, 2026-12-03)
- License: Apache-2.0. `LICENSE.txt` is the skill folder's own license file, copied unchanged, and `SKILL.md` points to it ("Complete terms in LICENSE.txt"). The repository has no root license file and no NOTICE file. Its README says the skills in it are open source under Apache 2.0.
- Copied: `SKILL.md` and `LICENSE.txt`, unchanged (SHA-256 `d91970639e9f5c37682ac7ab60094d35f1c7c1f38d731bd56396563aee10c1d3` and `0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594`). Markdown and plain text only. No scripts or binaries.

## Notes for this repository

- The skill asks for a design plan, a review of the plan against the brief, and confirmation of the subject with the client. Here, write the plan in the reply or the pull request and record the decisions as proposals in `docs/SPEC_CHANGES.md`. There is no DESIGN.md: `.kiro/steering/design-system.md` is the design system.
- Where the skill and `.kiro/steering/design-system.md` differ, the steering file wins, as the skill itself says the brief's words do. For example, the skill lists "a monospace face for small data labels" among the defaults of generated pages; here Geist Mono is the evidence face on purpose (selectors, rule ids, counts).
- The skill suggests screenshots for self-critique. Screenshots for `docs/media/` come only from the e2e specs run with `SAVE_SCREENSHOTS=1`.
