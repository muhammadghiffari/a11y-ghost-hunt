# A11y Ghost Hunt

> Haunt a web page. Every accessibility violation becomes a ghost, and you can see the page the way the people it fails see it.

Kiroween 2026 entry, category **Costume Contest**. Runs entirely in your browser. Your HTML never leaves your machine.

[![gate](https://github.com/muhammadghiffari/a11y-ghost-hunt/actions/workflows/gate.yml/badge.svg)](https://github.com/muhammadghiffari/a11y-ghost-hunt/actions/workflows/gate.yml)

- **Live app:** https://muhammadghiffari.github.io/a11y-ghost-hunt/ (the zero-install web demo is at [/app/](https://muhammadghiffari.github.io/a11y-ghost-hunt/app/); the extension is installed from this repository, see below)
- **Demo video (under 3 min):** linked on the Devpost submission page
- **Kiro write-up:** [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md)

## Browser extension (alpha)

The primary product is a browser extension for Chromium browsers (Manifest V3). It is built to haunt the page in your active tab, including `localhost` and pages behind your own login: you click its toolbar button, axe-core runs in that page, each violation becomes a ghost drawn on its element, and the side panel lists every ghost in the Ledger with the Haunting Level and a report export. The web app further down is the zero-install demo.

**Status: alpha.** Do not rely on it for real sites yet. What has been measured, by automated tests in headless Chromium (Chrome for Testing 159) on a local test server: the extension loads; an extension page injects axe-core into a test page and gets its results back; and the ghost markers draw on their elements, also on a page with a strict Content-Security-Policy (see [docs/EXTENSION_LOG.md](docs/EXTENSION_LOG.md) and `tests/e2e/extension/`). Not measured: the real toolbar click and the access it grants, Microsoft Edge, and Chrome 116 as the minimum version the manifest names.

### Install it with Load unpacked

1. Download `dist-ext.zip` from the latest GitHub release of this repository, or run `npm ci && npm run build:ext`, which writes the folder `dist-ext/` and `dist-ext.zip`. No release has been published yet; every CI run also uploads `dist-ext.zip` as the artifact `extension`.
2. Unzip it to a folder you keep (a local build can use `dist-ext/` as it is).
3. Open `chrome://extensions` (in Edge, `edge://extensions`).
4. Turn on Developer mode.
5. Choose "Load unpacked" and pick the folder.
6. Pin A11y Ghost Hunt to the toolbar, open a page and click its button (or press Alt+Shift+G).

Nobody has checked these steps by hand against the current Chrome and Edge extension pages yet, and the shortcut is not tested.

### Releases

A human publishes each GitHub release, with `dist-ext.zip` attached; no automation publishes one. Publishing to the Chrome Web Store is out of scope.

## Privacy and permissions

Ghost Hunt asks for these permissions, and no others:

- activeTab: to read the page in the tab where you click the button, only after that click and only for that page.
- scripting: to run axe-core and draw the ghosts in that page.
- sidePanel: to show the Ledger beside the page.

What happens to what it reads:

- Ghost Hunt reads a page only after you click its button in that tab.
- axe-core is packaged with the extension and runs inside that page.
- Results stay in the side panel and are gone when you close it.
- Nothing is sent anywhere: Ghost Hunt makes no network request of its own, and there is no account and no server.
- Ghost Hunt does not read or store cookies. Its own code does not read the page's storage, the values typed into forms, or network traffic.
- Your report stays on your device. The extension uploads nothing; you download the report and decide where it goes.
- Before results leave the page for the side panel, the value of every value attribute and the text of every textarea in the HTML snippets are replaced with "…".
- Some page content can still remain: a selector can contain a short value attribute, and snippets can contain the page's text, link and image addresses, data attributes, placeholders and option text.
- Reports include HTML snippets, selectors and the page's address without its query, so read a report before you share it.
- The only thing Ghost Hunt stores is your Reduce motion choice, in the extension's own storage.

## What the extension can't do

- It is built for Chromium browsers only (Chrome and Edge, Manifest V3) and its automated tests run in Chromium. Firefox is untested and not supported.
- You have to click the Ghost Hunt button in each tab, and again after the page changes.
- Frames from another site may not be auditable, ghosts inside frames get no marker, and closed shadow roots are not audited.
- Automated checks find only part of the accessibility problems on a page. A clean audit is not a certificate.
- The markers add one hidden element to the page, and the page's own scripts can see it.
- Markers can be hidden or shifted on pages that zoom or transform their root element, or that show dialogs above everything else.
- Chrome's and Edge's own pages, the extension stores and PDF files cannot be haunted.
- This is an alpha. The real toolbar click and the access it grants, Microsoft Edge, and Chrome 116 as the oldest supported version have not been measured; the automated tests open the side panel's page as a tab, on a local test server.

## Trust

[docs/TRUST.md](docs/TRUST.md) gives each reason to trust the extension with the place to check it: the three permissions, no network request, nothing from the page stored, what a report can still contain, how to check `dist-ext.zip` against CI, and which browsers were measured. [docs/COMPARISON.md](docs/COMPARISON.md) compares the extension with a URL-based scanner, including what Ghost Hunt does worse.

## Agent skill

[skills/a11y-ghost-hunt/](skills/a11y-ghost-hunt/) is a skill for AI coding agents. Give the agent a JSON report from the side panel or the web app, and the skill has it fix the ghosts in your own project with the smallest change, under written safety rules for the report's untrusted text. Install and use: [its README](skills/a11y-ghost-hunt/README.md). It has not been tried with an agent yet.

## What it does

The web app is the zero-install demo and the fallback:

1. **Load a page**: pick a demo, paste HTML, or upload a `.html` file. The HTML is sanitized (scripts, event handlers and `javascript:` links removed) and shown in a sandboxed frame.
2. **Haunt it**: [axe-core](https://github.com/dequelabs/axe-core) audits the page. Each violation node becomes a **Ghost** drawn on the offending element, with a species (what kind of defect), an impact, and the WCAG criteria it relates to. Items axe cannot decide are **Shadows** and are listed separately.
3. **Read the Haunting Level**: one number from 0 to 100 and a label, from Calm to Cursed.
4. **Put on a lens**: low vision, a flashlight (restricted field of view), color-vision deficiency (protanopia, deuteranopia, tritanopia, achromatopsia), and a keyboard lens that draws the real tab order as a trail of candles.
5. **Exorcise**: deterministic fix recipes. Some apply automatically, some need your input (they never invent text), the rest come with guidance. The page is re-audited to prove what changed, and you can undo and download the fixed HTML with a diff.
6. **Gate it in CI**: a command line version fails your build on new problems and supports a baseline that can only shrink.

Everything visual has a plain, accessible equivalent: the **Ledger** lists every ghost as ordinary semantic HTML, and the app audits itself in CI.

## Honest limits

These are the web app's limits. The extension's are under [What the extension can't do](#what-the-extension-cant-do).

- Automated tools can find only part of the accessibility problems on a page. "No automated violations found" does not mean "accessible". This tool never claims compliance.
- Scripts in the audited page are removed for safety, so pages that depend on JavaScript to render are audited without it.
- External images, fonts and styles cannot load inside the sandbox; the app tells you how many were skipped.
- Color-vision simulation is an approximation of the model it implements, not a medical tool.
- The web app audits one pasted or uploaded document at a time. It does not scan a URL or a whole site; the extension audits the page in your active tab instead.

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

The project is spec-driven: seven specs in [`.kiro/specs`](.kiro/specs) (requirements in EARS form, design with correctness properties, task lists), steering files in [`.kiro/steering`](.kiro/steering), hooks in [`.kiro/hooks`](.kiro/hooks), a custom read-only reviewer agent in [`.kiro/agents`](.kiro/agents), and MCP configuration in [`.kiro/settings`](.kiro/settings).

Full account, including what worked, what did not, and where Kiro surprised me: [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md).

## Disclosure

- Built during the Kiroween 2026 submission period.
- No pre-existing code or templates. The first commit is dated 2026-11-29. The landing page's raster images were generated by the author with Google Gemini (see [docs/ART_ASSETS.md](docs/ART_ASSETS.md)).
- Third-party: [axe-core](https://github.com/dequelabs/axe-core) (MPL-2.0) and the npm dependencies in `package.json`. Color-vision matrices from Machado, Oliveira and Fernandes (2009).
- The specs were first drafted in a chat with Claude (Anthropic), which also wrote the task prompts, reviewed each pull request, and wrote no application code. Kiro wrote all application code in Kiro Web sessions, and a human merged every pull request after the required CI checks. See [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md).

## License

MIT, see [LICENSE](LICENSE).
