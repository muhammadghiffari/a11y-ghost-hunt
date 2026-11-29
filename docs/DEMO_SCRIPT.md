# Demo video script (target 2:45, hard limit 3:00)

Rules from the hackathon: public YouTube video, **under 3 minutes**, shows the project working, **has a voiceover** (a silent screen recording scores poorly), no third-party trademarks or music.
This is a draft. Record in your own voice, change any line that does not match what the app really does by then, and re-time it. Practice twice before recording. Record the screen at 1080p, 125% zoom in the browser so text is readable on a phone.

Say less than you think: about 150 words per minute means roughly 400 words in total.

| Time | Screen | Voiceover (draft) |
|---|---|---|
| 0:00-0:12 | Black. A real, ordinary web page fades in. Ghost markers appear on it. | "Most accessibility reports are a wall of text. What if you could see the problems, on the page, the way the people they affect do? This is A11y Ghost Hunt." |
| 0:12-0:40 | First-run screen. Click "Haunt the Cursed Bakery". Ghosts appear; the meter fills to a number. Click one marker: its Ledger row gets focus. | "One click audits a page with axe-core, inside a sandbox, in your browser. Every violation becomes a ghost on the exact element. Each has a species, an impact and the WCAG criteria. The Haunting Level sums it up: this page is Haunted." |
| 0:40-1:10 | Lens bar. Low vision, then flashlight (move the pointer), then color vision (deuteranopia) on the low-contrast section. | "Lenses show the impairment itself. Low vision. A restricted field of view. And color-vision deficiency, where this orange label simply disappears." |
| 1:10-1:25 | Keyboard lens: candles and trail over the page; one candle badly out of order or a positive tabindex note. | "The keyboard lens draws the real tab order as a trail of candles. This candle jumps the queue: a positive tabindex." |
| 1:25-2:00 | Exorcism panel. "Exorcise all auto fixes". Meter drops, summary: fixed, remaining, new. Open the diff. Fill one assisted field (alt text) and apply. Undo once. | "Exorcism applies deterministic fixes. Contrast is corrected to the exact ratio needed. Text I have to write, like alt text, I write; the tool never invents it. Every change is a small attribute edit, shown as a diff, re-audited, and undoable." |
| 2:00-2:22 | Terminal: `npm run cli -- audit ...` failing with exit code 1. Then the GitHub Actions graph with the staged jobs green. | "The same engine runs as a CLI. A baseline lets a legacy site block only new problems. The pipeline is staged: lint, types, property tests, build, end to end, a self-audit of this app, and a golden check of the demos." |
| 2:22-2:35 | Self-audit output: zero serious or critical. Screenshot of a property test counterexample (only if a real one exists). | "The app audits itself in CI. And more than sixty correctness properties check things like the sanitizer, the color math, and that every fix is idempotent and undoable." |
| 2:35-2:50 | Kiro: the `.kiro` folder, a spec task list, a steering file, hooks, the reviewer agent. | "I built it spec-first in Kiro: five specs, steering files, hooks that run the gates on save and on stop, a read-only reviewer agent, and Playwright through MCP. TODO(observed): the one concrete thing Kiro did that surprised me." |
| 2:50-2:58 | Title card: name, live URL, repo. | "A11y Ghost Hunt. Try it with your own page. Link in the description." |

## Checklist before recording
- [ ] Live URL works in a private window; use the live app, not localhost, at least in the first demo.
- [ ] Pick the demo page and lens settings in advance; rehearse the exact clicks. Reduced motion off for the video (it is the point), but check there is no flashing.
- [ ] Every claim in the voiceover is true at recording time (ask Kiro to cross-check the script against the README and the test results).
- [ ] No notifications, no personal tabs, no real email visible.
- [ ] Voiceover is clear; check levels on headphones and on a phone speaker.
- [ ] Add captions (YouTube auto-captions, then correct them). The product is about accessibility, so the video should be accessible too.
- [ ] Description: live URL, repo URL, what it is in two sentences, "Built for Kiroween 2026".
- [ ] Set to **Public** (not unlisted). Watch it once logged out.
- [ ] Length under 3:00 on the YouTube page, not just in the editor.
