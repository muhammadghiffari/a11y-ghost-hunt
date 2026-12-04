// @vitest-environment jsdom
// Spec 07 task 3.4: the Overlay in jsdom. jsdom has no layout, so every element's box is stubbed;
// what is checked is the structure, the CSSOM styles, the placement from overlayModel, the
// listeners and the lifecycle. The browser checks (pixels, aria snapshot, strict policy, scroll
// containers) are in tests/e2e/extension/overlay.spec.ts.
// Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.9, 3.10, 3.11 (spec 07)
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { MAX_MARKERS, SPECIES } from '../../../src/core/constants';
import type { Ghost, Impact, Rect } from '../../../src/core/types';
import {
  OVERLAY_CHIP_COLORS,
  OVERLAY_GLYPH_MIN_LINE_PX,
  OVERLAY_RING_COLORS,
  OVERLAY_TAG,
} from '../../../src/extension/constants';
import {
  createOverlay,
  measureElement,
  removeOnDisconnect,
  type Overlay,
  type OverlayCounts,
} from '../../../src/extension/content/overlay';
import {
  OVERLAY_FONT_STACK,
  OVERLAY_IMPACT_COLORS,
} from '../../../src/extension/content/overlayColors';
import { overlayModel } from '../../../src/extension/content/overlayModel';
import { GLYPH_SHAPES, type GlyphShape } from '../../../src/ui/glyphs/glyphShapes';
import { NO_FILTERS } from '../../../src/ui/state/filters';
import { MARKER_STYLE, markerLabel } from '../../../src/ui/state/markers';
import { scenarioGhost } from '../../arbitraries';

const PAGE = { width: 1000, height: 3000 };
/** What a chip measures in these tests (jsdom has no layout). */
const CHIP = { width: 120, height: 24 };

/** Page elements and their stubbed boxes, in page coordinates (jsdom's scroll is 0). */
const boxes = new Map<Element, Rect>();
let rectSpy: MockInstance<(this: Element) => DOMRect>;
let shadowSpy: MockInstance<(this: Element, init: ShadowRootInit) => ShadowRoot>;
let scrollIntoView: ReturnType<typeof vi.fn>;

function domRect(r: Rect): DOMRect {
  const { x, y, width, height } = r;
  return {
    x,
    y,
    width,
    height,
    left: x,
    top: y,
    right: x + width,
    bottom: y + height,
    toJSON: () => r,
  };
}

beforeEach(() => {
  document.body.replaceChildren();
  for (const stale of document.querySelectorAll(OVERLAY_TAG)) stale.remove();
  Object.defineProperty(document.documentElement, 'scrollWidth', {
    configurable: true,
    value: PAGE.width,
  });
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: PAGE.height,
  });
  rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: Element,
  ) {
    return domRect(boxes.get(this) ?? { x: 0, y: 0, ...CHIP });
  });
  shadowSpy = vi.spyOn(Element.prototype, 'attachShadow');
  scrollIntoView = vi.fn();
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  boxes.clear();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  Reflect.deleteProperty(window, 'matchMedia');
});

interface Placed {
  ghost: Ghost;
  element: HTMLElement;
}

/** A ghost on a real element of the page, whose box is `rect`. */
function placed(id: string, impact: Impact, rect: Rect): Placed {
  const element = document.createElement('img');
  element.id = id;
  document.body.append(element);
  boxes.set(element, rect);
  return { ghost: { ...scenarioGhost('image-alt', [`#${id}`]), impact, rect }, element };
}

function draw(overlay: Overlay, list: readonly Placed[], extra: readonly Ghost[] = []) {
  return overlay.setGhosts(
    [...list.map((p) => p.ghost), ...extra],
    new Map(list.map((p) => [p.ghost.id, p.element])),
  );
}

function host(): HTMLElement {
  const hosts = document.querySelectorAll(OVERLAY_TAG);
  expect(hosts).toHaveLength(1);
  const first = hosts[0];
  if (!(first instanceof HTMLElement)) throw new Error('no host');
  return first;
}

/** The closed shadow root, read from the attachShadow spy: the page itself cannot get it. */
function shadow(): ShadowRoot {
  const last = shadowSpy.mock.results.at(-1);
  if (last?.type !== 'return') throw new Error('attachShadow was not called');
  return last.value;
}

/** The markers' outer boxes, in drawing order. */
function markers(): HTMLElement[] {
  return [...shadow().children].filter(
    (el): el is HTMLElement => el instanceof HTMLElement && el.textContent === '',
  );
}

function chip(): HTMLElement | null {
  const found = [...shadow().children].find((el) => el.textContent !== '');
  return found instanceof HTMLElement ? found : null;
}

const style = (el: Element, name: string): string =>
  el instanceof HTMLElement || el instanceof SVGElement ? el.style.getPropertyValue(name) : '';

function rgb(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${String((n >> 16) & 255)}, ${String((n >> 8) & 255)}, ${String(n & 255)})`;
}

const nextFrame = (): Promise<void> =>
  new Promise((done) => {
    requestAnimationFrame(() => {
      done();
    });
  });

/** What a glyph's SVG draws, as [element, geometry], in drawing order. */
function drawnShapes(svg: Element | null | undefined): string[][] {
  return [...(svg?.children ?? [])].map((el) => [
    el.localName,
    el.getAttribute('d') ?? ['cx', 'cy', 'r', 'x', 'y'].map((a) => el.getAttribute(a)).join(' '),
  ]);
}

/** What glyphShapes.ts says a glyph is, in the same form; a cut adds its background patch. */
function expectedShapes(shapes: readonly GlyphShape[]): string[][] {
  return shapes.flatMap((shape): string[][] => {
    switch (shape.kind) {
      case 'line':
      case 'solid':
        return [['path', shape.d]];
      case 'dot':
        return [['circle', `${String(shape.cx)} ${String(shape.cy)} ${String(shape.r)}  `]];
      case 'box':
        return [['rect', `   ${String(shape.x)} ${String(shape.y)}`]];
      case 'cut':
        return [...expectedShapes(shape.shapes), ['path', shape.d]];
    }
  });
}

const A: Rect = { x: 100, y: 200, width: 40, height: 40 }; // center (120, 220)
const B: Rect = { x: 500, y: 1200, width: 20, height: 10 }; // center (510, 1205)

describe('Overlay host (07-R3.1, R3.2)', () => {
  it('adds nothing to the page until the first audit is drawn', () => {
    createOverlay(document);
    expect(document.querySelectorAll(OVERLAY_TAG)).toHaveLength(0);
  });

  it('is one aria-hidden, zero-size host after <body>, with a closed shadow root', () => {
    const set = vi.spyOn(CSSStyleDeclaration.prototype, 'setProperty');
    const overlay = createOverlay(document);
    draw(overlay, [placed('a', 'critical', A)]);
    const el = host();
    // `all: initial` comes first, so the page's styles reach the host in no property; the
    // longhands after it replace it in the declaration, so it is read from the calls.
    expect(set.mock.contexts.findIndex((d) => d === el.style)).toBe(
      set.mock.calls.findIndex(([name]) => name === 'all'),
    );
    expect(set.mock.calls.find(([name]) => name === 'all')).toEqual([
      'all',
      'initial',
      'important',
    ]);
    expect(el.parentElement).toBe(document.documentElement);
    expect(document.documentElement.lastElementChild).toBe(el);
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(shadowSpy).toHaveBeenCalledWith({ mode: 'closed' });
    expect(el.shadowRoot).toBeNull();
    expect(el.childNodes).toHaveLength(0);
    for (const [name, value] of [
      ['position', 'absolute'],
      ['top', '0px'],
      ['left', '0px'],
      ['width', '0px'],
      ['height', '0px'],
      ['overflow', 'visible'],
      ['z-index', '2147483647'],
      ['pointer-events', 'none'],
      ['contain', 'style'],
    ] as const) {
      expect(style(el, name), name).toBe(value);
      expect(el.style.getPropertyPriority(name), name).toBe('important');
    }
  });

  it('replaces a host left by an earlier instance of the extension', () => {
    const stale = document.createElement(OVERLAY_TAG);
    document.documentElement.append(stale);
    const overlay = createOverlay(document);
    draw(overlay, [placed('a', 'critical', A)]);
    expect(host()).not.toBe(stale);
    expect(stale.isConnected).toBe(false);
  });

  it('styles through the CSSOM only: no <style>, no <link>, no stylesheet, nothing focusable', () => {
    const created = vi.spyOn(document, 'createElement');
    const overlay = createOverlay(document);
    const a = placed('a', 'critical', A);
    draw(overlay, [a, placed('b', 'minor', B)]);
    overlay.show(a.ghost.id, true);
    expect(created.mock.calls.map(([tag]) => tag.toLowerCase())).not.toEqual(
      expect.arrayContaining(['style', 'link']),
    );
    const root = shadow();
    expect(
      root.querySelectorAll('style, link, a, button, input, select, textarea, [tabindex]'),
    ).toHaveLength(0);
    expect(root.adoptedStyleSheets).toHaveLength(0);
    const all = [...root.querySelectorAll('*')];
    expect(all.length).toBeGreaterThan(0);
    for (const el of all) {
      if (el.namespaceURI === 'http://www.w3.org/2000/svg' && el.localName !== 'svg') continue;
      expect(style(el, 'pointer-events'), el.localName).toBe('none');
    }
  });
});

describe('markers (07-R3.3, R3.4)', () => {
  it('draws exactly the markers of overlayModel, centered where it puts them', () => {
    const list = [placed('a', 'critical', A), placed('b', 'serious', B)];
    const overlay = createOverlay(document);
    const counts = draw(overlay, list);
    const model = overlayModel(
      list.map((p) => p.ghost),
      NO_FILTERS,
      PAGE,
      null,
    );
    expect(counts).toEqual({ drawn: 2, hiddenByCap: 0, unpositioned: 0 });
    const boxesDrawn = markers();
    expect(boxesDrawn).toHaveLength(model.markers.length);
    model.markers.forEach((marker, i) => {
      const half = (marker.size + 8) / 2;
      expect(style(boxesDrawn[i] as HTMLElement, 'transform')).toBe(
        `translate(${String(marker.x - half)}px, ${String(marker.y - half)}px)`,
      );
    });
    // The two examples by hand: (120, 220) for a 40 px marker, (510, 1205) for a 36 px one.
    expect(style(boxesDrawn[0] as HTMLElement, 'transform')).toBe('translate(96px, 196px)');
    expect(style(boxesDrawn[1] as HTMLElement, 'transform')).toBe('translate(488px, 1183px)');
  });

  it('frames each marker in the two rings, then the impact border of spec 04, and the glyph', () => {
    const impacts: Impact[] = ['critical', 'serious', 'moderate', 'minor'];
    const list = impacts.map((impact, i) =>
      placed(`g${String(i)}`, impact, { x: 100 + 200 * i, y: 300, width: 40, height: 40 }),
    );
    const overlay = createOverlay(document);
    draw(overlay, list);
    markers().forEach((outer, i) => {
      const impact = impacts[i] as Impact;
      const { size, borderPx, borderStyle } = MARKER_STYLE[impact];
      expect(style(outer, 'width')).toBe(`${String(size + 8)}px`);
      expect(style(outer, 'border')).toBe(`2px solid ${rgb(OVERLAY_RING_COLORS[0])}`);
      const ring = outer.firstElementChild as HTMLElement;
      expect(style(ring, 'border')).toBe(`2px solid ${rgb(OVERLAY_RING_COLORS[1])}`);
      const box = ring.firstElementChild as HTMLElement;
      expect(style(box, 'border')).toBe(
        `${String(borderPx)}px ${borderStyle} ${rgb(OVERLAY_IMPACT_COLORS[impact])}`,
      );
      // scenarioGhost('image-alt') is a Nameless ghost: its Ledger glyph, shape for shape.
      const svg = box.querySelector('svg');
      expect(svg?.getAttribute('aria-hidden')).toBe('true');
      expect(drawnShapes(svg)).toEqual(expectedShapes(GLYPH_SHAPES.Nameless));
      expect(svg?.querySelector('path')?.getAttribute('stroke')).toBe(OVERLAY_CHIP_COLORS.fg);
      expect(outer.textContent).toBe(''); // no text in a marker
    });
  });

  it('draws each species with the glyph of its Ledger row, and cuts the Doppelganger in the fill', () => {
    const list = SPECIES.map((species, i) => {
      const p = placed(`s${String(i)}`, 'minor', { x: 100 * i, y: 100, width: 40, height: 40 });
      return { ...p, ghost: { ...p.ghost, id: `${species}::#s${String(i)}`, species } };
    });
    const overlay = createOverlay(document);
    draw(overlay, list);
    const drawn = markers();
    expect(drawn).toHaveLength(SPECIES.length);
    SPECIES.forEach((species, i) => {
      const svg = drawn[i]?.querySelector('svg');
      expect(drawnShapes(svg), species).toEqual(expectedShapes(GLYPH_SHAPES[species]));
      // 62% of the impact box, as the web app's markers (stage.css): 17 px for a minor one.
      expect(svg?.getAttribute('width')).toBe(String(Math.round(MARKER_STYLE.minor.size * 0.62)));
      for (const el of svg?.children ?? []) {
        const colors = [el.getAttribute('fill'), el.getAttribute('stroke')];
        // Light lines on the marker's dark fill; only the cut's patch is in the fill color.
        expect(
          colors.every(
            (c) =>
              c === null ||
              c === 'none' ||
              c === OVERLAY_CHIP_COLORS.fg ||
              c === OVERLAY_RING_COLORS[1],
          ),
        ).toBe(true);
      }
    });
    const doppel = drawn[SPECIES.indexOf('Doppelganger')]?.querySelector('svg');
    const patch = [...(doppel?.children ?? [])].find(
      (el) => el.getAttribute('fill') === OVERLAY_RING_COLORS[1],
    );
    expect(patch?.getAttribute('stroke')).toBe(OVERLAY_RING_COLORS[1]);
    // The sprite's 4-unit gap, widened as much as the lines were (next test).
    const line = Number(doppel?.querySelector('path[fill="none"]')?.getAttribute('stroke-width'));
    expect(Number(patch?.getAttribute('stroke-width'))).toBeCloseTo(4 + line - 1.75, 6);
  });

  it(`draws glyph lines at least ${String(OVERLAY_GLYPH_MIN_LINE_PX)} px wide, and the sprite's on large markers`, () => {
    const impacts: Impact[] = ['critical', 'serious', 'moderate', 'minor'];
    const list = impacts.map((impact, i) =>
      placed(`w${String(i)}`, impact, { x: 100 + 200 * i, y: 300, width: 40, height: 40 }),
    );
    const overlay = createOverlay(document);
    draw(overlay, list);
    const widths = markers().map((outer, i) => {
      const svg = outer.querySelector('svg');
      const glyphPx = Number(svg?.getAttribute('width'));
      const units = Number(svg?.querySelector('path')?.getAttribute('stroke-width'));
      expect(glyphPx).toBe(Math.round(MARKER_STYLE[impacts[i] as Impact].size * 0.62));
      return { glyphPx, units, px: (units * glyphPx) / 32 };
    });
    for (const w of widths) expect(w.px).toBeGreaterThanOrEqual(OVERLAY_GLYPH_MIN_LINE_PX - 1e-9);
    // Critical: a 25 px glyph, where the sprite's 1.75 units are already 1.37 px.
    expect(widths[0]?.units).toBe(1.75);
    // Minor: a 17 px glyph, 0.93 px with the sprite's lines, so they are drawn at 1.25 px.
    expect(widths[3]?.px).toBeCloseTo(OVERLAY_GLYPH_MIN_LINE_PX, 6);
  });

  it('keeps the ringed box inside the page at the edges, so the page never grows', () => {
    const overlay = createOverlay(document);
    draw(overlay, [placed('edge', 'critical', { x: 990, y: 2990, width: 10, height: 10 })]);
    const [outer] = markers();
    // layoutMarkers puts the 40 px marker's center at (980, 2980); the 48 px box ends at 1000.
    expect(style(outer as HTMLElement, 'transform')).toBe('translate(952px, 2952px)');
  });

  it(`draws at most ${String(MAX_MARKERS)} and counts the rest, and ghosts with no position`, () => {
    const list = Array.from({ length: MAX_MARKERS + 10 }, (_, i) =>
      placed(`m${String(i)}`, 'critical', {
        x: 60 * (i % 10),
        y: 60 * Math.floor(i / 10),
        width: 40,
        height: 40,
      }),
    );
    const inFrame = scenarioGhost('image-alt', ['iframe', '#in-frame']); // no element, no rect
    const overlay = createOverlay(document);
    const counts = draw(overlay, list, [inFrame]);
    expect(counts).toEqual({ drawn: MAX_MARKERS, hiddenByCap: 10, unpositioned: 1 });
    expect(markers()).toHaveLength(MAX_MARKERS);
  });

  it('applies the Ledger filters to the markers (07-R4.4)', () => {
    const overlay = createOverlay(document);
    draw(overlay, [placed('a', 'critical', A), placed('b', 'serious', B)]);
    expect(overlay.setFilters({ impact: 'serious', species: 'all' })).toEqual({
      drawn: 1,
      hiddenByCap: 0,
      unpositioned: 0,
    });
    expect(markers()).toHaveLength(1);
    expect(style(markers()[0] as HTMLElement, 'transform')).toBe('translate(488px, 1183px)');
    expect(overlay.setFilters(NO_FILTERS).drawn).toBe(2);
  });

  it('measures elements relative to the page, and an element that has left as null', () => {
    const { element } = placed('a', 'critical', A);
    expect(measureElement(element)).toEqual(A);
    element.remove();
    expect(measureElement(element)).toBeNull();
  });
});

describe('re-measuring (07-R3.7)', () => {
  it('moves markers after a scroll inside any container, once per animation frame', async () => {
    const a = placed('a', 'critical', A);
    const overlay = createOverlay(document);
    draw(overlay, [a]);
    const container = document.createElement('div');
    document.body.append(container);
    boxes.set(a.element, { ...A, y: A.y - 100 }); // the container scrolled by 100 px
    rectSpy.mockClear();
    for (let i = 0; i < 5; i += 1) container.dispatchEvent(new Event('scroll'));
    expect(style(markers()[0] as HTMLElement, 'transform')).toBe('translate(96px, 196px)');
    await nextFrame();
    expect(style(markers()[0] as HTMLElement, 'transform')).toBe('translate(96px, 96px)');
    expect(rectSpy.mock.contexts.filter((el) => el === a.element)).toHaveLength(1);
  });

  it('re-measures on a window resize', async () => {
    const a = placed('a', 'critical', A);
    const overlay = createOverlay(document);
    draw(overlay, [a]);
    boxes.set(a.element, { ...A, x: A.x + 50 });
    window.dispatchEvent(new Event('resize'));
    await nextFrame();
    expect(style(markers()[0] as HTMLElement, 'transform')).toBe('translate(146px, 196px)');
  });

  it('drops the marker of an element that has left the page, and reports the new counts', async () => {
    const reported: OverlayCounts[] = [];
    const a = placed('a', 'critical', A);
    const overlay = createOverlay(document, { onCounts: (c) => reported.push(c) });
    draw(overlay, [a, placed('b', 'serious', B)]);
    a.element.remove();
    document.dispatchEvent(new Event('scroll'));
    await nextFrame();
    expect(markers()).toHaveLength(1);
    expect(reported).toEqual([{ drawn: 1, hiddenByCap: 0, unpositioned: 1 }]);
    document.dispatchEvent(new Event('scroll'));
    await nextFrame();
    expect(reported).toHaveLength(1); // unchanged counts are not reported again
  });

  it('listens passively and never cancels the page’s scrolling', () => {
    const added = vi.spyOn(document, 'addEventListener');
    const overlay = createOverlay(document);
    draw(overlay, [placed('a', 'critical', A)]);
    expect(added).toHaveBeenCalledWith('scroll', expect.any(Function), {
      capture: true,
      passive: true,
    });
    const event = new Event('scroll', { cancelable: true });
    document.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('Show on page (07-R3.6, R8.4)', () => {
  it('scrolls the element to the center, smoothly, and leaves focus where it was', () => {
    const button = document.createElement('button');
    document.body.append(button);
    button.focus();
    const a = placed('a', 'critical', A);
    const overlay = createOverlay(document);
    draw(overlay, [a]);
    expect(overlay.show(a.ghost.id, false)).toBe(true);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(a.element);
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: 'center',
      inline: 'nearest',
      behavior: 'smooth',
    });
    expect(document.activeElement).toBe(button);
  });

  it('jumps without animation under reduced motion, from the panel or from the system', () => {
    const a = placed('a', 'critical', A);
    const overlay = createOverlay(document);
    draw(overlay, [a]);
    overlay.show(a.ghost.id, true);
    expect(scrollIntoView).toHaveBeenLastCalledWith(
      expect.objectContaining({ behavior: 'instant' }),
    );
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }),
    });
    overlay.show(a.ghost.id, false);
    expect(scrollIntoView).toHaveBeenLastCalledWith(
      expect.objectContaining({ behavior: 'instant' }),
    );
  });

  it('labels the selected marker with markerLabel in the opaque chip, above the marker', () => {
    const a = placed('a', 'critical', A);
    const overlay = createOverlay(document);
    draw(overlay, [a, placed('b', 'serious', B)]);
    expect(chip()).toBeNull();
    overlay.show(a.ghost.id, true);
    const label = chip();
    expect(label?.textContent).toBe(markerLabel(a.ghost));
    if (label === null) return;
    expect(style(label, 'color')).toBe(rgb(OVERLAY_CHIP_COLORS.fg));
    expect(style(label, 'background')).toBe(rgb(OVERLAY_CHIP_COLORS.bg));
    expect(style(label, 'font-size')).toBe('14px');
    const unquoted = (stack: string): string => stack.replace(/['"]/g, '');
    expect(unquoted(style(label, 'font-family'))).toBe(unquoted(OVERLAY_FONT_STACK));
    expect(style(label, 'visibility')).toBe('visible');
    // Marker box top 196; 4 px gap; 24 px chip: top 168. Centered on x 120: left 60.
    expect(style(label, 'transform')).toBe('translate(60px, 168px)');
    expect(markers()).toHaveLength(2);
  });

  it('puts the chip below a marker at the top of the page, and inside the page at its edge', () => {
    const top = placed('top', 'critical', { x: 990, y: 0, width: 10, height: 10 });
    const overlay = createOverlay(document);
    draw(overlay, [top]);
    overlay.show(top.ghost.id, true);
    // Marker center (980, 20), box (952, 0) to (1000, 48): the chip goes below, at 52, and its
    // 120 px end at the page's 1000 px edge.
    expect(style(chip() as HTMLElement, 'transform')).toBe('translate(880px, 52px)');
  });

  it('says no for a ghost whose element has left the page, or that it never knew', () => {
    const a = placed('a', 'critical', A);
    const overlay = createOverlay(document);
    draw(overlay, [a]);
    expect(overlay.show('no-such-ghost', false)).toBe(false);
    a.element.remove();
    expect(overlay.show(a.ghost.id, false)).toBe(false);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('a new audit replaces the markers and drops the selection (07-R3.9)', () => {
    const a = placed('a', 'critical', A);
    const overlay = createOverlay(document);
    draw(overlay, [a]);
    overlay.show(a.ghost.id, true);
    const counts = draw(overlay, [placed('b', 'serious', B)]);
    expect(counts.drawn).toBe(1);
    expect(chip()).toBeNull();
    expect(style(markers()[0] as HTMLElement, 'transform')).toBe('translate(488px, 1183px)');
    expect(document.querySelectorAll(OVERLAY_TAG)).toHaveLength(1);
  });
});

describe('clear and removal (07-R3.9)', () => {
  it('Clear removes every marker at once and stops re-measuring', async () => {
    const a = placed('a', 'critical', A);
    const overlay = createOverlay(document);
    draw(overlay, [a]);
    overlay.clear();
    expect(shadow().childNodes).toHaveLength(0);
    rectSpy.mockClear();
    document.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    await nextFrame();
    expect(rectSpy).not.toHaveBeenCalled();
    expect(overlay.show(a.ghost.id, false)).toBe(false);
  });

  it('removes the host when the panel’s port disconnects', () => {
    let disconnected: (() => void) | null = null;
    const port = {
      onDisconnect: {
        addListener(listener: () => void) {
          disconnected = listener;
        },
      },
    };
    const overlay = createOverlay(document);
    removeOnDisconnect(overlay, port);
    draw(overlay, [placed('a', 'critical', A)]);
    expect(document.querySelectorAll(OVERLAY_TAG)).toHaveLength(1);
    expect(disconnected).not.toBeNull();
    (disconnected as unknown as () => void)();
    expect(document.querySelectorAll(OVERLAY_TAG)).toHaveLength(0);
    // A later audit on a new port draws in a new host.
    draw(overlay, [placed('b', 'serious', B)]);
    expect(host().isConnected).toBe(true);
  });
});
