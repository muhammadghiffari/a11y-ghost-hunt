// Spec 07 task 6.3: the privacy and permissions statement against the release manifest and the
// README (Property 8, example-based over the real files).
import { describe, expect, it } from 'vitest';
import { buildManifest, EXTENSION_PERMISSIONS } from '../../src/extension/manifest';
import {
  PERMISSIONS_INTRO,
  PRIVACY_STATEMENT,
  permissionLine,
  privacyLines,
} from '../../src/extension/privacyText';
import { listItems, readRepoFile, section } from './readmeSections';

const README = readRepoFile('README.md');

describe('privacy statement', () => {
  it('Property 8: The privacy statement matches the manifest and the README', () => {
    // Feature: 07-browser-extension, Property 8
    // Validates: Requirements 6.3, 6.4
    const manifest = buildManifest('release');
    const names = PRIVACY_STATEMENT.permissions.map((p) => p.name);
    // The permissions it names are the manifest's, each once, each with a reason.
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual([...manifest.permissions].sort());
    expect([...names].sort()).toEqual([...EXTENSION_PERMISSIONS].sort());
    for (const permission of PRIVACY_STATEMENT.permissions) {
      expect(permission.why.trim(), permission.name).not.toBe('');
    }
    // The README's section is the same statement, line by line, in the same order, and no more.
    const readme = section(README, 'Privacy and permissions');
    expect(readme).toContain(PERMISSIONS_INTRO);
    expect(listItems(readme)).toEqual(privacyLines());
  });

  it('writes a permission as its name and its reason', () => {
    expect(permissionLine({ name: 'sidePanel', why: 'to show the Ledger beside the page' })).toBe(
      'sidePanel: to show the Ledger beside the page.',
    );
    expect(privacyLines().slice(0, 3)).toEqual(PRIVACY_STATEMENT.permissions.map(permissionLine));
  });

  it('says what Requirement 6.3 and the owner’s privacy decision ask it to say', () => {
    const text = PRIVACY_STATEMENT.lines.join('\n');
    for (const claim of [
      // 07-R6.3
      'only after you click its button in that tab',
      'packaged with the extension and runs inside that page',
      'stay in the side panel and are gone when you close it',
      'no account and no server',
      "the page's address without its query",
      'read a report before you share it',
      'The only thing Ghost Hunt stores is your Reduce motion choice',
      // No request, no cookies, the report stays here (07-R6.2).
      'no network request of its own',
      'does not read or store cookies',
      'Your report stays on your device',
      // The redaction (PR #19) and what it leaves.
      'the value of every value attribute and the text of every textarea',
      'a selector can contain a short value attribute',
      "the page's text, link and image addresses, data attributes, placeholders and option text",
    ]) {
      expect(text, claim).toContain(claim);
    }
  });
});
