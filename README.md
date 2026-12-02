# A11y Ghost Hunt

> Haunt a web page. Every accessibility violation becomes a ghost, and you can see the page the way the people it fails see it.

Kiroween 2026 entry, category **Costume Contest**. Runs entirely in your browser. Your HTML never leaves your machine.

[![gate](https://github.com/TODO-USER/TODO-REPO/actions/workflows/gate.yml/badge.svg)](https://github.com/TODO-USER/TODO-REPO/actions/workflows/gate.yml)

- **Live app:** TODO(you): https://TODO-USER.github.io/TODO-REPO/
- **Demo video (under 3 min):** TODO(you): YouTube URL
- **Kiro write-up:** [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md)

TODO(you): add a screenshot or GIF here: `docs/media/hero.png`

## What it does

1. **Load a page**: pick a demo, paste HTML, or upload a `.html` file. The HTML is sanitized (scripts, event handlers and `javascript:` links removed) and shown in a sandboxed frame.
2. **Haunt it**: [axe-core](https://github.com/dequelabs/axe-core) audits the page. Each violation node becomes a **Ghost** drawn on the offending element, with a species (what kind of defect), an impact, and the WCAG criteria it relates to. Items axe cannot decide are **Shadows** and are listed separately.
3. **Read the Haunting Level**: one number from 0 to 100 and a label, from Calm to Cursed.
4. **Put on a lens**: low vision, a flashlight (restricted field of view), color-vision deficiency (protanopia, deuteranopia, tritanopia, achromatopsia), and a keyboard lens that draws the real tab order as a trail of candles.
5. **Exorcise**: deterministic fix recipes. Some apply automatically, some need your input (they never invent text), the rest come with guidance. The page is re-audited to prove what changed, and you can undo and download the fixed HTML with a diff.
6. **Gate it in CI**: a command line version fails your build on new problems and supports a baseline that can only shrink.

Everything visual has a plain, accessible equivalent: the **Ledger** lists every ghost as ordinary semantic HTML, and the app audits itself in CI.

## Honest limits

- Automated tools can find only part of the accessibility problems on a page. "No automated violations found" does not mean "accessible". This tool never claims compliance.
- Scripts in the audited page are removed for safety, so pages that depend on JavaScript to render are audited without it.
- External images, fonts and styles cannot load inside the sandbox; the app tells you how many were skipped.
- Color-vision simulation is an approximation of the model it implements, not a medical tool.
- TODO(you): add any limitation you discover while building.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
npm run test         # unit + property-based tests
npm run lint && npm run typecheck
npm run build && npm run preview
```

Needs Node 22 or newer. For the browser tests and CLI: `npx playwright install chromium`.

## Use it as a CI gate

```bash
# fail the build if any new serious or critical ghost appears
npm run cli -- audit "public/**/*.html" --fail-on serious

# accept today's problems, block new ones (the baseline can shrink but never silently grow)
npm run cli -- audit "public/**/*.html" --write-baseline baseline/site.json --allow-growth   # record once, commit the file
npm run cli -- audit "public/**/*.html" --baseline baseline/site.json --fail-on moderate     # in CI
npm run cli -- audit "public/**/*.html" --baseline baseline/site.json --write-baseline baseline/site.json   # later: ratchet down after fixes
```

Exit code 0 means pass, 1 means the gate failed, 2 means a usage or runtime error. Formats: `text`, `json`, `md` (in GitHub Actions the markdown report is added to the job summary).

In a GitHub Actions job, after `actions/checkout` and `actions/setup-node` (Node 22):

```yaml
- run: npm ci
- run: npx playwright install --with-deps chromium
- run: npm run cli -- audit "src/demo/*.html" --baseline baseline/demos.json --exact --fail-on none --format md
```

The last line is the golden check of this repository's own demo pages (`npm run audit:demos`): it exits 1 when the demos stop producing exactly the ghosts recorded in `baseline/demos.json`, and with `--format md` the report also goes to the job summary. To gate your own pages, replace the glob and the baseline and drop `--exact` and `--fail-on none`. The CLI is not published to npm yet, so run it from a checkout of this repository.

## How it is built

| Part | Where | Notes |
|---|---|---|
| Audit engine | `src/core`, `src/runner` | pure TypeScript, sandboxed iframe, axe-core pinned |
| Lenses | `src/lenses` | color math in TypeScript, SVG filters generated from the matrices |
| Exorcism | `src/exorcism` | attribute-only edits, idempotent, undoable |
| Haunted UI | `src/ui`, `src/demo` | dark, high contrast, reduced-motion aware |
| CLI and CI | `cli/`, `.github/workflows/gate.yml` | same core as the app |

**Security model:** user HTML is parsed inertly, sanitized, and rendered only in `<iframe sandbox="allow-scripts">` (never `allow-same-origin`) with a CSP that blocks the network. Messages from the frame are accepted only from that frame's window with a per-run nonce and a validated schema.

**Quality gates (in order):** lint, typecheck, unit and property tests, build, end-to-end tests, self-audit of this app with axe, golden audit of the demo pages.

## Built with Kiro

The project is spec-driven: five specs in [`.kiro/specs`](.kiro/specs) (requirements in EARS form, design with correctness properties, task lists), steering files in [`.kiro/steering`](.kiro/steering), hooks in [`.kiro/hooks`](.kiro/hooks), a custom read-only reviewer agent in [`.kiro/agents`](.kiro/agents), and MCP configuration in [`.kiro/settings`](.kiro/settings).

Full account, including what worked, what did not, and where Kiro surprised me: [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md).

## Disclosure

- Built during the Kiroween 2026 submission period.
- TODO(you): list any pre-existing code, templates or assets used. If none, write "None".
- Third-party: [axe-core](https://github.com/dequelabs/axe-core) (MPL-2.0) and the npm dependencies in `package.json`. Color-vision matrices from Machado, Oliveira and Fernandes (2009).
- TODO(you): state honestly how the specs were produced (for example "first drafted in a chat with Claude, then reviewed, changed and executed in Kiro").

## License

MIT, see [LICENSE](LICENSE).
