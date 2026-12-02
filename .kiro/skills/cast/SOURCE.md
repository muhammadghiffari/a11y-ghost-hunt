# Source

- Repository: https://github.com/AThevon/genjutsu
- Path in the repository: `skills/cast/`
- Commit: `a22540b623590505879d6489dd03d7f3072bce05` (shallow clone, 2026-12-02)
- License: MIT, Copyright (c) 2026 Adrien Thevon. `LICENSE` is the repository's root license file, copied unchanged (its "Third-party components" paragraph is about `skills/_jutsu/ui-ux-pro-max/`, which was not copied).
- Copied: `SKILL.md`, unchanged. Markdown only. No script files or binaries.
- Not copied, on purpose: `skills/paint` and `skills/bunshin` (they write their own DESIGN.md or MASTER.md, which would compete with `.kiro/steering/design-system.md`) and `skills/_jutsu` (the sub-skill modules, which include Python and JavaScript scripts and CSV data).

## Notes for this repository

- `SKILL.md` embeds bash blocks that probe the file system (home folder, `/mnt`, `/sessions`, plugin caches) to find the `_jutsu` modules. Do not run them here. The modules were not vendored, so the "load" step cannot work; use the thesis and audit sections as written guidance only.
- The skill tells agents to wait for the user to approve an interaction thesis. In this repository, write the thesis in the pull request description and continue, unless the author asks otherwise.
- It never installs dependencies without approval, which matches this repository's ground rules.
- Its final report ends with a feedback link to the upstream issue tracker. Do not print or open it in this project's reports.
