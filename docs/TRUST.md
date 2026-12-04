# Why you can trust the Ghost Hunt extension

Each statement below says where you can check it: the code, a test you can run, or a measurement recorded in [docs/EXTENSION_LOG.md](EXTENSION_LOG.md). None of it goes further than those show. The extension is an alpha, and section 8 lists what has been measured and what has not.

The commands assume a checkout of this repository after `npm ci`.

## 1. Three permissions, and no host permissions in the release

The release manifest asks for these permissions and no others. The reasons are the ones in the [privacy statement](../src/extension/privacyText.ts), which the side panel and the README show.

| Permission | Why the extension needs it |
| --- | --- |
| `activeTab` | to read the page in the tab where you click the button, only after that click and only for that page |
| `scripting` | to run axe-core and draw the ghosts in that page |
| `sidePanel` | to show the Ledger beside the page |

The release has no `host_permissions`, and none of `optional_host_permissions`, `optional_permissions`, `content_scripts`, `web_accessible_resources`, `externally_connectable` or `content_security_policy`. Its manifest holds no `http` or `https` address.

Where to check:

- The manifest itself: `releaseManifest` in [`src/extension/manifest.ts`](../src/extension/manifest.ts), and `manifest.json` inside the zip (`unzip -p dist-ext.zip manifest.json`).
- Property 1, [`tests/extension/manifest.test.ts`](../tests/extension/manifest.test.ts): exactly these three permissions, none of the keys above, no address, and no manifest key beyond the list in design.md.
- The release check: `checkReleaseBundle` in [`src/extension/release.ts`](../src/extension/release.ts). `npm run build:ext` runs it before it writes the zip, and writes no zip when it finds other permissions, one of the keys above, "(e2e)" in the name, an address in the manifest, or a file that contains the test host pattern, the e2e build flag, `onMessageExternal` or `onConnectExternal`. Property 12, [`tests/extension/releaseBuilds.test.ts`](../tests/extension/releaseBuilds.test.ts), builds the release and runs the check on it.
- Property 8, [`tests/extension/privacyText.test.ts`](../tests/extension/privacyText.test.ts): the privacy statement names exactly the manifest's permissions, and the README repeats it line by line.
- Measured: with the release build and no click, the browser refused to run a script in a test page: "Cannot access contents of the page. Extension manifest must request permission to access the respective host." (spike S3, [Spike results](EXTENSION_LOG.md#spike-results-task-0), Thu 3 Dec 2026).

The automated browser tests use an e2e build instead. It is the release plus `host_permissions: ["http://127.0.0.1/*"]` for the test server, which stands in for your click, and " (e2e)" in its name. It is never zipped, the release check rejects it, and every file except `manifest.json` is the same as the release's, byte for byte (Property 12).

## 2. No network request from the extension

The privacy statement says: "Nothing is sent anywhere: Ghost Hunt makes no network request of its own, and there is no account and no server."

How the code keeps to it:

- axe-core is packaged with the extension. [`scripts/build-ext.mjs`](../scripts/build-ext.mjs) copies `axe.min.js` unchanged from the pinned `axe-core` 4.14.1 package.
- axe-core runs with `preload: false` (`AXE_RUN_OPTIONS` in [`src/extension/content/audit.ts`](../src/extension/content/audit.ts)). With preload on, axe-core 4.14.1 fetches stylesheets from other origins with `XMLHttpRequest` (read in its source, and seen in the positive control below).
- The service worker, [`src/extension/background.ts`](../src/extension/background.ts), opens the side panel when you click the toolbar button, and does nothing else.

Measured by the request recorder, [`tests/e2e/extension/requests.spec.ts`](../tests/e2e/extension/requests.spec.ts) (U25 in [docs/EXTENSION_LOG.md](EXTENSION_LOG.md#request-recorder-task-65-u25-measured)). The log records its runs in CI run 47269270089 (commit d2ad926) and in the sandbox on Fri 4 Dec 2026 at about 10:40 UTC. It also passed on `main` at c733694 in CI run 47343787745 (Fri 4 Dec 2026, 13:33 UTC), whose `e2e` job log prints the same values on its `[requests]` line.

What the test did:

- Two recorders ran side by side: Playwright's request events for pages and service workers, and a route on every `http`, `https`, `ws` and `wss` address. The tab and the panel also logged WebSockets.
- The test page links a stylesheet from another origin, served with `Cache-Control: no-store`, so a second fetch of it would reach the route.
- The measured steps: opening the panel (injection, the audit and the markers), "Show on page", a filter change, "Clear ghosts from the page", and both downloads.

What was observed:

- In those steps: 0 network request events, 0 routed requests, 0 WebSockets and no favicon request. The only loads were 6 `chrome-extension:` files of the panel itself.
- Positive controls afterwards: a `fetch` from the service worker, one from the panel and one from the extension's isolated world in the tab were each seen by both recorders, and axe-core run again with `preload: true` fetched the stylesheet again. So the recorders do see the extension's requests.

What was not observed, so it is not claimed:

- the real side panel container, the release build and the real click (the e2e build's host permission stood in for the click);
- requests the browser makes for itself outside any page or worker, and DNS prefetch or preconnect, which raise no request event;
- pages unlike the test page: frames with their own resources, and media that the axe-core rule `no-autoplay-audio` would load;
- Edge.

## 3. Nothing from the page is stored

The audit results exist only in the side panel: "Results stay in the side panel and are gone when you close it." The one thing the extension stores is your Reduce motion choice: the key `ghost-hunt-motion`, with the value `reduced` or `full`, in the panel's `localStorage`. That is the extension's own storage, not the page's.

Where to check:

- `grep -rnE "localStorage|sessionStorage|indexedDB|chrome\.storage|document\.cookie" src/` finds one file, [`src/ui/state/useMotionPreference.ts`](../src/ui/state/useMotionPreference.ts).
- Measured: clicking Reduce motion stored `reduced` under `ghost-hunt-motion` (U31, [Re-run on the real builds](EXTENSION_LOG.md#re-run-on-the-real-builds-task-1), Thu 3 Dec 2026).
- Cookies: "Ghost Hunt does not read or store cookies." Measured on a page served only with a session cookie: the extension audited it, and the report did not contain the cookie value ([Audit of a real tab](EXTENSION_LOG.md#audit-of-a-real-tab-tasks-26-and-29), Fri 4 Dec 2026; [`tests/e2e/extension/audit.spec.ts`](../tests/e2e/extension/audit.spec.ts)).
- A report is saved only when you choose "Download JSON" or "Download Markdown", as a download that you keep or delete like any other file.

## 4. What leaves the page, and what is redacted

Before the results leave the page for the side panel, the content script copies only the fields the report needs, and in every HTML snippet it replaces the value of every `value` attribute and the text of every `textarea` with "…". If the replacement has not settled after a fixed number of rounds, the whole snippet becomes "…".

- Code: `toRunnerPayload` and `redactHtml` in [`src/extension/content/audit.ts`](../src/extension/content/audit.ts).
- Tests: [`tests/extension/content/audit.test.ts`](../tests/extension/content/audit.test.ts) (examples, and Property 2, which plants secrets in value attributes and textareas, 1000 runs), and [`tests/extension/content/audit.jsdom.test.ts`](../tests/extension/content/audit.jsdom.test.ts), which reads the output back with an HTML parser.

Not redacted, so a report can still contain:

- selectors, and a selector can contain a short value attribute;
- the page's text, link and image addresses, data attributes, placeholders and option text, inside the snippets;
- the page's address: its origin and path, without the query and the fragment (Property 7 in [`tests/extension/tabTarget.test.ts`](../tests/extension/tabTarget.test.ts), and [`tests/e2e/extension/export.spec.ts`](../tests/e2e/extension/export.spec.ts)).

**Read a report before you share it. It can contain text and addresses from the page.** The side panel says the same next to the download buttons (`REPORT_NOTE` in [`src/extension/panel/state/panelText.ts`](../src/extension/panel/state/panelText.ts)).

## 5. Check the zip yourself

The `build` job of [`.github/workflows/gate.yml`](../.github/workflows/gate.yml) runs `npm run build:ext` and uploads `dist-ext.zip` as the artifact `extension`. The last line of that step names the zip's sha256:

```text
build-ext: release build in dist-ext/ (13 files); release check passed; dist-ext.zip is N bytes, sha256 …
```

To check that a zip is what this source builds:

1. Open the CI run of the commit you want, the job `build`, the step `npm run build:ext`, and copy the sha256 from that line.
2. Download the artifact `extension` from the same run. It arrives as a zip that holds `dist-ext.zip`; unzip it once.
3. Run `sha256sum dist-ext.zip` (on macOS: `shasum -a 256 dist-ext.zip`). It must print the same hash.
4. Build it yourself: `git checkout <commit>`, `npm ci`, `npm run build:ext`. The last line prints your build's hash, and it must match too.
5. To check the packaged axe-core, compare `unzip -p dist-ext.zip axe.min.js | sha256sum` with `sha256sum node_modules/axe-core/axe.min.js`.

Why the hashes can match: `zipFiles` in [`src/extension/release.ts`](../src/extension/release.ts) sorts the entries, gives every entry the same date (1 January 1980), deflates at level 9 and writes no extra fields and no comment. Its comment says that the same files give the same bytes with the same Node.js version. Property 12 checks that two builds of the same tree give byte-identical zips.

Recorded comparisons:

| Commit | CI | Local build | Result |
| --- | --- | --- | --- |
| 66e0f87 | run 47231709430, Fri 4 Dec 2026 about 00:15 UTC | the sandbox build of the same commit | the same bytes, sha256 `a721e95c…` ([CI run](EXTENSION_LOG.md#ci-run-github-actions-pr-20)) |
| c733694 (`main`) | run 47343787745, Fri 4 Dec 2026 13:26 UTC, Node 22.23.5 | Kiro cloud sandbox, Fri 4 Dec 2026 about 14:30 UTC, Node 22.23.4, branch `feat/skill-trust` at 2a5b3ed (c733694 plus the skill files and their test, nothing that is built) | the CI log line, the `dist-ext.zip` inside the downloaded artifact and the local build all had sha256 `74056479d227edf47b5af8a8cfcd7ad57dfd269fa1b030fef1711ef6e9c45755`; the packaged `axe.min.js` had the same sha256 as the one in `node_modules` |

Limits:

- Node.js versions other than 22.23.4 and 22.23.5 were not compared.
- Before the scripts were minified, the build depended on the checkout's path. Since then the build gave the same hash in two checkouts ([Build hardening](EXTENSION_LOG.md#build-hardening-proposals-9-and-14)).
- No GitHub release has been published yet, so there is no release zip to check.

## 6. Review the source

What the zip holds, and what each file is built from:

| File in the zip | Built from |
| --- | --- |
| `manifest.json` | `buildManifest('release')` in [`src/extension/manifest.ts`](../src/extension/manifest.ts) |
| `background.js` | [`src/extension/background.ts`](../src/extension/background.ts), bundled and minified by esbuild |
| `content.js` | [`src/extension/content/main.ts`](../src/extension/content/main.ts) and what it imports (the audit, the Overlay, `src/core`, zod), bundled and minified by esbuild |
| `panel.html`, `assets/panel-*.js`, `assets/panel-*.css` | [`src/extension/panel/`](../src/extension/panel/) with the shared parts of `src/ui` and `src/core`, built by Vite |
| `assets/*.woff2` | the self-hosted fonts of the `@fontsource` packages |
| `axe.min.js` | `node_modules/axe-core/axe.min.js`, unchanged |
| `NOTICES.txt`, `LICENSE` | the third-party licenses the build collects, and this repository's MIT license |

The scripts are minified. Read the TypeScript, then rebuild and compare the hashes (section 5). Places to start:

- [`src/extension/manifest.ts`](../src/extension/manifest.ts): everything the extension asks for.
- [`src/extension/background.ts`](../src/extension/background.ts): the whole service worker, 17 lines.
- [`src/extension/panel/state/panelBrowser.ts`](../src/extension/panel/state/panelBrowser.ts): the one `chrome.scripting.executeScript` call, which injects the files `axe.min.js` and `content.js`.
- [`src/extension/content/audit.ts`](../src/extension/content/audit.ts): what leaves the page, and the redaction.
- [`src/extension/release.ts`](../src/extension/release.ts) and [`scripts/build-ext.mjs`](../scripts/build-ext.mjs): the release check and the zip.
- [`src/extension/privacyText.ts`](../src/extension/privacyText.ts) and [`src/extension/limitsText.ts`](../src/extension/limitsText.ts): the privacy statement and the limits, tested against the manifest, the README and spec 07 (Properties 8 and 11).

## 7. What the extension cannot see

- **Closed shadow roots.** They are not audited. Measured: axe-core found the image without `alt` in an open shadow root and not the one in a closed shadow root (spike S4, [Spike results](EXTENSION_LOG.md#spike-results-task-0)).
- **Frames from another origin.** They are skipped. Measured: the injection ran in the top frame and the same-origin frame, not in the frame from another origin, which appeared as a `frame-tested` Shadow, and the panel said "Some frames on this page could not be audited." (spike S4; the frames test in [`tests/e2e/extension/audit.spec.ts`](../tests/e2e/extension/audit.spec.ts)). Ghosts inside frames get no marker.
- **Other tabs and pages.** The extension reads only the tab where you clicked, after the click. The release build was refused without a click (section 1). The real click itself is not measured.
- **Pages it cannot run on.** The browser refused `chrome://version/` and `about:blank`. PDF and SVG documents get "Ghost Hunt audits HTML pages only." ([failure states](EXTENSION_LOG.md#task-53-the-panels-failure-states-testse2eextensionfailuresspects), [`tests/e2e/extension/audit.spec.ts`](../tests/e2e/extension/audit.spec.ts)). The extension stores: not measured.

## 8. Browsers: what was measured and what was not

Measured: every browser test ran in Chrome for Testing 159.0.8154.6 (Playwright 1.65.1, Chromium revision 1255), headless, launched with `channel: 'chromium'`, on Linux x86_64, with the e2e build and the side panel's page opened as a tab. The runs were in the Kiro cloud sandbox (Amazon Linux 2023) and on GitHub Actions (`ubuntu-latest`), both with two flags the sandbox needs (no crashpad, and the network service in the browser process). Dates: the spike on Thu 3 Dec 2026, 23:00 to 23:22 UTC; CI run 47231709430 on Fri 4 Dec 2026, about 00:15 UTC; the later runs on Fri 4 Dec 2026 between about 01:20 and 10:45 UTC ([docs/EXTENSION_LOG.md](EXTENSION_LOG.md)).

Not measured, as the log records it:

| Not measured | Where the log says so | Date of the entry |
| --- | --- | --- |
| Headed mode: only headless was tried | Spike results | Thu 3 Dec 2026 |
| The real toolbar click and the access it grants, and the keyboard shortcut reaching the extension | Spike S3 and U3, U4, U6, U7, U38; Audit of a real tab; Request recorder | Thu 3 and Fri 4 Dec 2026 |
| The real side panel container | Spike S6, S7 and U5, U17, U18, U30, U31; Side panel accessibility; Request recorder | Thu 3 and Fri 4 Dec 2026 |
| Microsoft Edge, its own pages and the Edge Add-ons pages | Spike S5; Injection errors; Request recorder | Thu 3 and Fri 4 Dec 2026 |
| The Chrome Web Store pages | Spike S5 and U11; Injection errors | Thu 3 and Fri 4 Dec 2026 |
| Headed Chrome with its real PDF viewer | U11 | Thu 3 Dec 2026 |
| The browser's default process model (the network service in its own process) | Spike results | Thu 3 Dec 2026 |
| Whether CI needs the two sandbox flags | CI run (GitHub Actions, PR #20) | Fri 4 Dec 2026 |
| The operating system's own reduced-motion setting | Side panel accessibility, task 7.3 | Fri 4 Dec 2026 |

Also not measured: Chrome 116, the oldest version the manifest names (the alpha line of [`src/extension/limitsText.ts`](../src/extension/limitsText.ts), from the gate decision in the log). Firefox is untested and not supported.

The manual checks M1 to M5 in [docs/MANUAL_EXTENSION_CHECK.md](MANUAL_EXTENSION_CHECK.md) cover the real click, the real side panel and Edge. Nobody has run them yet ([Manual checks written](EXTENSION_LOG.md#manual-checks-written-task-75), Fri 4 Dec 2026).
