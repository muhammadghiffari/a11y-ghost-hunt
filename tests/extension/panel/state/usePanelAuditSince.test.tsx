// @vitest-environment jsdom
// Spec 07 task 15: the side panel remembers the last finished audit's target and ghosts in memory
// and compares the next audit of the same page with it (Requirement 17). A fake browser and a fake
// port answer the audits; the browser half is in tests/e2e/extension/sinceLastHaunt.spec.ts.
// Validates: Requirements 17.1, 17.2, 17.3 (spec 07)
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunnerPayload } from '../../../../src/core/types';
import { CONTENT_MESSAGE_SOURCE } from '../../../../src/extension/constants';
import type { PanelToContent } from '../../../../src/extension/messages';
import type { PanelBrowser, PanelPort } from '../../../../src/extension/panel/state/panelBrowser';
import {
  usePanelAudit,
  type PanelAudit,
} from '../../../../src/extension/panel/state/usePanelAudit';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PAGE = 'http://127.0.0.1:41731/page.html';
const OTHER = 'http://127.0.0.1:41731/other.html';

class FakePort implements PanelPort {
  readonly posted: PanelToContent[] = [];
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
    this.posted.push(message);
  }
  disconnect(): void {}
  emit(message: unknown): void {
    for (const listener of this.messageListeners) listener(message);
  }
  drop(): void {
    for (const listener of this.disconnectListeners) listener();
  }
  runId(): string {
    const last = [...this.posted].reverse().find((m) => m.type === 'haunt');
    if (last?.type !== 'haunt') throw new Error('no haunt posted');
    return last.runId;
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
    if (port === undefined) throw new Error('no port');
    return port;
  }
}

/** One image-alt violation per id, on `#<id>`. */
function payload(ids: readonly string[]): RunnerPayload {
  return {
    axeVersion: '4.14.1',
    documentHeight: 800,
    violations:
      ids.length === 0
        ? []
        : [
            {
              id: 'image-alt',
              impact: 'critical',
              tags: ['wcag2a'],
              help: 'Images must have alternative text',
              helpUrl: 'https://dequeuniversity.com/rules/axe/4.14/image-alt',
              nodes: ids.map((id, i) => ({
                target: [`#${id}`],
                html: `<img id="${id}">`,
                impact: 'critical',
                any: [],
                all: [],
                none: [],
                rect: { x: 10, y: 10 + 50 * i, width: 40, height: 40 },
              })),
            },
          ],
    incomplete: [],
  };
}

let container: HTMLDivElement;
let root: Root;
let latest: PanelAudit | null = null;
let browser: FakeBrowser;

function Probe() {
  latest = usePanelAudit(7, { browser, timeoutMs: 60_000, announce: () => {} });
  return null;
}

const audit = (): PanelAudit => {
  if (latest === null) throw new Error('not rendered');
  return latest;
};

async function settle(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  });
}

/** Answers the audit in progress with ghosts on `ids`, for the page `name`. */
function answer(ids: readonly string[], name = PAGE): void {
  const port = browser.port();
  act(() => {
    port.emit({
      source: CONTENT_MESSAGE_SOURCE,
      runId: port.runId(),
      type: 'result',
      target: { name, width: 1280 },
      payload: payload(ids),
    });
  });
}

async function hauntAgain(): Promise<void> {
  act(() => {
    audit().haunt();
  });
  await settle();
}

beforeEach(async () => {
  latest = null;
  browser = new FakeBrowser();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root.render(<Probe />);
  });
  await settle();
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe('Since the last Haunt, in the panel (07-R17)', () => {
  it('shows nothing for the first Haunt, then the change on the same page', async () => {
    answer(['a', 'b']);
    expect(audit().result?.since).toBeNull();
    await hauntAgain();
    answer(['b', 'c']);
    expect(audit().result?.since).toEqual({
      exorcised: [{ id: 'image-alt::#a', ruleId: 'image-alt', selector: '#a' }],
      newCount: 1,
      stillCount: 1,
    });
  });

  it('compares with the last finished audit: a failed one in between changes nothing', async () => {
    answer(['a', 'b']);
    await hauntAgain();
    const port = browser.port();
    act(() => {
      port.emit({
        source: CONTENT_MESSAGE_SOURCE,
        runId: port.runId(),
        type: 'error',
        code: 'AXE_FAILED',
        message: 'boom',
      });
    });
    expect(audit().result).toBeNull();
    await hauntAgain();
    answer(['a']);
    expect(audit().result?.since).toMatchObject({ newCount: 0, stillCount: 1 });
    expect(audit().result?.since?.exorcised.map((e) => e.selector)).toEqual(['#b']);
  });

  it('keeps the memory across a page change (a reload of the same page) and forgets nothing else', async () => {
    answer(['a']);
    act(() => {
      browser.port().drop();
    });
    expect(audit().status).toBe('pageChanged');
    await hauntAgain(); // a new injection and a new port
    expect(browser.ports).toHaveLength(2);
    answer(['a', 'd']);
    expect(audit().result?.since).toEqual({ exorcised: [], newCount: 1, stillCount: 1 });
  });

  it('shows nothing for another page, and compares the next Haunt with that page', async () => {
    answer(['a']);
    await hauntAgain();
    answer(['a'], OTHER);
    expect(audit().result?.since).toBeNull();
    await hauntAgain();
    answer([], OTHER);
    expect(audit().result?.since).toEqual({
      exorcised: [{ id: 'image-alt::#a', ruleId: 'image-alt', selector: '#a' }],
      newCount: 0,
      stillCount: 0,
    });
  });

  it('stores nothing: no storage API is touched', async () => {
    const local = vi.spyOn(Storage.prototype, 'setItem');
    answer(['a']);
    await hauntAgain();
    answer(['b']);
    expect(audit().result?.since).not.toBeNull();
    expect(local).not.toHaveBeenCalled();
    local.mockRestore();
  });
});
