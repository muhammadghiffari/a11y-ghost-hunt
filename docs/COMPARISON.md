# Ghost Hunt and URL-based accessibility scanners

This page compares the Ghost Hunt browser extension with one URL-based scanner, from what was seen on one day. It is not a test of the scanner, and the scanner may have changed since.

## What was observed on 4 December 2026

The owner of this repository looked at both tools on the public page `https://president.ac.id` on 4 December 2026. These are the owner's observations. No test in this repository repeats them, and no screenshot of them is stored here.

accessibilitychecker.org, a URL-based scanner:

- reported a score of 10/100, with "Not compliant" and "8 critical issues";
- listed 22 required manual audits;
- scans public URLs, and offers a full-domain scan;
- showed a sponsored remediation service and a free-trial prompt;
- uses axe-core, as Ghost Hunt does.

The Ghost Hunt extension audited the same public page, with no login. That run is not recorded in [docs/EXTENSION_LOG.md](EXTENSION_LOG.md): the browser, its version and the build were not written down. So it does not count as a measurement of the real toolbar click, which [TRUST.md](TRUST.md#8-browsers-what-was-measured-and-what-was-not) still lists as not measured.

## Counts are not evidence of accuracy

Both tools use axe-core, so a higher or a lower number of findings does not show that either tool is more accurate. Counts can differ for plain reasons: the axe-core version, the rules each tool runs, the page width, the state of the page at the moment of the audit, and what each tool counts as one finding.

Ghost Hunt counts one ghost per element per rule (Property 5 in [`tests/core/ghosts.test.ts`](../tests/core/ghosts.test.ts)). It runs the axe-core rules tagged `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` and `best-practice` (`AXE_TAGS` in [`src/core/constants.ts`](../src/core/constants.ts)), and every report names its axe-core version. Which rules the scanner runs and how it counts were not observed.

## What each approach can do

| | Ghost Hunt extension | The URL-based scanner, as observed |
| --- | --- | --- |
| Pages behind your login, and on localhost | Yes. It audits the page open in your tab, after you click. Measured in automated tests on `127.0.0.1`, including a page served only with a session cookie ([log](EXTENSION_LOG.md#audit-of-a-real-tab-tasks-26-and-29)). The real toolbar click is not measured yet. | No. It scans public URLs. |
| A whole domain | No. It audits one page: the one in the tab where you clicked. | Yes. It offers a full-domain scan. |
| Where the page is processed | In your browser. axe-core runs inside the page, the results go to the side panel, and the extension makes no network request ([TRUST.md, section 2](TRUST.md#2-no-network-request-from-the-extension)). | You give it a public URL and it scans that URL. Where it loads and processes the page was not observed. |
| Ads and upsell | None. There is no account and no server ([privacy statement](../README.md#privacy-and-permissions)). | A sponsored remediation service and a free-trial prompt. |
| Compliance or legal-risk score | None (see below). The Haunting Level, 0 to 100, weighs the automated findings by impact and nothing else ([`src/core/level.ts`](../src/core/level.ts)). | A score of 10/100, with "Not compliant". |
| Items that need a person | Shadows: what axe-core could not decide, listed apart and not counted in the Haunting Level. There is no checklist of manual audits. | 22 required manual audits. |
| Fix guide | In progress, in a separate task, and not finished. Today each ghost carries axe-core's rule text, its failure summary and the address of the rule's page. The web app's Exorcism applies a few deterministic fixes to HTML pasted or uploaded into the web app (spec 03), not to live pages. | Not observed. |
| Copy-paste agent prompt, and an agent skill | The agent skill is in [`skills/a11y-ghost-hunt/`](../skills/a11y-ghost-hunt/). It has a structure test and has not been tried with an agent yet. There is no copy-paste prompt on `main`. | Not observed. |

## Why Ghost Hunt gives no compliance or legal-risk score

Conformance cannot be decided by an automated tool. Many WCAG success criteria need a person's judgement, for example whether a text alternative fits its image or whether the reading order makes sense, and automated rules find only part of the problems. A score that says "compliant" or "not compliant" would claim more than the audit knows. So Ghost Hunt gives no such score, and every report ends with the sentence "Automated checks find only part of the accessibility problems on a page. This report is not a compliance statement." (`DISCLAIMER` in [`src/core/constants.ts`](../src/core/constants.ts)).

## What Ghost Hunt does worse

- It audits one page at a time. There is no whole-domain scan, and you click in each tab, and again after the page changes.
- It has no checklist of manual audits. It lists only the Shadows that axe-core could not decide.
- It takes more setup: you install it with Load unpacked, from a CI artifact or your own build. There is no store listing and no published release yet.
- It runs in Chromium browsers only (Chrome and Edge). Firefox is untested and not supported.
- It is an alpha. The real toolbar click, the real side panel, Microsoft Edge and Chrome 116 have not been measured.
- It cannot audit frames from another origin or closed shadow roots.
- It keeps no history: the results are gone when you close the side panel, unless you download the report.
- The fix guide is not finished, and there is no copy-paste prompt on `main`.
- A report can still contain text and addresses from the page, so you have to read it before you share it.
- Its markers add one element to the page, and the page's own scripts can see it.
