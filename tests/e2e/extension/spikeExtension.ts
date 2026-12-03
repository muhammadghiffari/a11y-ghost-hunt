// Spec 07 task 0: the throwaway spike extension. It is the smallest extension that can answer
// the spike's questions: the manifest of design.md (release and e2e variants), the service
// worker of design.md, a panel page that injects axe-core and a probe content script into a
// tab, connects a port and prints the ghost count. Task 1 replaces it with the real build.
// The files are written as strings because the repo lints every .js file as TypeScript.
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** 'all-urls' exists only in the spike, to tell restricted pages from missing permissions (S5). */
export type Variant = 'release' | 'e2e' | 'all-urls';

/** The test host's permission, which stands in for the activeTab Grant in the e2e build only. */
export const SPIKE_E2E_HOST_PERMISSION = 'http://127.0.0.1/*';

export function spikeManifest(variant: Variant): Record<string, unknown> {
  const release = {
    manifest_version: 3,
    name: 'A11y Ghost Hunt',
    version: '0.1.0',
    description:
      'Haunt the page in this tab: every accessibility violation axe-core finds becomes a ghost on its element.',
    minimum_chrome_version: '116',
    permissions: ['activeTab', 'scripting', 'sidePanel'],
    background: { service_worker: 'background.js', type: 'module' },
    action: { default_title: 'Haunt this page with Ghost Hunt' },
    commands: {
      _execute_action: {
        suggested_key: { default: 'Alt+Shift+G' },
        description: 'Haunt this page',
      },
    },
  };
  if (variant === 'release') return release;
  if (variant === 'all-urls') {
    return { ...release, name: `${release.name} (spike)`, host_permissions: ['<all_urls>'] };
  }
  return {
    ...release,
    name: `${release.name} (e2e)`,
    host_permissions: [SPIKE_E2E_HOST_PERMISSION],
  };
}

// design.md, "Service worker": both calls start in the same task as the click.
const BACKGROUND_JS = `chrome.action.onClicked.addListener((tab) => {
  if (tab.id === undefined) return;
  void chrome.sidePanel.setOptions({ tabId: tab.id, path: 'panel.html?tab=' + String(tab.id), enabled: true });
  void chrome.sidePanel.open({ tabId: tab.id });
});
`;

const PANEL_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Ghost Hunt spike panel</title>
    <link rel="stylesheet" href="panel.css" />
  </head>
  <body>
    <main>
      <h1>Ghost Hunt spike panel</h1>
      <p id="count">Not haunted yet.</p>
      <p id="styled" style="color: rgb(1, 2, 3)">Inline style attribute</p>
    </main>
    <script type="module" src="panel.js"></script>
  </body>
</html>
`;

// A self-hosted font, to see whether the default extension-page policy loads it (U30).
const PANEL_CSS = `@font-face {
  font-family: 'Spike Geist';
  src: url('geist.woff2') format('woff2-variations');
  font-display: block;
}
body { font-family: 'Spike Geist', sans-serif; }
`;

// The panel side of the pipeline: inject files, connect a port to frame 0, post haunt with a
// run id, print the ghost count. The test drives it through window.spike.
const PANEL_JS = `const violations = [];
window.addEventListener('securitypolicyviolation', (e) => {
  violations.push({ directive: e.violatedDirective, blocked: e.blockedURI });
});
const tabId = Number(new URLSearchParams(location.search).get('tab'));
const out = document.getElementById('count');
let port = null;
let disconnects = 0;

function newRunId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function inject(allFrames) {
  const target = allFrames ? { tabId, allFrames: true } : { tabId, frameIds: [0] };
  try {
    const results = await chrome.scripting.executeScript({ target, files: ['axe.min.js', 'probe.js'] });
    return { ok: true, frameIds: results.map((r) => r.frameId).sort((a, b) => a - b) };
  } catch (error) {
    return { ok: false, message: String((error && error.message) || error) };
  }
}

function haunt() {
  return new Promise((resolve) => {
    if (port === null) {
      port = chrome.tabs.connect(tabId, { name: 'ghost-hunt-panel', frameId: 0 });
      port.onDisconnect.addListener(() => {
        disconnects += 1;
        port = null;
      });
    }
    const runId = newRunId();
    const current = port;
    const timer = setTimeout(() => resolve({ type: 'timeout' }), 30000);
    const onMessage = (message) => {
      if (!message || message.runId !== runId) return;
      clearTimeout(timer);
      current.onMessage.removeListener(onMessage);
      if (message.type === 'result') {
        const count = message.violations.reduce((n, rule) => n + rule.nodes.length, 0);
        out.textContent = 'Ghosts: ' + String(count);
      }
      resolve(message);
    };
    current.onMessage.addListener(onMessage);
    current.postMessage({ type: 'haunt', runId });
  });
}

async function tabUrl() {
  try {
    const tab = await chrome.tabs.get(tabId);
    return { ok: true, url: tab.url === undefined ? null : tab.url };
  } catch (error) {
    return { ok: false, message: String((error && error.message) || error) };
  }
}

window.spike = { inject, haunt, tabUrl, cspViolations: () => violations.slice(), disconnects: () => disconnects };
document.documentElement.dataset.spikeReady = 'true';
`;

// The probe content script: top frame only, one listener, runs axe-core with the options of
// design.md, draws one marker in a closed shadow root styled only with style.setProperty, and
// removes it when the port disconnects. Sub-frames only need axe-core itself.
const PROBE_JS = `(function () {
  'use strict';
  if (window !== window.top) return;
  if (globalThis.__ghostHuntSpikeProbe) return;
  globalThis.__ghostHuntSpikeProbe = true;
  var OVERLAY_TAG = 'ghost-hunt-overlay';
  var OPTIONS = {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    resultTypes: ['violations', 'incomplete'],
    preload: false,
    elementRef: true,
    pingWaitTime: 500,
    frameWaitTime: 10000
  };
  var host = null;

  function css(el, props) {
    Object.keys(props).forEach(function (name) {
      el.style.setProperty(name, props[name], 'important');
    });
  }

  function clear() {
    if (host !== null) host.remove();
    host = null;
  }

  function drawMarker(element) {
    clear();
    host = document.createElement(OVERLAY_TAG);
    host.setAttribute('aria-hidden', 'true');
    css(host, { all: 'initial' });
    css(host, {
      position: 'absolute', 'inset-block-start': '0', 'inset-inline-start': '0', width: '0', height: '0',
      overflow: 'visible', 'z-index': '2147483647', 'pointer-events': 'none', contain: 'style'
    });
    var root = host.attachShadow({ mode: 'closed' });
    var r = element.getBoundingClientRect();
    var left = Math.round(r.left + window.scrollX + r.width / 2) - 24;
    var top = Math.round(r.top + window.scrollY + r.height / 2) - 24;
    var outer = document.createElement('div');
    css(outer, {
      position: 'absolute', left: '0', top: '0', transform: 'translate(' + left + 'px, ' + top + 'px)',
      'box-sizing': 'border-box', width: '48px', height: '48px', border: '2px solid #FFFFFF', 'pointer-events': 'none'
    });
    var ring = document.createElement('div');
    css(ring, { 'box-sizing': 'border-box', width: '44px', height: '44px', border: '2px solid #0B0A12', 'pointer-events': 'none' });
    var impact = document.createElement('div');
    css(impact, { 'box-sizing': 'border-box', width: '40px', height: '40px', border: '3px solid #FF6B81', 'pointer-events': 'none' });
    ring.appendChild(impact);
    outer.appendChild(ring);
    root.appendChild(outer);
    document.documentElement.appendChild(host);
    return { left: left, top: top, size: 48 };
  }

  function summary(rules) {
    return rules.map(function (rule) {
      return {
        id: rule.id,
        impact: rule.impact || null,
        nodes: rule.nodes.map(function (node) {
          return { target: node.target, hasElement: Boolean(node.element) };
        })
      };
    });
  }

  chrome.runtime.onConnect.addListener(function (port) {
    if (port.name !== 'ghost-hunt-panel' || !port.sender || port.sender.id !== chrome.runtime.id) return;
    var busy = false;
    port.onDisconnect.addListener(clear);
    port.onMessage.addListener(function (message) {
      if (!message || message.type !== 'haunt' || typeof message.runId !== 'string') return;
      if (busy) {
        port.postMessage({ type: 'error', runId: message.runId, code: 'BUSY' });
        return;
      }
      busy = true;
      var started = performance.now();
      axe.run({ exclude: [OVERLAY_TAG] }, OPTIONS).then(function (results) {
        var first = null;
        results.violations.forEach(function (rule) {
          rule.nodes.forEach(function (node) {
            if (first === null && node.element) first = node.element;
          });
        });
        var marker = first === null ? null : drawMarker(first);
        port.postMessage({
          type: 'result', runId: message.runId, href: location.href, axeVersion: axe.version,
          ms: Math.round(performance.now() - started),
          violations: summary(results.violations), incomplete: summary(results.incomplete), marker: marker
        });
      }, function (error) {
        port.postMessage({
          type: 'error', runId: message.runId, code: 'AXE_FAILED',
          message: String((error && error.message) || error).slice(0, 300)
        });
      }).then(function () {
        busy = false;
      });
    });
  });
})();
`;

/** Writes the throwaway extension for one variant into `dir`, replacing what was there. */
export function writeSpikeExtension(dir: string, variant: Variant): void {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(spikeManifest(variant), null, 2)}\n`);
  writeFileSync(join(dir, 'background.js'), BACKGROUND_JS);
  writeFileSync(join(dir, 'panel.html'), PANEL_HTML);
  writeFileSync(join(dir, 'panel.css'), PANEL_CSS);
  writeFileSync(join(dir, 'panel.js'), PANEL_JS);
  writeFileSync(join(dir, 'probe.js'), PROBE_JS);
  copyFileSync('node_modules/axe-core/axe.min.js', join(dir, 'axe.min.js'));
  copyFileSync(
    'node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2',
    join(dir, 'geist.woff2'),
  );
}

export interface BundleFile {
  path: string;
  text: string;
}

/**
 * First version of checkReleaseBundle (S3 c): the problems that make a bundle unfit for
 * release. Task 1.2 writes the real one in src/extension/release.ts.
 */
export function spikeCheckReleaseBundle(
  manifest: Record<string, unknown>,
  files: readonly BundleFile[],
): string[] {
  const problems: string[] = [];
  const allowed = ['activeTab', 'scripting', 'sidePanel'];
  const permissions = Array.isArray(manifest['permissions']) ? manifest['permissions'] : [];
  const same =
    permissions.length === allowed.length && allowed.every((p) => permissions.includes(p));
  if (!same) problems.push(`permissions are ${JSON.stringify(permissions)}`);
  if ('host_permissions' in manifest) {
    problems.push(`host_permissions: ${JSON.stringify(manifest['host_permissions'])}`);
  }
  const name = typeof manifest['name'] === 'string' ? manifest['name'] : '';
  if (name.includes('(e2e)')) problems.push(`name: ${name}`);
  for (const file of files) {
    if (file.text.includes(SPIKE_E2E_HOST_PERMISSION)) {
      problems.push(`${file.path} contains ${SPIKE_E2E_HOST_PERMISSION}`);
    }
  }
  return problems;
}
