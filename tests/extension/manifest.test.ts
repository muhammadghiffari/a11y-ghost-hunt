// Feature: 07-browser-extension, Property 1
// Validates: Requirements 1.1, 6.1, 10.2
// Example-based over the one release manifest (design.md, Property 1), written as a property so
// that a new key or a new permission fails review.
import { describe, expect, it } from 'vitest';
import { EXTENSION_PERMISSIONS } from '../../src/extension/constants';
import {
  E2E_HOST_PERMISSION,
  EXTENSION_PERMISSIONS as MANIFEST_PERMISSIONS,
  buildManifest,
} from '../../src/extension/manifest';
import { FORBIDDEN_MANIFEST_KEYS } from '../../src/extension/release';

// Requirement 6.1, word for word.
const ALLOWED = ['activeTab', 'scripting', 'sidePanel'];
const NEVER = [
  'host_permissions',
  'optional_host_permissions',
  'optional_permissions',
  'content_scripts',
  'web_accessible_resources',
  'externally_connectable',
  'content_security_policy',
];

describe('Property 1: The release manifest asks for exactly the allowed permissions', () => {
  const manifest = buildManifest('release');

  it('asks for activeTab, scripting and sidePanel, as a set, and nothing else', () => {
    expect(new Set(manifest.permissions)).toEqual(new Set(ALLOWED));
    expect(manifest.permissions).toHaveLength(ALLOWED.length);
    expect(new Set(EXTENSION_PERMISSIONS)).toEqual(new Set(ALLOWED));
    // One list: the one manifest.ts passes on to the release check is the one in constants.ts.
    expect(MANIFEST_PERMISSIONS).toBe(EXTENSION_PERMISSIONS);
  });

  it('has no host permission, content script, exposed resource, outside messaging or policy', () => {
    for (const key of NEVER) expect(Object.hasOwn(manifest, key)).toBe(false);
    // The release check of the build looks for the same keys.
    expect(new Set(FORBIDDEN_MANIFEST_KEYS)).toEqual(new Set(NEVER));
  });

  it('holds no http or https URL anywhere', () => {
    expect(JSON.stringify(manifest)).not.toMatch(/https?:\/\//i);
  });

  it('has exactly the keys of design.md, so a new key fails here first', () => {
    expect(Object.keys(manifest).sort()).toEqual(
      [
        'action',
        'background',
        'commands',
        'description',
        'manifest_version',
        'minimum_chrome_version',
        'name',
        'permissions',
        'version',
      ].sort(),
    );
    expect(manifest.manifest_version).toBe(3);
    expect(Object.keys(manifest.action)).toEqual(['default_title']); // no popup, no default_path
  });

  it('is unchanged in the e2e variant except for the test host permission and the name', () => {
    const { host_permissions: hosts, name, ...rest } = buildManifest('e2e');
    const { name: releaseName, ...releaseRest } = manifest;
    expect(rest).toEqual(releaseRest);
    expect(hosts).toEqual([E2E_HOST_PERMISSION]);
    expect(name).toBe(`${releaseName} (e2e)`);
  });
});
