// Spec 07 task 3.5 (the Overlay part): the entry overlay.spec.ts bundles with esbuild and injects,
// as a file, into the test page with chrome.scripting.executeScript, so it runs in the extension's
// isolated world as content.js will. It does what content/main.ts will do for a haunt (axe.run,
// toRunnerPayload, mapResults) and hands the result to the real Overlay; the spec drives it with
// small executeScript calls. It never ships: no build reads tests/.
import { mapResults } from '../../../src/core/ghosts';
import {
  AXE_CONTEXT,
  AXE_RUN_OPTIONS,
  toRunnerPayload,
  type AxeLikeRule,
} from '../../../src/extension/content/audit';
import {
  createOverlay,
  measureElement,
  removeOnDisconnect,
  type OverlayCounts,
} from '../../../src/extension/content/overlay';
import { HARNESS_GLOBAL, HARNESS_PORT, type HarnessApi } from './overlayHarnessApi';

/** axe-core, injected as axe.min.js before this file. */
declare const axe: {
  version: string;
  run(
    context: unknown,
    options: unknown,
  ): Promise<{ violations: AxeLikeRule[]; incomplete: AxeLikeRule[] }>;
};

let counts: OverlayCounts = { drawn: 0, hiddenByCap: 0, unpositioned: 0 };
const overlay = createOverlay(document, {
  onCounts: (next) => {
    counts = next;
  },
});

const harness: HarnessApi = {
  async haunt() {
    const results = await axe.run(AXE_CONTEXT, AXE_RUN_OPTIONS);
    const { payload, elements } = toRunnerPayload(
      {
        axeVersion: axe.version,
        documentHeight: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
        violations: results.violations,
        incomplete: results.incomplete,
      },
      measureElement,
    );
    const { ghosts } = mapResults(payload);
    counts = overlay.setGhosts(ghosts, elements);
    return {
      counts,
      ghosts: ghosts.map((g) => ({
        id: g.id,
        ruleId: g.ruleId,
        impact: g.impact,
        target: g.target,
      })),
    };
  },
  show(ghostId, reducedMotion) {
    const ok = overlay.show(ghostId, reducedMotion);
    return { ok, scrollYAtOnce: window.scrollY };
  },
  clear() {
    overlay.clear();
  },
  boxes: () => overlay.markerBoxes(),
  drawSynthetic(list) {
    const elements = new Map<string, Element>();
    const ghosts = list.flatMap((item, i) => {
      const element = document.querySelector(item.selector);
      if (element === null) return [];
      const id = `synthetic-${String(i)}::${item.selector}`;
      elements.set(id, element);
      return [
        {
          id,
          ruleId: `synthetic-${item.species.toLowerCase()}`,
          impact: item.impact,
          species: item.species,
          wcag: [],
          target: [item.selector],
          html: '',
          rect: measureElement(element),
          help: '',
          helpUrl: 'https://example.invalid/',
          summary: '',
        },
      ];
    });
    counts = overlay.setGhosts(ghosts, elements);
    return counts;
  },
  counts: () => counts,
};

Object.defineProperty(globalThis, HARNESS_GLOBAL, { value: harness, configurable: true });

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== HARNESS_PORT || port.sender?.id !== chrome.runtime.id) return;
  removeOnDisconnect(overlay, port);
  port.postMessage({ ready: true }); // the spec closes the port only after this
});
