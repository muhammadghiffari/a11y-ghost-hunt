# Source

- Repository: https://github.com/GoogleChrome/modern-web-guidance
- Path in the repository: `skills/modern-web-guidance/`
- Commit: `9eb7c2884b645e85d6da1731fcaa96f5146f01a6` (shallow clone, 2026-12-02)
- License: Apache-2.0. `LICENSE` is the repository's root license file, copied unchanged. The repository has no NOTICE file.
- Copied: `SKILL.md` and the 214 files under `guides/`, unchanged. All are Markdown. No scripts or binaries.

## Notes for this repository

- `SKILL.md` tells agents to run `npx -y modern-web-guidance@latest search|retrieve|legacy-scan`. Do not run it here: it executes an unpinned package from the registry. The same guides are vendored in `guides/`; read them directly.
- The guides cross-reference each other as `x` (via `npx ... retrieve "x"`). Read `guides/<area>/x.md` instead.
- The five `guides/built-in-ai/*.md` files end with a "Verifying the implementation" section that asks an agent to launch Chrome with feature flags and a persistent profile. It does not apply to this project.
- Several guides show polyfills loaded from a CDN at `@latest`. This project allows no runtime network requests (spec 04 R10.1), so never copy those snippets as they are.
