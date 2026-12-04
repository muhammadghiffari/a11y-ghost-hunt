// Spec 07 task 0, kept green by tasks 1 and 2: the spike's probe content script. Task 1 replaced
// the rest of the throwaway extension (manifest, service worker, panel) with the real build.
// The probe stays after task 2.6 because the spike's marker checks (S2, S7) need a marker, and
// the real Overlay is task 3.4; the real content.js is covered by audit.spec.ts. It is never
// part of a build: probeCopy() adds it to a copy of a build, for the spike only.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { INJECTED_FILES, OVERLAY_TAG, PANEL_PORT_NAME } from '../../../src/extension/constants';
import { AXE_RUN_OPTIONS } from '../../../src/extension/content/audit';

/** content.js, the file the real panel injects after axe-core. */
const CONTENT_FILE = INJECTED_FILES[1];

// Top frame only, one listener, axe-core with the options of design.md (AXE_RUN_OPTIONS, written
// in as JSON), one marker in a closed shadow root styled only with style.setProperty, removed
// when the port disconnects. Sub-frames only need axe-core itself. Plain JavaScript, because it
// is injected as a file.
const PROBE_JS = `(function () {
  'use strict';
  if (window !== window.top) return;
  if (globalThis.__ghostHuntSpikeProbe) return;
  globalThis.__ghostHuntSpikeProbe = true;
  var OVERLAY_TAG = ${JSON.stringify(OVERLAY_TAG)};
  var PORT_NAME = ${JSON.stringify(PANEL_PORT_NAME)};
  var OPTIONS = ${JSON.stringify(AXE_RUN_OPTIONS)};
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
    if (port.name !== PORT_NAME || !port.sender || port.sender.id !== chrome.runtime.id) return;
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

/**
 * Copies a build to `outDir` and adds probe.js; `editManifest` may change the copy's manifest
 * (the spike's <all_urls> variant, S5). The build itself is left as it is.
 *
 * The copy leaves out content.js. The real panel audits its tab as soon as it opens (task 2.9),
 * and content.js listens for the same port name as the probe, so both would answer the spike's
 * haunt and two axe-core runs would share the page. Without content.js the panel's own
 * injection fails, and only the spike's driver and the probe touch the page, as they did when
 * the spike was measured.
 */
export function probeCopy(
  buildDir: string,
  outDir: string,
  editManifest?: (manifest: Record<string, unknown>) => Record<string, unknown>,
): void {
  rmSync(outDir, { recursive: true, force: true });
  cpSync(buildDir, outDir, { recursive: true });
  rmSync(join(outDir, CONTENT_FILE), { force: true });
  writeFileSync(join(outDir, 'probe.js'), PROBE_JS);
  if (editManifest !== undefined) {
    const path = join(outDir, 'manifest.json');
    const manifest = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
    writeFileSync(path, `${JSON.stringify(editManifest(manifest), null, 2)}\n`);
  }
}
