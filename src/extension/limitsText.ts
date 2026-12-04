// What Ghost Hunt can't do (spec 07 Requirement 9.1, design.md "Texts"), written once. The side
// panel's LimitsSection renders it, the README's "What the extension can't do" section repeats it
// line by line, and spec 06's section 03 imports it. tests/extension/limitsText.test.ts
// (Property 11) checks that it holds every limit of Requirement 9.1 as written there, that the
// README holds every line, and that no copy claims compliance. A limit is removed or weakened only
// with a measurement recorded in docs/EXTENSION_LOG.md (07-R9.3). Pure: no chrome.*, no DOM.

export const LIMITS: readonly string[] = [
  // Requirement 9.1, word for word.
  'It is built for Chromium browsers only (Chrome and Edge, Manifest V3) and its automated tests run in Chromium. Firefox is untested and not supported.',
  'You have to click the Ghost Hunt button in each tab, and again after the page changes.',
  'Frames from another site may not be auditable, ghosts inside frames get no marker, and closed shadow roots are not audited.',
  'Automated checks find only part of the accessibility problems on a page. A clean audit is not a certificate.',
  "The markers add one hidden element to the page, and the page's own scripts can see it.",
  'Markers can be hidden or shifted on pages that zoom or transform their root element, or that show dialogs above everything else.',
  "Chrome's and Edge's own pages, the extension stores and PDF files cannot be haunted.",
  // The alpha (gate decision in docs/EXTENSION_LOG.md) and what no test has measured yet.
  "This is an alpha. The real toolbar click and the access it grants, Microsoft Edge, and Chrome 116 as the oldest supported version have not been measured; the automated tests open the side panel's page as a tab, on a local test server.",
];
