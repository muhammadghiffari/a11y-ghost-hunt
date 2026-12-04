# Manual extension check (spec 07, task 7.5)

The automated tests cannot click the browser's toolbar, so they never get the access that click grants. They load an e2e build whose host permission for `http://127.0.0.1/*` stands in for it, and they open the side panel's page as a tab, not in the real side panel (`docs/EXTENSION_LOG.md`, spike S1 and S3). The checks below cover what only a person at a real browser can see. They settle the unverified claims of spec 07 design.md ("Unverified browser behaviour") that the spike left to them.

A human runs these checks, in Chrome and in Edge, and fills in the records at the bottom. **Do not fill in a record for someone else, and do not fill one in from memory.** Write what you saw, word for word where the check asks for the text. "Expected" says what the spec wants; if you see something else, write it down: a failed check is a useful result.

Run M1 first. If M1 fails (the panel does not open, or no audit runs), stop and record it: M2 to M4 depend on it.

The names of the browsers' own pages, menus and buttons below are what this document expects; nobody on this project has checked them against current Chrome and Edge. Where your browser uses other names or places, follow it and write the difference down (M5 collects them).

## Before you start

### What you need

- Google Chrome, and Microsoft Edge, each at version 116 or newer (the manifest's `minimum_chrome_version`). Use a profile without other extensions if you can.
- Node.js 22 and npm, and a checkout of this repository at the commit you are checking.
- About 30 minutes per browser.

### Build the extension

In the repository folder:

```sh
git log -1 --format=%H
npm ci
npm run build:ext
```

The build writes the folder `dist-ext/` and `dist-ext.zip`. Its last line reads `build-ext: release build in dist-ext/ (13 files); release check passed; dist-ext.zip is N bytes, sha256 …`. Write down the commit hash and the sha256: they name the build you checked.

Use `dist-ext/`, the release build. Never load `node_modules/.cache/ext-e2e/`: that is the test build, and its name ends in "(e2e)".

### Serve the demo pages on localhost

In a second terminal, in the repository folder:

```sh
npx vite preview --outDir src/demo --port 5199 --strictPort
```

Leave it running; stop it with Ctrl+C when you are done. It serves the repository's demo pages unchanged, for example `http://localhost:5199/cursed-bakery.html`. That is a `localhost` page, which the extension is meant to audit (07-R1.6).

### Load the extension unpacked in Chrome

1. Open `chrome://version` and write down the first line (the Chrome version) and the OS.
2. Open `chrome://extensions`.
3. Turn on Developer mode.
4. Choose "Load unpacked" and pick the `dist-ext` folder itself: the folder that holds `manifest.json`.
5. Check the new card: the name is "A11y Ghost Hunt" (not "A11y Ghost Hunt (e2e)"), the version is 0.1.0, and no error is shown. Write down the extension id on the card.
6. Choose "Details" on the card. Write down, word for word, what the page lists under permissions and under site access.
7. Pin it: open the browser's Extensions menu in the toolbar and pin A11y Ghost Hunt, so its own button shows in the toolbar.

### Load the extension unpacked in Edge

The same steps in Edge: `edge://version`, then `edge://extensions`, Developer mode, "Load unpacked", the same `dist-ext` folder, the card, "Details", and pin it from Edge's Extensions menu. Write down every place where Edge's page differs from these words. M5 needs them.

## M1. The toolbar click and the access it grants (Chrome, then Edge)

Settles U3, U4, U6, U34 and U38, and U13 under the real access (design.md); checks 07-R1.2, R1.4, R1.6 and R8.1. Run every step in Chrome, then every step in Edge.

1. Open a new tab at `http://localhost:5199/cursed-bakery.html`.
2. Click the A11y Ghost Hunt button in the toolbar, once.
   - Expected: the side panel opens beside this tab (U3, U4). It shows "Page: http://localhost:5199/cursed-bakery.html" (U34), then "Auditing...", then the Ledger with its ghosts and the Haunting Level. The automated tests saw 13 ghosts and "Haunting level 96 of 100: Cursed" for this page at 1280 px; your numbers may differ.
   - Write down: whether the panel opened; the "Page:" line as shown, or "no Page: line"; the number of ghosts and the Haunting Level; any text in the panel's alert area; about how many seconds passed from the click to the Ledger.
3. Press the panel's Haunt button. Do not click the toolbar button again.
   - Expected: it audits the same page again and shows the Ledger again (U6, 07-R1.4).
   - Write down: what the panel showed, and any alert text word for word.
4. Open the panel's developer tools: right-click inside the panel and choose "Inspect". In the Console, write down every error and warning, word for word.
5. Close the side panel. Open `http://localhost:5199/haunted-hotel.html` in a new tab. Then, without the mouse, press Alt+Shift+G.
   - Expected: the same as step 2, for this page (U38).
   - If nothing happens, open `chrome://extensions/shortcuts` (in Edge, `edge://extensions/shortcuts`) and write down the key set for A11y Ghost Hunt, if any. Set one, try again, and write down which key you set and what happened.
6. Close the side panel. In a new tab with `http://localhost:5199/seance-blog.html`, reach the A11y Ghost Hunt toolbar button with the keyboard only, and activate it with Enter or Space.
   - Expected: the same as step 2 (07-R8.1).
   - Write down: the keys you used to reach the toolbar and the button, and what happened.
7. Optional (U13): on a page of your own that holds an `<iframe>` from the same site, click the toolbar button. Write down whether ghosts inside the frame are listed (their selector has two parts) and whether "Some frames on this page could not be audited." shows.

## M2. Tabs, closing the panel and a download in the real side panel

Settles U5, U17 and U18 in the real side panel, and U30 and U31 there; checks 07-R1.3, R3.9 and R5.1.

1. In tab A, haunt `http://localhost:5199/cursed-bakery.html` as in M1 step 2. Then open a tab B with any website, and do not click the toolbar button there.
   - Expected: the panel is not shown in tab B. Back in tab A, it shows again with the same results (U5).
   - Write down what you saw in tab B and back in tab A.
2. In tab A, look at the page itself. If this build draws ghost markers on the page (rings with a ghost on the elements), close the side panel and look again.
   - Expected: the markers disappear when the panel closes (U17, 07-R3.9).
   - Write down: whether markers were drawn, and whether they disappeared. If this build draws no markers, write "no markers in this build" and go on.
3. Open the panel again in tab A (toolbar button) and choose "Download JSON", then "Download Markdown".
   - Expected: both files are saved by the browser, with no request to any server (U18).
   - Write down: the two file names, any question the browser asked, and the `"target"` object in the JSON file.
4. Press "Reduce motion" in the panel. Close the panel, and open it again from the toolbar.
   - Expected: "Reduce motion" is still pressed (U31).
   - Write down whether it was.
5. Look at the panel's heading and text.
   - Expected: the wordmark "A11y Ghost Hunt" is in the condensed display face, as on the web app, and no Console error mentions a font or the Content Security Policy (U30).
   - Write down what you saw.

## M3. A new page in the tab needs a new click

Settles U7; checks 07-R1.5.

1. Haunt `http://localhost:5199/cursed-bakery.html` (toolbar button). Then reload the tab.
   - Expected: the panel's results are gone, and it says "This tab shows a new page. Click the Ghost Hunt button in the toolbar to haunt it."
   - Write down the panel's text word for word.
2. Press Haunt in the panel, without clicking the toolbar button.
   - Write down what the panel says, word for word, including any message from the browser. This shows whether the access ends with the page (U7).
3. Click the toolbar button.
   - Expected: the new page is audited.
   - Write down the result.

## M4. Pages Ghost Hunt cannot haunt

Settles U11 and U28; checks 07-R7.1 to R7.4. For each page: open it in a tab, click the toolbar button, and write down the panel's alert text word for word. In Edge, use Edge's pages where they differ.

1. `chrome://extensions` (in Edge, `edge://extensions`).
   - Expected: "Ghost Hunt can't run on this page. Chrome and Edge keep extensions off their own pages and off the extension stores. Open a website and click the button again."
2. The Chrome Web Store, `https://chromewebstore.google.com/` (in Edge, also Edge Add-ons, `https://microsoftedge.microsoft.com/addons`).
   - Expected: the same text as in step 1.
3. `about:blank`.
   - Expected: the same text as in step 1.
4. A PDF file opened in the browser's own viewer (any PDF on the web, or a local one).
   - Expected: "Ghost Hunt audits HTML pages only." followed by a next step. In headless Chromium the extension could script a PDF tab and then answered "not HTML" (spike S5); the real PDF viewer was not measured.
5. A file on your computer: open `src/demo/cursed-bakery.html` from the repository with the browser's open-file command (a `file:///…` address). Leave "Allow access to file URLs" off, as it is after loading.
   - Expected: "To haunt files on your computer, turn on 'Allow access to file URLs' for Ghost Hunt in chrome://extensions, then click the button again."
6. Turn on "Allow access to file URLs" in the extension's "Details" page. Back on the file tab, click the toolbar button again.
   - Expected: the page is audited, and the "Page:" line starts with `file://` (07-R5.2).
   - Write down the result and the "Page:" line. Turn the setting off again afterwards.

## M5. Edge, and the README's install steps as written

Settles U27 and U40; checks 07-R10.5.

1. In a browser profile without A11y Ghost Hunt, follow the README section "Browser extension (alpha)", "Install it with Load unpacked", exactly as written, step by step, with `dist-ext.zip` (from a GitHub release if one exists, otherwise the CI artifact `extension` or the zip of your build). Do it in Chrome and in Edge.
   - Write down every word of the README that does not match what the browser shows (page names, button names, where Developer mode is), and any step you had to add.
2. In Edge, run M1, M2, M3 and M4, if you have not already, and write down every difference from Chrome.

## Records (fill in by the person who ran the checks)

Copy one block per browser. Leave a field as `TODO(you)` until you have run the step.

### Chrome

- Date and time zone: TODO(you)
- Tester: TODO(you)
- Chrome version (`chrome://version`, first line) and OS: TODO(you)
- Commit and `dist-ext.zip` sha256: TODO(you)
- Extension id; permissions and site access on "Details", word for word: TODO(you)
- M1 step 2 (panel opened? "Page:" line, ghosts, level, alert text, seconds): TODO(you)
- M1 step 3 (Haunt again): TODO(you)
- M1 step 4 (Console errors and warnings): TODO(you)
- M1 step 5 (Alt+Shift+G; shortcut page): TODO(you)
- M1 step 6 (keyboard to the toolbar button; keys used): TODO(you)
- M1 step 7 (optional, same-site frame): TODO(you)
- M2 steps 1 to 5: TODO(you)
- M3 steps 1 to 3 (texts word for word): TODO(you)
- M4 steps 1 to 6 (alert texts word for word): TODO(you)
- M5 step 1 (README differences): TODO(you)
- Problems found, and where they are filed (`docs/KNOWN_ISSUES.md` or an issue): TODO(you)

### Edge

- Date and time zone: TODO(you)
- Tester: TODO(you)
- Edge version (`edge://version`, first line) and OS: TODO(you)
- Commit and `dist-ext.zip` sha256: TODO(you)
- Extension id; permissions and site access on "Details", word for word: TODO(you)
- Differences of `edge://extensions` from the loading steps above: TODO(you)
- M1 step 2 (panel opened? "Page:" line, ghosts, level, alert text, seconds): TODO(you)
- M1 step 3 (Haunt again): TODO(you)
- M1 step 4 (Console errors and warnings): TODO(you)
- M1 step 5 (Alt+Shift+G; shortcut page): TODO(you)
- M1 step 6 (keyboard to the toolbar button; keys used): TODO(you)
- M1 step 7 (optional, same-site frame): TODO(you)
- M2 steps 1 to 5: TODO(you)
- M3 steps 1 to 3 (texts word for word): TODO(you)
- M4 steps 1 to 6 (alert texts word for word, Edge Add-ons included): TODO(you)
- M5 steps 1 and 2 (README differences; differences from Chrome): TODO(you)
- Problems found, and where they are filed: TODO(you)

After the checks, record in `docs/EXTENSION_LOG.md` which U ids each result settles, and drop or keep the limits of 07-R9.1 only with those measurements (07-R9.3).
