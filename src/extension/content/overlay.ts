import type { Ghost, Rect, Species } from '../../core/types';
// The plain module, not GlyphSprite.tsx: that one would bring React into the content script.
import {
  GLYPH_SHAPES,
  GLYPH_STROKE_WIDTH,
  GLYPH_VIEWBOX,
  type GlyphShape,
} from '../../ui/glyphs/glyphShapes';
import { NO_FILTERS, type Filters } from '../../ui/state/filters';
import type { Marker } from '../../ui/state/markers';
import {
  OVERLAY_CHIP_COLORS,
  OVERLAY_GLYPH_MIN_LINE_PX,
  OVERLAY_RING_COLORS,
  OVERLAY_RING_PX,
  OVERLAY_TAG,
} from '../constants';
import type { ShownMarker } from '../messages';
import { OVERLAY_FONT_STACK, OVERLAY_IMPACT_COLORS } from './overlayColors';
import { markerOuterSize, overlayModel, shownMarker, type OverlayModel } from './overlayModel';

// The Overlay (spec 07 design.md, "overlay.ts"; 07-R3): the layer the Content script draws its
// ghost markers in. One zero-size host element under the page's root element, aria-hidden, with a
// closed shadow root that only this module holds. Everything is styled through the CSSOM
// (style.setProperty), so a page whose policy forbids <style> elements and style attributes still
// shows the markers (spike S2, U9). No <style> or <link> element, no adoptedStyleSheets, no style
// text, no innerHTML; nothing focusable, and pointer-events: none on the host and every box, so
// the page's accessibility tree, focus and event handling stay as they are (07-R3.1, R3.2).
// What to draw comes from overlayModel (spec 04's layoutMarkers and the Ledger's filters).

/** Space between a marker and its label chip. */
const CHIP_GAP_PX = 4;
/** The chip's text size (07 design.md: 14 px, the floor of design-system.md). */
const CHIP_FONT_PX = 14;
/** The widest a chip gets before its text wraps. */
const CHIP_MAX_WIDTH_PX = 384;
/** The species glyph's share of the impact box, as in the web app's markers (stage.css). */
const GLYPH_SHARE = 0.62;
const SVG_NS = 'http://www.w3.org/2000/svg';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export interface OverlayCounts {
  /** Markers on the page now (07-R3.11). */
  drawn: number;
  /** Positioned ghosts the cap left out, for "Showing 60 of N" (07-R3.8). */
  hiddenByCap: number;
  /** Ghosts with no position on the page, including those whose element has left it. */
  unpositioned: number;
}

/** Where a marker's ringed box is on the page now, as the browser lays it out. */
export interface MarkerBox {
  ghostId: string;
  /** Page-relative CSS px: the box's bounding rectangle plus the window's scroll offsets. */
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Overlay {
  /**
   * A new audit: replaces every marker with markers for `ghosts`, measured on `elements` (ghost id
   * to element, from toRunnerPayload). The filters stay; the selection is dropped (07-R3.9).
   */
  setGhosts(ghosts: readonly Ghost[], elements: ReadonlyMap<string, Element>): OverlayCounts;
  /** The Ledger's filters, applied to the markers too (07-R4.4). */
  setFilters(filters: Filters): OverlayCounts;
  /**
   * "Show on page": scrolls the ghost's element into view without touching focus, selects it and
   * draws its label chip. False when the element is no longer in the page (07-R3.6).
   */
  show(ghostId: string, reducedMotion: boolean): boolean;
  /**
   * Whether the ghost has a marker in the last drawing (`drawn`, and then its chip after `show`),
   * lost it to the MAX_MARKERS cap (`capped`), or has none for another reason (`none`).
   */
  markerOf(ghostId: string): ShownMarker;
  /**
   * The ringed box of every marker drawn now, measured in the page. The shadow root is closed,
   * so this is how tests check where markers are (it reads nothing from the page's own elements).
   */
  markerBoxes(): MarkerBox[];
  /** "Clear ghosts from the page": removes every marker and stops re-measuring at once. */
  clear(): void;
  /** Clear, and remove the host from the page too (the panel's connection ended). */
  remove(): void;
}

export interface OverlayOptions {
  /**
   * Called when a re-measure, or the redraw of "Show on page", changes the counts (an element
   * left the page, say). `setGhosts` and `setFilters` return their counts instead.
   */
  onCounts?: (counts: OverlayCounts) => void;
}

/** What a port gives the Overlay: chrome.runtime.Port fits. */
export interface DisconnectSource {
  onDisconnect: { addListener(listener: () => void): void };
}

/**
 * An element's page-relative rectangle: its bounding box plus the window's scroll offsets, or
 * null once it has left the document (07-R3.7). toRunnerPayload measures with the same function.
 */
export function measureElement(element: Element): Rect | null {
  if (!element.isConnected) return null;
  const view = element.ownerDocument.defaultView;
  const r = element.getBoundingClientRect();
  return {
    x: r.left + (view?.scrollX ?? 0),
    y: r.top + (view?.scrollY ?? 0),
    width: r.width,
    height: r.height,
  };
}

type Styled = HTMLElement | SVGElement;

/** Inline styles through the CSSOM, each `!important`, in the order given. */
function css(element: Styled, props: Readonly<Record<string, string>>): void {
  for (const [name, value] of Object.entries(props)) {
    element.style.setProperty(name, value, 'important');
  }
}

/** Clamps to [low, high]; when the range is empty, `low` wins. */
function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(value, high));
}

const px = (n: number): string => `${String(n)}px`;
const translate = (x: number, y: number): string => `translate(${px(x)}, ${px(y)})`;

/** Every box the Overlay draws starts from this. */
const BOX = { 'box-sizing': 'border-box', margin: '0', padding: '0', 'pointer-events': 'none' };

interface PageSize {
  width: number;
  height: number;
}

/** The document's scroll size, the "Stage" the markers are laid out on (07 design.md). */
function pageSize(doc: Document): PageSize {
  const root = doc.documentElement;
  return { width: root.scrollWidth, height: root.scrollHeight };
}

/** A marker's outer box: its size plus both rings on each side. */
const outerSize = markerOuterSize;

/**
 * Where a marker's outer box goes. The center is overlayModel's, which keeps the ringed box inside
 * the page whenever the page is larger than the box; the clamp here also covers a page smaller
 * than one marker, so the box can never grow the page's scrollable area.
 */
function markerOrigin(marker: Marker, page: PageSize): { left: number; top: number } {
  const size = outerSize(marker);
  return {
    left: clamp(marker.x - size / 2, 0, page.width - size),
    top: clamp(marker.y - size / 2, 0, page.height - size),
  };
}

/** An SVG element with presentation attributes, never style text (a page's style-src). */
function svgElement(
  doc: Document,
  name: string,
  attributes: Readonly<Record<string, string | number>>,
): SVGElement {
  const element = doc.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }
  return element;
}

/** The attributes of a stroked glyph line in `color`. */
function stroked(color: string, width: number): Record<string, string | number> {
  return {
    fill: 'none',
    stroke: color,
    'stroke-width': width,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
}

/**
 * The SVG nodes of a glyph's shapes, in `color` on a box filled with `background`. A `cut` is
 * drawn as its shapes, then a patch in the background color over them where the cut path is, so
 * the shapes after it look as they do in the sprite, where the cut is a mask (GlyphSprite.tsx).
 */
function glyphNodes(
  doc: Document,
  shapes: readonly GlyphShape[],
  color: string,
  background: string,
  thicken: number,
): SVGElement[] {
  return shapes.flatMap((shape): SVGElement[] => {
    switch (shape.kind) {
      case 'line':
        return [
          svgElement(doc, 'path', {
            d: shape.d,
            ...stroked(color, (shape.strokeWidth ?? GLYPH_STROKE_WIDTH) * thicken),
            ...(shape.dash === undefined ? {} : { 'stroke-dasharray': shape.dash }),
          }),
        ];
      case 'solid':
        return [svgElement(doc, 'path', { d: shape.d, fill: color })];
      case 'dot':
        return [svgElement(doc, 'circle', { cx: shape.cx, cy: shape.cy, r: shape.r, fill: color })];
      case 'box':
        return [
          svgElement(doc, 'rect', {
            x: shape.x,
            y: shape.y,
            width: shape.width,
            height: shape.height,
            rx: shape.rx,
            ...stroked(color, GLYPH_STROKE_WIDTH * thicken),
          }),
        ];
      case 'cut':
        return [
          ...glyphNodes(doc, shape.shapes, color, background, thicken),
          svgElement(doc, 'path', {
            d: shape.d,
            fill: background,
            stroke: background,
            // The gap grows with the lines, so it stays as wide beside them.
            'stroke-width': shape.width + GLYPH_STROKE_WIDTH * (thicken - 1),
            'stroke-linejoin': 'round',
          }),
        ];
    }
  });
}

/**
 * The species glyph of the Ledger row (glyphShapes.ts, the shapes GlyphSprite.tsx draws), so a
 * marker on the page looks like its row: light lines on the marker's dark fill.
 */
function speciesGlyph(doc: Document, species: Species, boxSize: number): SVGElement {
  const size = Math.round(boxSize * GLYPH_SHARE);
  const svg = svgElement(doc, 'svg', {
    viewBox: GLYPH_VIEWBOX,
    width: size,
    height: size,
    'aria-hidden': 'true',
    focusable: 'false',
  });
  css(svg, { display: 'block', 'pointer-events': 'none' });
  // Lines at least OVERLAY_GLYPH_MIN_LINE_PX wide, so the glyph of a small marker stays readable.
  const units = (OVERLAY_GLYPH_MIN_LINE_PX * 32) / size;
  const thicken = Math.max(1, units / GLYPH_STROKE_WIDTH);
  svg.append(
    ...glyphNodes(
      doc,
      GLYPH_SHAPES[species],
      OVERLAY_CHIP_COLORS.fg,
      OVERLAY_RING_COLORS[1],
      thicken,
    ),
  );
  return svg;
}

/**
 * One marker (07-R3.3, R3.4): an outer ring in OVERLAY_RING_COLORS[0] (`--focus`), a ring in
 * OVERLAY_RING_COLORS[1] (`--bg-0`), and the impact box with spec 04's size, border width and
 * border style in the impact color, holding the species glyph of the ghost's Ledger row. No text:
 * the species and impact are also in the chip and the Ledger.
 */
function markerBox(doc: Document, marker: Marker, page: PageSize): HTMLElement {
  const { left, top } = markerOrigin(marker, page);
  const size = px(outerSize(marker));
  const outer = doc.createElement('div');
  css(outer, {
    ...BOX,
    position: 'absolute',
    left: '0',
    top: '0',
    width: size,
    height: size,
    border: `${px(OVERLAY_RING_PX)} solid ${OVERLAY_RING_COLORS[0]}`,
    'border-radius': '50%',
    transform: translate(left, top),
  });
  const ring = doc.createElement('div');
  css(ring, {
    ...BOX,
    display: 'block',
    width: '100%',
    height: '100%',
    border: `${px(OVERLAY_RING_PX)} solid ${OVERLAY_RING_COLORS[1]}`,
    'border-radius': '50%',
  });
  const impact = doc.createElement('div');
  css(impact, {
    ...BOX,
    display: 'grid',
    'place-items': 'center',
    width: '100%',
    height: '100%',
    border: `${px(marker.borderPx)} ${marker.borderStyle} ${OVERLAY_IMPACT_COLORS[marker.impact]}`,
    'border-radius': '50%',
    background: OVERLAY_RING_COLORS[1],
  });
  impact.append(speciesGlyph(doc, marker.species, marker.size));
  ring.append(impact);
  outer.append(ring);
  return outer;
}

/**
 * The selected marker's label (07-R3.6): spec 04's markerLabel text, `--text-primary` on
 * `--surface-panel`, opaque, framed in the light ring color so it shows on dark pages too. Placed
 * above the marker, or below it when there is no room above, and kept inside the page.
 */
function chipBox(root: ShadowRoot, doc: Document, marker: Marker, page: PageSize): HTMLElement {
  const chip = doc.createElement('div');
  css(chip, {
    ...BOX,
    position: 'absolute',
    left: '0',
    top: '0',
    display: 'block',
    width: 'max-content',
    'max-width': px(Math.max(0, Math.min(CHIP_MAX_WIDTH_PX, page.width))),
    padding: '4px 8px',
    border: `1px solid ${OVERLAY_RING_COLORS[0]}`,
    'border-radius': '6px',
    background: OVERLAY_CHIP_COLORS.bg,
    color: OVERLAY_CHIP_COLORS.fg,
    'font-family': OVERLAY_FONT_STACK,
    'font-size': px(CHIP_FONT_PX),
    'font-weight': '400',
    'line-height': '1.4',
    'text-align': 'start',
    'white-space': 'normal',
    'overflow-wrap': 'anywhere',
    visibility: 'hidden',
  });
  chip.textContent = marker.label;
  root.append(chip);
  // Measured once it is in the tree, then placed.
  const box = chip.getBoundingClientRect();
  const { top } = markerOrigin(marker, page);
  const above = top - CHIP_GAP_PX - box.height;
  const below = top + outerSize(marker) + CHIP_GAP_PX;
  const y = clamp(above >= 0 ? above : below, 0, page.height - box.height);
  const x = clamp(marker.x - box.width / 2, 0, page.width - box.width);
  css(chip, { transform: translate(Math.round(x), Math.round(y)), visibility: 'visible' });
  return chip;
}

const sameCounts = (a: OverlayCounts, b: OverlayCounts): boolean =>
  a.drawn === b.drawn && a.hiddenByCap === b.hiddenByCap && a.unpositioned === b.unpositioned;

/**
 * The Overlay for `doc`. The host is made on the first `setGhosts` and appended as the last child
 * of the root element (after <body>, so no position inside <body> moves). It replaces any host an
 * earlier instance of the extension left behind.
 */
export function createOverlay(doc: Document, options: OverlayOptions = {}): Overlay {
  const win = doc.defaultView;
  let host: HTMLElement | null = null;
  let root: ShadowRoot | null = null;
  let ghosts: readonly Ghost[] = [];
  let elements: ReadonlyMap<string, Element> = new Map();
  let filters: Filters = { ...NO_FILTERS };
  let selectedId: string | null = null;
  let counts: OverlayCounts = { drawn: 0, hiddenByCap: 0, unpositioned: 0 };
  // The ghosts as last measured and the markers last drawn, for markerOf.
  let drawnGhosts: readonly Ghost[] = [];
  let drawnMarkers: readonly Marker[] = [];
  // The last layout and what it was made from (draw()).
  let lastModel: { key: string; model: OverlayModel } | null = null;
  // The outer box of each marker last drawn, in the order of drawnMarkers.
  let drawnBoxes: readonly HTMLElement[] = [];
  let frame: number | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let listening = false;

  function ensureHost(): ShadowRoot {
    if (host !== null && root !== null) {
      if (!host.isConnected) doc.documentElement.append(host);
      return root;
    }
    for (const stale of doc.querySelectorAll(OVERLAY_TAG)) stale.remove();
    const element = doc.createElement(OVERLAY_TAG);
    element.setAttribute('aria-hidden', 'true');
    // `all` first: it resets every property the page could have set or passed down to the host.
    css(element, {
      all: 'initial',
      display: 'block',
      position: 'absolute',
      top: '0',
      left: '0',
      width: '0',
      height: '0',
      overflow: 'visible',
      'z-index': '2147483647',
      'pointer-events': 'none',
      contain: 'style',
    });
    const shadow = element.attachShadow({ mode: 'closed' });
    doc.documentElement.append(element);
    host = element;
    root = shadow;
    return shadow;
  }

  /** Each ghost with its element measured now; a ghost whose element has left gets no rect. */
  function measured(): Ghost[] {
    return ghosts.map((ghost) => {
      const element = elements.get(ghost.id);
      return element === undefined ? ghost : { ...ghost, rect: measureElement(element) };
    });
  }

  function draw(): OverlayCounts {
    if (root === null) return counts;
    const page = pageSize(doc);
    drawnGhosts = measured();
    // A scroll of the window moves no page-relative rect, so the last model still holds; only a
    // change of a rect, the page size, the filters or the selection lays the markers out again.
    const key = JSON.stringify([page, filters, selectedId, drawnGhosts.map((g) => [g.id, g.rect])]);
    const model =
      lastModel !== null && lastModel.key === key
        ? lastModel.model
        : overlayModel(drawnGhosts, filters, page, selectedId);
    lastModel = { key, model };
    drawnMarkers = model.markers;
    drawnBoxes = model.markers.map((marker) => markerBox(doc, marker, page));
    root.replaceChildren(...drawnBoxes);
    const selected = model.markers.find((marker) => marker.ghostId === model.selectedId);
    if (selected !== undefined) chipBox(root, doc, selected, page);
    counts = {
      drawn: model.markers.length,
      hiddenByCap: model.hiddenByCap,
      unpositioned: model.unpositioned,
    };
    return counts;
  }

  /** Re-measures at most once per animation frame (07-R3.7). */
  function schedule(): void {
    if (win === null || frame !== null) return;
    frame = win.requestAnimationFrame(() => {
      frame = null;
      const before = counts;
      const after = draw();
      if (!sameCounts(before, after)) options.onCounts?.(after);
    });
  }

  function listen(): void {
    if (win === null) return;
    if (!listening) {
      // Capture on the document hears the scroll of every scroll container (U36). Passive, and
      // nothing here calls preventDefault, so the page scrolls as before.
      doc.addEventListener('scroll', schedule, { capture: true, passive: true });
      win.addEventListener('resize', schedule, { passive: true });
      listening = true;
    }
    resizeObserver?.disconnect();
    resizeObserver =
      typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(schedule) : null;
    if (resizeObserver !== null) {
      // The page's size, and each marked element's size: a layout change moves markers.
      resizeObserver.observe(doc.documentElement);
      for (const element of elements.values()) resizeObserver.observe(element);
    }
  }

  function unlisten(): void {
    if (win !== null) {
      doc.removeEventListener('scroll', schedule, { capture: true });
      win.removeEventListener('resize', schedule);
      if (frame !== null) win.cancelAnimationFrame(frame);
    }
    frame = null;
    listening = false;
    resizeObserver?.disconnect();
    resizeObserver = null;
  }

  function clear(): void {
    unlisten();
    ghosts = [];
    elements = new Map();
    selectedId = null;
    drawnGhosts = [];
    drawnMarkers = [];
    drawnBoxes = [];
    lastModel = null;
    root?.replaceChildren();
    counts = { drawn: 0, hiddenByCap: 0, unpositioned: 0 };
  }

  return {
    setGhosts(next, nextElements) {
      ghosts = [...next];
      elements = new Map(nextElements);
      selectedId = null;
      lastModel = null;
      ensureHost();
      listen();
      return draw();
    },
    setFilters(next) {
      filters = { ...next };
      return draw();
    },
    show(ghostId, reducedMotion) {
      const element = elements.get(ghostId);
      if (element === undefined || !element.isConnected) return false;
      const systemReduced =
        win !== null &&
        typeof win.matchMedia === 'function' &&
        win.matchMedia(REDUCED_MOTION_QUERY).matches;
      // 'instant', not 'auto': under 'auto' a page's own `scroll-behavior: smooth` would still
      // animate the scroll (07-R8.4). Focus is never touched (07-R3.6, U32).
      element.scrollIntoView({
        block: 'center',
        inline: 'nearest',
        behavior: reducedMotion || systemReduced ? 'instant' : 'smooth',
      });
      selectedId = ghostId;
      // The redraw measures every marked element again; if one has left the page meanwhile, the
      // counts change, and the panel hears of it as it does after a re-measure.
      const before = counts;
      const after = draw();
      if (!sameCounts(before, after)) options.onCounts?.(after);
      return true;
    },
    markerOf(ghostId) {
      return shownMarker(drawnGhosts, filters, drawnMarkers, ghostId);
    },
    markerBoxes() {
      return drawnBoxes.map((box, i) => {
        const r = box.getBoundingClientRect();
        return {
          ghostId: drawnMarkers[i]?.ghostId ?? '',
          left: r.left + (win?.scrollX ?? 0),
          top: r.top + (win?.scrollY ?? 0),
          width: r.width,
          height: r.height,
        };
      });
    },
    clear,
    remove() {
      clear();
      host?.remove();
      host = null;
      root = null;
    },
  };
}

/** Removes the Overlay, host included, when the Side panel's port disconnects (07-R3.9, U17). */
export function removeOnDisconnect(overlay: Overlay, port: DisconnectSource): void {
  port.onDisconnect.addListener(() => {
    overlay.remove();
  });
}
