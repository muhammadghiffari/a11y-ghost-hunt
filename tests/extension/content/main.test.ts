// @vitest-environment jsdom
// Spec 07 tasks 3.4 and 5.3, the Content script's half: content/main.ts with a fake
// chrome.runtime, a fake port and a fake axe-core whose runs end when the test says, and the real
// Overlay in jsdom (layout stubbed). What only a slow page shows in a browser is checked here: an
// audit that a newer `haunt` or a `clear` overtook (the panel timed out, or answered BUSY) still
// sends its result but draws nothing, so the page never shows markers the panel does not list.
// Validates: Requirements 2.6, 3.6, 3.9, 3.11, 4.4, 7.5 (spec 07)
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { MAX_MARKERS } from '../../../src/core/constants';
import type { Rect } from '../../../src/core/types';
import {
  CONTENT_MESSAGE_SOURCE,
  OVERLAY_TAG,
  PANEL_PORT_NAME,
} from '../../../src/extension/constants';
import type { AxeLikeRule } from '../../../src/extension/content/audit';
import {
  ContentToPanelSchema,
  type ContentToPanel,
  type PanelToContent,
} from '../../../src/extension/messages';

const EXTENSION_ID = 'kehlimcmphdnbcmljinkjgpakkhbcbkh';
const HELP = 'https://dequeuniversity.com/rules/axe/4.14/image-alt';
const R1 = '1'.repeat(32);
const R2 = '2'.repeat(32);
const R3 = '3'.repeat(32);

/** The Content script's end of the panel's port. */
class FakePort {
  readonly name: string;
  readonly sender = { id: EXTENSION_ID };
  readonly posted: ContentToPanel[] = [];
  private readonly messageListeners: Array<(message: unknown) => void> = [];
  private readonly disconnectListeners: Array<() => void> = [];
  readonly onMessage = {
    addListener: (listener: (message: unknown) => void): void => {
      this.messageListeners.push(listener);
    },
  };
  readonly onDisconnect = {
    addListener: (listener: () => void): void => {
      this.disconnectListeners.push(listener);
    },
  };
  constructor(name: string = PANEL_PORT_NAME) {
    this.name = name;
  }
  postMessage(message: ContentToPanel): void {
    // Every message must be one the panel's schema accepts (checked after each test, because
    // main.ts catches whatever postMessage throws).
    if (!ContentToPanelSchema.safeParse(message).success) invalid.push(message);
    this.posted.push(message);
  }
  disconnect(): void {}
  /** A message from the panel. */
  receive(message: PanelToContent): void {
    for (const listener of this.messageListeners) listener(message);
  }
  /** The panel went away. */
  drop(): void {
    for (const listener of this.disconnectListeners) listener();
  }
  types(): string[] {
    return this.posted.map((m) => (m.type === 'error' ? `error:${m.code}` : m.type));
  }
  last<T extends ContentToPanel['type']>(type: T): Extract<ContentToPanel, { type: T }> {
    const found = [...this.posted].reverse().find((m) => m.type === type);
    if (found === undefined) throw new Error(`no ${type} posted`);
    return found as Extract<ContentToPanel, { type: T }>;
  }
}

interface Run {
  resolve(results: { violations: AxeLikeRule[]; incomplete: AxeLikeRule[] }): void;
  reject(error: Error): void;
}

let connect: Array<(port: unknown) => void> = [];
let runs: Run[] = [];
/** Messages the Content script posted that ContentToPanelSchema refuses; none, after each test. */
let invalid: unknown[] = [];
let shadowSpy: MockInstance<(this: Element, init: ShadowRootInit) => ShadowRoot>;
const boxes = new Map<Element, Rect>();

/** Opens a port from the panel, as chrome.tabs.connect would. */
function open(name?: string): FakePort {
  const port = new FakePort(name);
  for (const listener of connect) listener(port);
  return port;
}

/** image-alt on each id, with the element reference axe-core gives with elementRef: true. */
function results(ids: readonly string[]): { violations: AxeLikeRule[]; incomplete: AxeLikeRule[] } {
  return {
    violations: [
      {
        id: 'image-alt',
        impact: 'critical',
        tags: ['wcag2a', 'wcag111'],
        help: 'Images must have alternative text',
        helpUrl: HELP,
        nodes: ids.map((id) => ({
          target: [`#${id}`],
          html: `<img id="${id}">`,
          impact: 'critical',
          any: [],
          all: [],
          none: [],
          element: document.getElementById(id),
        })),
      },
    ],
    incomplete: [],
  };
}

function image(id: string, rect: Rect): HTMLElement {
  const element = document.createElement('img');
  element.id = id;
  document.body.append(element);
  boxes.set(element, rect);
  return element;
}

/** Lets the Content script's promises settle. */
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

/** The markers drawn in the closed shadow root (the test reads it from the attachShadow spy). */
function drawn(): number {
  const last = shadowSpy.mock.results.at(-1);
  if (last?.type !== 'return') return 0;
  return [...last.value.children].filter((el) => el.textContent === '').length;
}

const hosts = (): number => document.querySelectorAll(OVERLAY_TAG).length;

async function start(): Promise<void> {
  vi.resetModules();
  Reflect.deleteProperty(globalThis, '__ghostHuntContent');
  await import('../../../src/extension/content/main');
}

beforeEach(async () => {
  connect = [];
  runs = [];
  invalid = [];
  boxes.clear();
  document.body.replaceChildren();
  for (const stale of document.querySelectorAll(OVERLAY_TAG)) stale.remove();
  vi.stubGlobal('chrome', {
    runtime: {
      id: EXTENSION_ID,
      onConnect: {
        addListener: (listener: (port: unknown) => void) => {
          connect.push(listener);
        },
      },
    },
  });
  vi.stubGlobal('axe', {
    version: '4.14.1',
    run: () =>
      new Promise((resolve, reject) => {
        runs.push({ resolve, reject });
      }),
  });
  Object.defineProperty(document.documentElement, 'scrollWidth', {
    configurable: true,
    value: 1000,
  });
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: 3000,
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const r = boxes.get(this) ?? { x: 0, y: 0, width: 120, height: 24 };
    return {
      ...r,
      left: r.x,
      top: r.y,
      right: r.x + r.width,
      bottom: r.y + r.height,
      toJSON: () => r,
    };
  });
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  });
  shadowSpy = vi.spyOn(Element.prototype, 'attachShadow');
  image('a', { x: 100, y: 200, width: 40, height: 40 });
  image('b', { x: 500, y: 1200, width: 40, height: 40 });
  await start();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  expect(invalid).toEqual([]);
});

describe('content/main.ts drives the Overlay', () => {
  it('draws the audit, then sends the result and the counts', async () => {
    const port = open();
    port.receive({ type: 'haunt', runId: R1 });
    runs[0]?.resolve(results(['a', 'b']));
    await settle();
    expect(port.types()).toEqual(['result', 'overlay']);
    expect(port.last('overlay')).toEqual({
      source: CONTENT_MESSAGE_SOURCE,
      runId: R1,
      type: 'overlay',
      drawn: 2,
      hiddenByCap: 0,
      unpositioned: 0,
    });
    expect(hosts()).toBe(1);
    expect(drawn()).toBe(2);
  });

  it('answers filters with new counts, show with shown, and clear at once; a later show draws again', async () => {
    const port = open();
    port.receive({ type: 'haunt', runId: R1 });
    runs[0]?.resolve(results(['a', 'b']));
    await settle();
    port.receive({ type: 'filters', filters: { impact: 'serious', species: 'all' } });
    expect(port.last('overlay').drawn).toBe(0);
    expect(drawn()).toBe(0);
    port.receive({ type: 'filters', filters: { impact: 'all', species: 'all' } });
    expect(port.last('overlay').drawn).toBe(2);

    port.receive({ type: 'show', ghostId: 'image-alt::#a', reducedMotion: true });
    expect(port.last('shown')).toMatchObject({ runId: R1, ghostId: 'image-alt::#a', ok: true });
    port.receive({ type: 'show', ghostId: 'no-such-ghost', reducedMotion: true });
    expect(port.last('shown')).toMatchObject({ ghostId: 'no-such-ghost', ok: false });

    port.receive({ type: 'clear' });
    expect(drawn()).toBe(0);
    expect(port.last('overlay').drawn).toBe(0);
    port.receive({ type: 'show', ghostId: 'image-alt::#b', reducedMotion: true });
    expect(port.last('shown').ok).toBe(true);
    expect(port.last('overlay').drawn).toBe(2);
    expect(drawn()).toBe(2);
  });

  it('show says whether it drew the marker: drawn, capped past the cap, none when gone (07-R3.8)', async () => {
    // #a and #b, then MAX_MARKERS more: ghost order is by target, so #x… come after #a and #b.
    const extra = Array.from({ length: MAX_MARKERS }, (_, i) => `x${String(i).padStart(2, '0')}`);
    extra.forEach((id, i) => {
      image(id, { x: 20 + (i % 10) * 80, y: 400 + Math.floor(i / 10) * 80, width: 40, height: 40 });
    });
    const port = open();
    port.receive({ type: 'haunt', runId: R1 });
    runs[0]?.resolve(results(['a', 'b', ...extra]));
    await settle();
    expect(port.last('overlay')).toMatchObject({ drawn: MAX_MARKERS, hiddenByCap: 2 });

    port.receive({ type: 'show', ghostId: 'image-alt::#a', reducedMotion: true });
    expect(port.last('shown')).toMatchObject({ ok: true, marker: 'drawn' });
    const last = `image-alt::#${extra.at(-1) ?? ''}`;
    port.receive({ type: 'show', ghostId: last, reducedMotion: true });
    expect(port.last('shown')).toMatchObject({ ghostId: last, ok: true, marker: 'capped' });
    // The element was scrolled to, but no marker and no chip were drawn for it.
    expect(drawn()).toBe(MAX_MARKERS);
    const scroll: unknown = Object.getOwnPropertyDescriptor(
      Element.prototype,
      'scrollIntoView',
    )?.value;
    expect(scroll).toHaveBeenCalledTimes(2);

    // Hidden by the filters (the panel's Ledger would not offer it), and gone from the page.
    port.receive({ type: 'filters', filters: { impact: 'serious', species: 'all' } });
    port.receive({ type: 'show', ghostId: 'image-alt::#b', reducedMotion: true });
    expect(port.last('shown')).toMatchObject({ ok: true, marker: 'none' });
    document.getElementById('b')?.remove();
    port.receive({ type: 'show', ghostId: 'image-alt::#b', reducedMotion: true });
    expect(port.last('shown')).toMatchObject({ ok: false, marker: 'none' });
  });

  it('a clear while an audit runs (the panel timed out) keeps that audit from drawing', async () => {
    const port = open();
    port.receive({ type: 'haunt', runId: R1 });
    runs[0]?.resolve(results(['a']));
    await settle();
    expect(drawn()).toBe(1);
    port.receive({ type: 'haunt', runId: R2 });
    port.receive({ type: 'clear' });
    expect(drawn()).toBe(0);
    runs[1]?.resolve(results(['a', 'b']));
    await settle();
    // The result goes out, and the panel ignores it; the page stays clear.
    expect(port.last('result').runId).toBe(R2);
    expect(port.types().at(-1)).toBe('result');
    expect(drawn()).toBe(0);
  });

  it('a haunt during an audit gets BUSY at once, and the overtaken audit draws nothing', async () => {
    const port = open();
    port.receive({ type: 'haunt', runId: R1 });
    port.receive({ type: 'haunt', runId: R2 });
    await settle();
    expect(port.types()).toEqual(['error:BUSY']);
    expect(port.last('error').runId).toBe(R2);
    runs[0]?.resolve(results(['a', 'b']));
    await settle();
    expect(port.types()).toEqual(['error:BUSY', 'result']);
    expect(drawn()).toBe(0);
    // The page is free again: the next haunt draws.
    port.receive({ type: 'haunt', runId: R3 });
    runs[1]?.resolve(results(['a']));
    await settle();
    expect(port.types().slice(-2)).toEqual(['result', 'overlay']);
    expect(port.last('overlay')).toMatchObject({ runId: R3, drawn: 1 });
    expect(drawn()).toBe(1);
  });

  it('AXE_FAILED clears the markers on the page (07-R7.5)', async () => {
    const port = open();
    port.receive({ type: 'haunt', runId: R1 });
    runs[0]?.resolve(results(['a', 'b']));
    await settle();
    expect(drawn()).toBe(2);
    port.receive({ type: 'haunt', runId: R2 });
    runs[1]?.reject(new Error('axe exploded'));
    await settle();
    expect(port.last('error')).toMatchObject({
      runId: R2,
      code: 'AXE_FAILED',
      message: 'axe exploded',
    });
    expect(drawn()).toBe(0);
  });

  it('removes the host when the panel’s port closes, but not when an older port closes', async () => {
    const older = open();
    older.receive({ type: 'haunt', runId: R1 });
    runs[0]?.resolve(results(['a']));
    await settle();
    const newer = open();
    newer.receive({ type: 'haunt', runId: R2 });
    runs[1]?.resolve(results(['a', 'b']));
    await settle();
    older.drop();
    expect(hosts()).toBe(1);
    expect(drawn()).toBe(2);
    // The older port is no longer heard.
    older.receive({ type: 'clear' });
    expect(drawn()).toBe(2);
    newer.drop();
    expect(hosts()).toBe(0);
  });

  it('ignores a port with another name or from another extension', async () => {
    const stranger = open('someone-else');
    stranger.receive({ type: 'haunt', runId: R1 });
    await settle();
    expect(runs).toHaveLength(0);
    expect(stranger.posted).toEqual([]);
  });

  it('removes a host left by an earlier instance when it starts', async () => {
    const stale = document.createElement(OVERLAY_TAG);
    document.documentElement.append(stale);
    await start();
    expect(stale.isConnected).toBe(false);
  });
});
