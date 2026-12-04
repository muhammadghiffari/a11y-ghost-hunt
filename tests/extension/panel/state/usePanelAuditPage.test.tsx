// @vitest-environment jsdom
// Spec 07 task 3.4, the panel's half: how the side panel drives the markers on the page (design.md,
// "Side panel", step 7) with a fake browser and a fake port: the filters, "Show on page", "Clear
// ghosts from the page", the page's counts and the cap notice, and what a failed audit asks of
// the page, and what it says when "Show on page" drew no marker (a ghost past the cap). Spec 07
// task 5.3: the BUSY row of design.md's Error Handling table. The Content script's half runs in
// the browser (tests/e2e/extension/).
// Validates: Requirements 2.8, 3.6, 3.8, 3.9, 3.11, 4.4, 4.5, 7.6
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RunnerPayload } from '../../../../src/core/types';
import { CONTENT_MESSAGE_SOURCE } from '../../../../src/extension/constants';
import type { PanelToContent, ShownMarker } from '../../../../src/extension/messages';
import type { PanelBrowser, PanelPort } from '../../../../src/extension/panel/state/panelBrowser';
import {
  BUSY_FAILURE,
  CAPPED_TEXT,
  CLEARED_TEXT,
  ELEMENT_GONE_TEXT,
  NO_MARKER_TEXT,
  TIMEOUT_FAILURE,
  shownText,
} from '../../../../src/extension/panel/state/panelText';
import {
  usePanelAudit,
  type PanelAudit,
  type UsePanelAuditOptions,
} from '../../../../src/extension/panel/state/usePanelAudit';
import { NO_FILTERS } from '../../../../src/ui/state/filters';
import { markerLabel, markerNoticeText } from '../../../../src/ui/state/markers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PAGE = 'http://127.0.0.1:41731/page.html';
const HELP = 'https://dequeuniversity.com/rules/axe/4.14/image-alt';

class FakePort implements PanelPort {
  readonly posted: PanelToContent[] = [];
  closed = false;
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
  postMessage(message: PanelToContent): void {
    if (this.closed) throw new Error('Attempting to use a disconnected port object');
    this.posted.push(message);
  }
  disconnect(): void {
    this.closed = true;
  }
  emit(message: unknown): void {
    for (const listener of this.messageListeners) listener(message);
  }
  runId(): string {
    const last = [...this.posted].reverse().find((m) => m.type === 'haunt');
    if (last?.type !== 'haunt') throw new Error('no haunt posted');
    return last.runId;
  }
  /** Everything posted after the last `haunt`. */
  sinceHaunt(): PanelToContent[] {
    const at = this.posted.map((m) => m.type).lastIndexOf('haunt');
    return this.posted.slice(at + 1);
  }
}

class FakeBrowser implements PanelBrowser {
  readonly ports: FakePort[] = [];
  tabUrl(): Promise<string | undefined> {
    return Promise.resolve(PAGE);
  }
  inject(): Promise<void> {
    return Promise.resolve();
  }
  connect(): PanelPort {
    const port = new FakePort();
    this.ports.push(port);
    return port;
  }
  port(): FakePort {
    const port = this.ports.at(-1);
    if (port === undefined) throw new Error('no port opened');
    return port;
  }
}

/** Two ghosts: image-alt (critical) on #el-0 and color-contrast (serious) on #el-1. */
function payload(): RunnerPayload {
  const rule = (id: string, impact: 'critical' | 'serious', i: number) => ({
    id,
    impact,
    tags: ['wcag2a', 'wcag111'],
    help: `Help for ${id}`,
    helpUrl: HELP,
    nodes: [
      {
        target: [`#el-${String(i)}`],
        html: `<img id="el-${String(i)}">`,
        impact,
        any: [],
        all: [],
        none: [],
        rect: { x: 10, y: 10 + i * 50, width: 40, height: 40 },
      },
    ],
  });
  return {
    axeVersion: '4.14.1',
    documentHeight: 800,
    violations: [rule('image-alt', 'critical', 0), rule('color-contrast', 'serious', 1)],
    incomplete: [],
  };
}

const envelope = (runId: string) => ({ source: CONTENT_MESSAGE_SOURCE, runId });

const result = (runId: string): unknown => ({
  ...envelope(runId),
  type: 'result',
  target: { name: PAGE, width: 1280 },
  payload: payload(),
});

const shown = (
  runId: string,
  ghostId: string,
  ok: boolean,
  marker: ShownMarker = ok ? 'drawn' : 'none',
): unknown => ({
  ...envelope(runId),
  type: 'shown',
  ghostId,
  ok,
  marker,
});

const counts = (runId: string, drawn: number, hiddenByCap: number, unpositioned = 0): unknown => ({
  ...envelope(runId),
  type: 'overlay',
  drawn,
  hiddenByCap,
  unpositioned,
});

let container: HTMLDivElement;
let root: Root;
let latest: PanelAudit | null = null;
let announced: string[] = [];

function Probe(props: { options: UsePanelAuditOptions }) {
  latest = usePanelAudit(7, props.options);
  return null;
}

function audit(): PanelAudit {
  if (latest === null) throw new Error('not rendered');
  return latest;
}

async function settle(ms = 0): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    if (ms > 0) await new Promise((done) => setTimeout(done, ms));
  });
}

/** Mounts the panel's flow and answers its first audit with the two ghosts. */
async function withResult(timeoutMs = 60_000): Promise<{ browser: FakeBrowser; port: FakePort }> {
  const browser = new FakeBrowser();
  const options: UsePanelAuditOptions = {
    browser,
    timeoutMs,
    announce: (text) => {
      announced.push(text);
    },
  };
  act(() => {
    root.render(<Probe options={options} />);
  });
  await settle();
  const port = browser.port();
  act(() => {
    port.emit(result(port.runId()));
  });
  expect(audit().status).toBe('done');
  return { browser, port };
}

function ghostId(ruleId: string): string {
  const ghost = audit().result?.ghosts.find((g) => g.ruleId === ruleId);
  if (ghost === undefined) throw new Error(`no ${ruleId} ghost`);
  return ghost.id;
}

beforeEach(() => {
  latest = null;
  announced = [];
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe('the panel drives the markers on the page (07 design.md, step 7)', () => {
  it('posts nothing for the page before a result is on screen', async () => {
    const browser = new FakeBrowser();
    act(() => {
      root.render(<Probe options={{ browser, timeoutMs: 60_000, announce: () => {} }} />);
    });
    await settle();
    act(() => {
      audit().setFilters({ impact: 'critical', species: 'all' });
      audit().showOnPage('image-alt::#el-0', false);
      audit().clearPage();
    });
    expect(browser.port().posted.map((m) => m.type)).toEqual(['haunt']);
  });

  it('a filter change posts the filters, filters the Ledger and announces the count (07-R4.4)', async () => {
    const { port } = await withResult();
    act(() => {
      audit().setFilters({ impact: 'serious', species: 'all' });
    });
    expect(port.sinceHaunt()).toEqual([
      { type: 'filters', filters: { impact: 'serious', species: 'all' } },
    ]);
    expect(audit().filters).toEqual({ impact: 'serious', species: 'all' });
    expect(announced.at(-1)).toBe('Showing 1 of 2 ghosts');
  });

  it('Show on page posts the motion preference; ok selects the row and announces the label (07-R4.5)', async () => {
    const { port } = await withResult();
    const id = ghostId('image-alt');
    act(() => {
      audit().showOnPage(id, true);
    });
    expect(port.sinceHaunt()).toEqual([{ type: 'show', ghostId: id, reducedMotion: true }]);
    expect(audit().selectedId).toBeNull();
    act(() => {
      port.emit(shown(port.runId(), id, true));
    });
    const ghost = audit().result?.ghosts.find((g) => g.id === id);
    if (ghost === undefined) throw new Error('no ghost');
    expect(audit().selectedId).toBe(id);
    expect(announced.at(-1)).toBe(shownText(markerLabel(ghost)));
    expect(announced.at(-1)).toBe('Shown on the page: Nameless: image-alt (Critical)');
    expect(audit().pageAlert).toBeNull();

    act(() => {
      audit().showOnPage(ghostId('color-contrast'), false);
    });
    expect(port.sinceHaunt().at(-1)).toEqual({
      type: 'show',
      ghostId: ghostId('color-contrast'),
      reducedMotion: false,
    });
  });

  it('ok false keeps the row and says the element is gone, as a new alert each time (07-R3.6)', async () => {
    const { port } = await withResult();
    const first = ghostId('image-alt');
    act(() => {
      audit().showOnPage(first, false);
    });
    act(() => {
      port.emit(shown(port.runId(), first, true));
    });
    const second = ghostId('color-contrast');
    act(() => {
      audit().showOnPage(second, false);
    });
    act(() => {
      port.emit(shown(port.runId(), second, false));
    });
    expect(audit().pageAlert).toBe(ELEMENT_GONE_TEXT);
    expect(audit().pageAlert).toBe(
      'This element is no longer on the page. Haunt again to refresh the list.',
    );
    expect(audit().selectedId).toBe(first);
    expect(audit().result?.ghosts).toHaveLength(2);
    // The same refusal again: the alert empties when asked, then shows the text again.
    act(() => {
      audit().showOnPage(second, false);
    });
    expect(audit().pageAlert).toBeNull();
    act(() => {
      port.emit(shown(port.runId(), second, false));
    });
    expect(audit().pageAlert).toBe(ELEMENT_GONE_TEXT);
  });

  it('a ghost past the cap: the row is selected and the panel says it has no marker, never "Shown on the page" (07-R3.8)', async () => {
    const { port } = await withResult();
    const id = ghostId('color-contrast');
    act(() => {
      audit().showOnPage(id, false);
    });
    act(() => {
      port.emit(shown(port.runId(), id, true, 'capped'));
    });
    expect(audit().selectedId).toBe(id);
    expect(announced.at(-1)).toBe(CAPPED_TEXT);
    expect(announced.at(-1)).toBe(
      'The page is scrolled to this ghost. It has no marker, because only the first 60 ghosts get one.',
    );
    expect(announced.some((line) => line.startsWith('Shown on the page'))).toBe(false);
    expect(audit().pageAlert).toBeNull();
  });

  it('no marker for another reason: the alert says so with a next step, and no row is selected', async () => {
    const { port } = await withResult();
    const first = ghostId('image-alt');
    act(() => {
      audit().showOnPage(first, false);
    });
    act(() => {
      port.emit(shown(port.runId(), first, true));
    });
    expect(audit().selectedId).toBe(first);
    const before = announced.length;
    const second = ghostId('color-contrast');
    act(() => {
      audit().showOnPage(second, false);
    });
    act(() => {
      port.emit(shown(port.runId(), second, true, 'none'));
    });
    expect(audit().pageAlert).toBe(NO_MARKER_TEXT);
    expect(audit().pageAlert).toBe(
      'This ghost has no marker on the page now. Haunt again to refresh the list.',
    );
    // The page drew no chip, and the last one is gone with the redraw.
    expect(audit().selectedId).toBeNull();
    expect(announced.slice(before)).toEqual([]);
    // The next Show on page empties the alert first.
    act(() => {
      audit().showOnPage(first, false);
    });
    expect(audit().pageAlert).toBeNull();
  });

  it('shows the page’s marker count, and spec 04’s cap notice when the cap hides some (07-R3.8, R3.11)', async () => {
    const { port } = await withResult();
    expect(audit().marks).toBeNull();
    act(() => {
      port.emit(counts(port.runId(), 2, 0));
    });
    expect(audit().marks).toEqual({ drawn: 2, hiddenByCap: 0, unpositioned: 0 });
    expect(audit().notices).toEqual([]);
    act(() => {
      port.emit(counts(port.runId(), 60, 10, 3));
    });
    expect(audit().notices).toEqual([markerNoticeText(60, 73)]);
    expect(audit().notices).toEqual([
      'Showing 60 of 73 ghosts on the page. The Ledger lists all of them.',
    ]);
  });

  it('hears the page’s answers only for the result on screen', async () => {
    const { port } = await withResult();
    const id = ghostId('image-alt');
    act(() => {
      port.emit(counts('0'.repeat(32), 1, 0));
      port.emit(shown('0'.repeat(32), id, true));
    });
    expect(audit().marks).toBeNull();
    expect(audit().selectedId).toBeNull();
    const first = port.runId();
    act(() => {
      audit().haunt();
    });
    // While the next audit runs, answers about the last one change nothing.
    act(() => {
      port.emit(counts(first, 1, 0));
      port.emit(shown(first, id, true));
      port.emit(counts(port.runId(), 1, 0));
    });
    expect(audit().status).toBe('auditing');
    expect(audit().marks).toBeNull();
    expect(audit().selectedId).toBeNull();
  });

  it('Clear posts clear, drops the selection and says so (07-R3.9)', async () => {
    const { port } = await withResult();
    const id = ghostId('image-alt');
    act(() => {
      audit().showOnPage(id, false);
    });
    act(() => {
      port.emit(shown(port.runId(), id, true));
    });
    act(() => {
      audit().clearPage();
    });
    expect(port.sinceHaunt().at(-1)).toEqual({ type: 'clear' });
    expect(audit().selectedId).toBeNull();
    expect(announced.at(-1)).toBe(CLEARED_TEXT);
    act(() => {
      port.emit(counts(port.runId(), 0, 0));
    });
    expect(audit().marks).toEqual({ drawn: 0, hiddenByCap: 0, unpositioned: 0 });
  });

  it('a new audit starts with no filter, no selection and no counts', async () => {
    const { port } = await withResult();
    const id = ghostId('image-alt');
    act(() => {
      audit().setFilters({ impact: 'critical', species: 'all' });
      audit().showOnPage(id, false);
    });
    act(() => {
      port.emit(shown(port.runId(), id, true));
      port.emit(counts(port.runId(), 1, 0));
    });
    act(() => {
      audit().haunt();
    });
    act(() => {
      port.emit(result(port.runId()));
    });
    expect(audit().status).toBe('done');
    expect(audit().filters).toEqual(NO_FILTERS);
    expect(audit().selectedId).toBeNull();
    expect(audit().marks).toBeNull();
  });

  it('a timeout asks the page to clear, so an audit still running there draws nothing (07-R2.8)', async () => {
    const browser = new FakeBrowser();
    act(() => {
      root.render(<Probe options={{ browser, timeoutMs: 20, announce: () => {} }} />);
    });
    await settle(60);
    expect(audit().failure).toEqual(TIMEOUT_FAILURE);
    expect(browser.port().sinceHaunt()).toEqual([{ type: 'clear' }]);
  });
});

describe('BUSY after a timeout (design.md, "Error Handling"; spec 07 task 5.3)', () => {
  const busy = (runId: string): unknown => ({
    ...envelope(runId),
    type: 'error',
    code: 'BUSY',
    message: 'An audit of this page is already running.',
  });

  it('says at once that the page is still finishing, with a retry, and hears the next audit', async () => {
    const browser = new FakeBrowser();
    act(() => {
      root.render(<Probe options={{ browser, timeoutMs: 20, announce: () => {} }} />);
    });
    await settle(60);
    expect(audit().failure).toEqual(TIMEOUT_FAILURE);
    const port = browser.port();
    const stale = port.runId();

    // "Try the audit again" while axe-core still runs in the page: the page answers BUSY.
    act(() => {
      audit().haunt();
    });
    const retried = port.runId();
    expect(retried).not.toBe(stale);
    act(() => {
      port.emit(busy(retried));
    });
    expect(audit().status).toBe('error');
    expect(audit().failure).toEqual(BUSY_FAILURE);
    expect(audit().failure?.text).toBe(
      'The page is still finishing the last audit. Try again in a moment.',
    );
    expect(audit().failure?.retry).toBe(true);
    expect(audit().busy).toBe(false);
    // As for any failed audit, the page is asked to show no marker.
    expect(port.sinceHaunt()).toEqual([{ type: 'clear' }]);

    // The earlier audit ends in the page; neither its result nor a late one counts now.
    act(() => {
      port.emit(result(stale));
      port.emit(result(retried));
    });
    expect(audit().result).toBeNull();

    // Once the page is free, the retry's result is heard.
    act(() => {
      audit().haunt();
    });
    act(() => {
      port.emit(result(port.runId()));
    });
    expect(audit().status).toBe('done');
    expect(audit().result?.ghosts).toHaveLength(2);
  });

  it('uses the texts of design.md (the BUSY row, and step 7 for Show on page without a marker)', () => {
    // Vitest runs from the repository root; under jsdom, import.meta.url is not a file URL.
    const design = readFileSync(resolve('.kiro/specs/07-browser-extension/design.md'), 'utf8');
    expect(design).toContain(`| \`BUSY\` | "${BUSY_FAILURE.text}" plus "Try the audit again" |`);
    expect(design).toContain(`announces "${CAPPED_TEXT}"`);
    expect(design).toContain(`the alert says "${NO_MARKER_TEXT}"`);
  });

  it('ignores a BUSY once its audit has ended', async () => {
    const { port } = await withResult();
    act(() => {
      port.emit(busy(port.runId()));
    });
    expect(audit().status).toBe('done');
    expect(audit().failure).toBeNull();
  });
});
