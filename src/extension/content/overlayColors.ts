import type { Impact } from '../../core/types';

// The Overlay's impact colors (spec 07 design.md, "overlay.ts"). The Overlay styles its markers
// through the CSSOM inside a closed shadow root, where the page's tokens.css does not apply, so it
// needs the values themselves. They equal the `--impact-*` tokens of src/ui/styles/tokens.css,
// and tests/extension/content/overlayColors.test.ts fails when they drift (the same check as
// Property 6 for the ring and chip colors). Impact is never shown by color alone: size, border
// width and border style come from spec 04's MARKER_STYLE. Pure: no chrome.*, no DOM.

/** `--impact-critical`, `--impact-serious`, `--impact-moderate`, `--impact-minor`. */
export const OVERLAY_IMPACT_COLORS: Readonly<Record<Impact, string>> = {
  critical: '#FF6B81',
  serious: '#FFA24D',
  moderate: '#F4D35E',
  minor: '#8FD3FF',
};

/**
 * The system font stack of `--font-ui` without its web font (07-R3.10): the Overlay loads no
 * font and exposes no extension file to the page.
 */
export const OVERLAY_FONT_STACK = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";
