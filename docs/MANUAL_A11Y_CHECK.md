# Manual accessibility check (spec 04, Requirement 7.5)

Automated checks cannot replace a human pass. A person must run this once before submission and fill in the record at the bottom. Do not fill in the record on someone's behalf. The browser extension's side panel has its own script and record, in the section "Side panel" at the end.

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

## Side panel (spec 07, Requirement 8.7)

One screen reader pass of the browser extension's side panel, in the real side panel of Chrome or Edge. The automated tests (`tests/e2e/extension/panelAxe.spec.ts`, `panelMotion.spec.ts`, `panelReflowShortcut.spec.ts`) open the panel's page as a tab and check it with axe-core; they do not replace this pass. Do not fill in the record on someone's behalf.

### Setup
- A screen reader: NVDA (Windows), VoiceOver (macOS) or Narrator (Windows); write down which one and its version.
- Build and load the extension, and serve the demo pages, as `docs/MANUAL_EXTENSION_CHECK.md` says under "Before you start". Run its check M1 first: if the side panel does not open, this pass cannot run.
- Open `http://localhost:5199/cursed-bakery.html` in a tab. Keep the speech rate slow for the first pass.

### Script
1. Click the A11y Ghost Hunt toolbar button (or press its shortcut). Is the side panel's opening announced? Is "Auditing..." announced once, then "Audit finished: N ghosts. Haunting level N of 100: <label>."?
2. Headings: list the panel's headings. One level 1 ("A11y Ghost Hunt"), "Séance Table" and "Ledger" at level 2, no skipped levels, and the names make sense out of context.
3. Skip link: does the first Tab in the panel reach the skip link? Does activating it move you to the main content?
4. Séance Table: is the "Page:" line read with the page's address? Does the Haunt button announce its name and role? Press it: while the audit runs, is the button announced as unavailable, and does focus stay on it?
5. Meter: does it announce "Haunting Level, N out of 100, <label>"?
6. Ledger: move through the list. For each of the first three ghosts, can you understand what is wrong, where (the target), and which WCAG criterion, without seeing the screen?
7. Filters: press "Serious". Is the pressed state announced? Is "Showing N of M ghosts" announced?
8. Downloads: are "Download JSON" and "Download Markdown" named? Is the note beside them read ("The report can contain text and addresses from the page. ...")?
9. If this build has "Show on page": activate it on a ghost. Is "Shown on the page: <label>" announced? Does focus stay in the panel? Is the row announced as current? If the build has no "Show on page", write "not in this build".
10. A failure: open `chrome://extensions` (in Edge, `edge://extensions`) in a tab and click the toolbar button. Is the alert read at once, without moving focus? Does it say why and what to do next, without blaming you?
11. A new page: haunt the demo page again, then reload the tab. Is "This tab shows a new page. Click the Ghost Hunt button in the toolbar to haunt it." read?
12. Reduce motion: toggle it. Is the pressed state announced?
13. Footer: reach "Privacy and permissions" and "What Ghost Hunt can't do", if this build has them. Can you open and read each one?
14. Text size: set the browser's font size to its largest setting, or zoom the panel to 200%. Is everything still readable and usable, with nothing cut off or overlapping?
15. Keyboard only, no screen reader: run steps 1 to 12 without the mouse. Is the focus ring always visible in the panel? Is there any place where focus gets stuck? Write down the keys you used to move between the page, the toolbar and the panel.

### What to record
Write each problem as: step number, what you expected, what happened. List it in `docs/KNOWN_ISSUES.md` with a reason, or open an issue, and record where.

### Record (fill in by the person who ran it)
- Date: TODO(you)
- Screen reader and version: TODO(you)
- Browser and version, and OS: TODO(you)
- Commit and `dist-ext.zip` sha256 of the build: TODO(you)
- Steps with problems: TODO(you)
- Fixed / documented in KNOWN_ISSUES: TODO(you)
