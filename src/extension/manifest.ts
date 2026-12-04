// The extension's manifest, typed (spec 07 design.md, "Manifest (release)"). Only the build reads
// this file: scripts/build-ext.mjs writes the release or the e2e variant as manifest.json, so no
// bundled file has a reason to contain the e2e host permission. Pure: no chrome.*, no DOM.

/** The only permissions the release asks for (07-R6.1). Moved to constants.ts by the integration task. */
export const EXTENSION_PERMISSIONS = ['activeTab', 'scripting', 'sidePanel'] as const;

/**
 * The test server's host. In the e2e build it stands in for the activeTab Grant on that host
 * only (design.md, "Testing the click"); it covers every port of 127.0.0.1 (spike S3).
 */
export const E2E_HOST_PERMISSION = 'http://127.0.0.1/*';

/** Added to the e2e build's name, so it can never pass for the release (Property 12). */
export const E2E_NAME_SUFFIX = ' (e2e)';

export type ManifestVariant = 'release' | 'e2e';

export interface ExtensionManifest {
  manifest_version: 3;
  name: string;
  version: string;
  description: string;
  minimum_chrome_version: string;
  permissions: string[];
  host_permissions?: string[];
  background: { service_worker: string; type: 'module' };
  action: { default_title: string };
  commands: {
    _execute_action: { suggested_key: { default: string }; description: string };
  };
}

/**
 * The release manifest of design.md. No host_permissions, content_scripts,
 * web_accessible_resources, externally_connectable, optional_* or content_security_policy
 * (07-R1.1, R6.1); no side_panel.default_path, so a panel exists only for a tab where the user
 * clicked; no popup, so the click reaches action.onClicked.
 */
function releaseManifest(): ExtensionManifest {
  return {
    manifest_version: 3,
    name: 'A11y Ghost Hunt',
    version: '0.1.0',
    description:
      'Haunt the page in this tab: every accessibility violation axe-core finds becomes a ghost on its element.',
    minimum_chrome_version: '116',
    permissions: [...EXTENSION_PERMISSIONS],
    background: { service_worker: 'background.js', type: 'module' },
    action: { default_title: 'Haunt this page with Ghost Hunt' },
    commands: {
      _execute_action: {
        suggested_key: { default: 'Alt+Shift+G' },
        description: 'Haunt this page',
      },
    },
  };
}

/**
 * The manifest for one build. The e2e variant is the release plus the test host's permission and
 * " (e2e)" in its name, and nothing else (07-R10.4).
 */
export function buildManifest(variant: ManifestVariant): ExtensionManifest {
  const release = releaseManifest();
  if (variant === 'release') return release;
  return {
    ...release,
    name: `${release.name}${E2E_NAME_SUFFIX}`,
    host_permissions: [E2E_HOST_PERMISSION],
  };
}
