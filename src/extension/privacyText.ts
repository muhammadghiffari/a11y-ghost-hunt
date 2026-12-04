// The privacy and permissions statement (spec 07 Requirement 6.3, design.md "Texts"), written once.
// The side panel's PrivacySection renders it, the README's "Privacy and permissions" section repeats
// it line by line, and spec 06's section 03 imports it. tests/extension/privacyText.test.ts
// (Property 8) fails when the permissions differ from the release manifest's or the README's copy
// differs from this one. Pure: no chrome.*, no DOM.
//
// Every line says what the code does. The redaction and its limits are the owner's decision of
// 2026-12-03 and the findings of PR #19 (src/extension/content/audit.ts, redactHtml).

export interface PermissionReason {
  /** The permission as the manifest names it. */
  name: string;
  /** Why the extension asks for it, as a phrase that follows the name. */
  why: string;
}

export interface PrivacyStatement {
  permissions: readonly PermissionReason[];
  lines: readonly string[];
}

export const PRIVACY_STATEMENT: PrivacyStatement = {
  permissions: [
    {
      name: 'activeTab',
      why: 'to read the page in the tab where you click the button, only after that click and only for that page',
    },
    { name: 'scripting', why: 'to run axe-core and draw the ghosts in that page' },
    { name: 'sidePanel', why: 'to show the Ledger beside the page' },
  ],
  lines: [
    'Ghost Hunt reads a page only after you click its button in that tab.',
    'axe-core is packaged with the extension and runs inside that page.',
    'Results stay in the side panel and are gone when you close it.',
    'Nothing is sent anywhere: Ghost Hunt makes no network request of its own, and there is no account and no server.',
    "Ghost Hunt does not read or store cookies. Its own code does not read the page's storage, the values typed into forms, or network traffic.",
    'Your report stays on your device. The extension uploads nothing; you download the report and decide where it goes.',
    'Before results leave the page for the side panel, the value of every value attribute and the text of every textarea in the HTML snippets are replaced with "…".',
    "Some page content can still remain: a selector can contain a short value attribute, and snippets can contain the page's text, link and image addresses, data attributes, placeholders and option text.",
    "Reports include HTML snippets, selectors and the page's address without its query, so read a report before you share it.",
    "The only thing Ghost Hunt stores is your Reduce motion choice, in the extension's own storage.",
  ],
};

/** The sentence before the permission list. */
export const PERMISSIONS_INTRO = 'Ghost Hunt asks for these permissions, and no others:';

/** One permission as a line: "scripting: to run axe-core and draw the ghosts in that page." */
export function permissionLine(permission: PermissionReason): string {
  return `${permission.name}: ${permission.why}.`;
}

/** Every line of the statement in reading order: the permissions, then the rest. */
export function privacyLines(statement: PrivacyStatement = PRIVACY_STATEMENT): string[] {
  return [...statement.permissions.map(permissionLine), ...statement.lines];
}
