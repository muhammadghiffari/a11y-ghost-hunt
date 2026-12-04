// Shared by overlay.spec.ts (Node) and overlayHarness.ts (bundled into the page): names and types
// only, so importing it runs nothing.
import type { Impact, Species } from '../../../src/core/types';
import type { MarkerBox, OverlayCounts } from '../../../src/extension/content/overlay';

/** The file the spec adds to its copy of the e2e build. */
export const HARNESS_FILE = 'overlay-harness.js';
/** The global the harness sets in the extension's isolated world of the page. */
export const HARNESS_GLOBAL = '__ghostOverlayHarness';
/** A port name the real panel never uses, so the harness answers only the spec. */
export const HARNESS_PORT = 'ghost-hunt-overlay-test';

export interface HarnessGhost {
  id: string;
  ruleId: string;
  impact: Impact;
  target: string[];
}

export interface HarnessHaunt {
  counts: OverlayCounts;
  ghosts: HarnessGhost[];
}

export interface HarnessShow {
  ok: boolean;
  /** window.scrollY read right after the call, before any smooth scroll could move it. */
  scrollYAtOnce: number;
}

/** A made-up ghost on the page's element `selector`, for drawings axe-core would not give. */
export interface HarnessSyntheticGhost {
  selector: string;
  species: Species;
  impact: Impact;
}

export interface HarnessApi {
  haunt(): Promise<HarnessHaunt>;
  show(ghostId: string, reducedMotion: boolean): HarnessShow;
  clear(): void;
  /** The ringed box of every marker drawn now, measured in the page (Overlay.markerBoxes). */
  boxes(): MarkerBox[];
  /** Draws made-up ghosts through the real Overlay, measured on their elements. */
  drawSynthetic(ghosts: HarnessSyntheticGhost[]): OverlayCounts;
  /** The counts last returned or reported by the Overlay. */
  counts(): OverlayCounts;
}
