# Manual accessibility check (spec 04, Requirement 7.5)

Automated checks cannot replace a human pass. A person must run this once before submission and fill in the record at the bottom. Do not fill in the record on someone's behalf.

## Setup
- A screen reader: NVDA (Windows, free), VoiceOver (macOS, built in) or TalkBack (Android, built in).
- The live URL, in a private window. Keep the speech rate slow for the first pass.

## Script
1. Page load: is the title announced? Does the first Tab reach the skip link ("Skip to main")? Does activating it move you to the main content?
2. Headings: list headings (screen reader shortcut). One level 1, no skipped levels, and the names make sense out of context.
3. Séance Table: every control announces a name and role (demo buttons, text area, file input, width radios, Haunt). Submit an empty paste and listen: is the error announced and associated with the field?
4. Haunt the Cursed Bakery. Is "Auditing..." announced, then the result?
5. Meter: does it announce "Haunting Level, N out of 100, <label>"?
6. Ledger: move through the list. For each of the first three ghosts, can you understand what is wrong, where (target), and which WCAG criterion, without seeing the screen?
7. Filters: press "Serious". Is the pressed state announced? Is "Showing N of M ghosts" announced?
8. Select a ghost with "Show on page". Does focus and announcement make sense? Press Escape on a marker label (pointer users) and confirm it closes.
9. Exorcism: apply "Exorcise all auto fixes". Is the summary (fixed, remaining, new) announced once, not repeated?
10. Assisted fix: leave the alt text empty and submit. Is the inline error announced and linked to the field? Enter valid text and apply.
11. Undo: is the result announced?
12. Lenses: toggle each lens. Is the on/off state announced (pressed)? Does the keyboard lens list (the text equivalent of the candles) read in tab order?
13. Reduce motion: toggle it; is the state announced?
14. Zoom to 200% and then 400% (320 CSS px). Does everything stay usable?
15. Keyboard only, no screen reader: complete steps 4 to 11 without the mouse. Is the focus ring always visible?

## What to record
Write each problem as: step number, what you expected, what happened. Fix it or list it in `docs/KNOWN_ISSUES.md` with a reason.

## Record (fill in by the person who ran it)
- Date: TODO(you)
- Screen reader and version: TODO(you)
- Browser and OS: TODO(you)
- Steps with problems: TODO(you)
- Fixed / documented in KNOWN_ISSUES: TODO(you)
