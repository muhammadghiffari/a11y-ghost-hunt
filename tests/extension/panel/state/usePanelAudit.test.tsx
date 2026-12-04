// @vitest-environment jsdom
// Spec 07 task 2.9: the side panel's audit flow, with a fake browser and a fake port (design.md,
// "Testing Strategy"): the tab, injection, the port, the Run id, the timeout and a page change.
// Spec 07 task 5.3: the failures of design.md's Error Handling table.
// Validates: Requirements 1.2, 1.4, 1.5, 2.4, 2.5, 2.7, 2.8, 2.9, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6
import fc from 'fast-check';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RunnerPayload } from '../../../../src/core/types';
import { CONTENT_MESSAGE_SOURCE } from '../../../../src/extension/constants';
import type { PanelToContent } from '../../../../src/extension/messages';
import type { PanelBrowser, PanelPort } from '../../../../src/extension/panel/state/panelBrowser';
import {
  FILE_ACCESS_TEXT,
  NO_GRANT_TEXT,
  RESTRICTED_TEXT,
  TAB_GONE_TEXT,
  UNKNOWN_LEAD,
  UNKNOWN_NEXT_STEP,
} from '../../../../src/extension/injectionErrors';
import {
  AUDITING_TEXT,
  FRAMES_NOTICE,
  NOT_HTML_FAILURE,
  PAGE_CHANGED_TEXT,
  RESTRICTED_FAILURE,
  TAB_GONE_FAILURE,
  TIMEOUT_FAILURE,
  finishedText,
} from '../../../../src/extension/panel/state/panelText';
import {
  usePanelAudit,
  type PanelAudit,
  type UsePanelAuditOptions,
} from '../../../../src/extension/panel/state/usePanelAudit';
import { classifyTab } from '../../../../src/extension/tabTarget';
import { MEASURED_BROWSER_MESSAGES, pageUrl } from '../../../extensionArbitraries';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PAGE = 'http://127.0.0.1:41731/page.html';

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
  /** A message from the Content script. */
  emit(message: unknown): void {
    for (const listener of this.messageListeners) listener(message);
  }
  /** The other end went away: the page was replaced or the tab closed. */
  drop(): void {
    this.closed = true;
    for (const listener of this.disconnectListeners) listener();
  }
  /** The Run id of the last `haunt` posted. */
  runId(): string {
    const last = [...this.posted].reverse().find((m) => m.type === 'haunt');
    if (last?.type !== 'haunt') throw new Error('no haunt posted');
    return last.runId;
  }
}

class FakeBrowser implements PanelBrowser {
  url: string | undefined | Error = PAGE;
  /** Which injections reject: none, every one, or the allFrames one only. */
  failInject: 'none' | 'all' | 'allFrames' = 'none';
  /** The browser's message when an injection rejects. */
  injectError = 'Cannot access this frame';
  readonly injections: Array<'all' | 'top'> = [];
  readonly ports: FakePort[] = [];
  tabUrl(): Promise<string | undefined> {
    return this.url instanceof Error ? Promise.reject(this.url) : Promise.resolve(this.url);
  }
  inject(_tabId: number, frames: 'all' | 'top'): Promise<void> {
    this.injections.push(frames);
    const fails =
      this.failInject === 'all' || (this.failInject === 'allFrames' && frames === 'all');
    return fails ? Promise.reject(new Error(this.injectError)) : Promise.resolve();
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

const HELP = 'https://dequeuniversity.com/rules/axe/4.14/image-alt';

function payload(ruleIds: readonly string[], shadowIds: readonly string[] = []): RunnerPayload {
  const rule = (id: string, i: number) => ({
    id,
    impact: 'critical' as const,
    tags: ['wcag2a', 'wcag111'],
    help: `Help for ${id}`,
    helpUrl: HELP,
    nodes: [
      {
        target: [`#el-${String(i)}`],
        html: `<img id="el-${String(i)}">`,
        impact: 'critical' as const,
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
    violations: ruleIds.map(rule),
    incomplete: shadowIds.map((id, i) => rule(id, 100 + i)),
  };
}

function result(runId: string, data: RunnerPayload = payload(['image-alt'])): unknown {
  return {
    source: CONTENT_MESSAGE_SOURCE,
    runId,
    type: 'result',
    target: { name: PAGE, width: 1280 },
    payload: data,
  };
}

let container: HTMLDivElement;
let root: Root;
let latest: PanelAudit | null = null;
let announced: string[] = [];

function Probe(props: { tabId: number | null; options: UsePanelAuditOptions }) {
  latest = usePanelAudit(props.tabId, props.options);
  return null;
}

function audit(): PanelAudit {
  if (latest === null) throw new Error('not rendered');
  return latest;
}

/** Lets the flow's promises settle. */
async function settle(ms = 0): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    if (ms > 0) await new Promise((done) => setTimeout(done, ms));
  });
}

async function mount(browser: FakeBrowser, timeoutMs = 60_000, tabId: number | null = 7) {
  const options: UsePanelAuditOptions = {
    browser,
    timeoutMs,
    announce: (text) => {
      announced.push(text);
    },
  };
  act(() => {
    root.render(<Probe tabId={tabId} options={options} />);
  });
  await settle();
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

describe('usePanelAudit', () => {
  it('Property 9: Restricted pages are never injected (the panel injection step)', async () => {
    // Feature: 07-browser-extension, Property 9
    // Validates: Requirements 7.1
    // The panel's half of Property 9 (tabTarget.test.ts covers classifyTab): whatever address the
    // tab shows, the panel injects if and only if classifyTab does not call it restricted.
    await fc.assert(
      fc.asyncProperty(fc.option(pageUrl, { nil: undefined }), async (url) => {
        const browser = new FakeBrowser();
        browser.url = url;
        const local = createRoot(document.createElement('div'));
        const options: UsePanelAuditOptions = { browser, timeoutMs: 60_000, announce: () => {} };
        act(() => {
          local.render(<Probe tabId={3} options={options} />);
        });
        await settle();
        const restricted = classifyTab(url) === 'restricted';
        expect(browser.injections.length > 0).toBe(!restricted);
        if (restricted) {
          expect(audit().failure).toEqual(RESTRICTED_FAILURE);
          expect(browser.ports).toHaveLength(0);
        }
        act(() => {
          local.unmount();
        });
      }),
    );
  });

  it('runs nothing without a valid tab id', async () => {
    const browser = new FakeBrowser();
    await mount(browser, 60_000, null);
    expect(audit().status).toBe('invalid');
    expect(browser.injections).toEqual([]);
    expect(browser.ports).toEqual([]);
  });

  it('opens with an audit: reads the tab, injects all frames, connects, posts haunt', async () => {
    const browser = new FakeBrowser();
    await mount(browser);
    expect(audit().status).toBe('auditing');
    expect(audit().busy).toBe(true);
    expect(audit().pageName).toBe(PAGE);
    expect(browser.injections).toEqual(['all']);
    expect(browser.ports).toHaveLength(1);
    expect(browser.port().runId()).toMatch(/^[0-9a-f]{32}$/);
    expect(announced).toEqual([AUDITING_TEXT]);
  });

  it('accepts a result only with the current Run id and a valid body, then maps and reports it', async () => {
    const browser = new FakeBrowser();
    await mount(browser);
    const port = browser.port();
    const runId = port.runId();

    act(() => {
      port.emit(result('0'.repeat(32)));
      port.emit({ ...(result(runId) as object), extra: 'not ours' });
      port.emit(
        result(runId, { ...payload(['image-alt']), axeVersion: 4 } as unknown as RunnerPayload),
      );
    });
    expect(audit().status).toBe('auditing');
    expect(audit().result).toBeNull();

    act(() => {
      port.emit(result(runId, payload(['image-alt', 'color-contrast'])));
    });
    const done = audit();
    expect(done.status).toBe('done');
    expect(done.busy).toBe(false);
    expect(done.result?.ghosts.map((g) => g.ruleId).sort()).toEqual([
      'color-contrast',
      'image-alt',
    ]);
    expect(done.result?.report.counts.total).toBe(2);
    expect(done.result?.report.target).toEqual({ name: PAGE, width: 1280 });
    expect(done.notices).toEqual([]);
    expect(announced.at(-1)).toBe(finishedText(2, done.result?.report.level ?? -1));
  });

  it('times out with no partial ghosts and ignores a result that arrives later', async () => {
    const browser = new FakeBrowser();
    await mount(browser, 20);
    const runId = browser.port().runId();
    await settle(60);
    expect(audit().status).toBe('error');
    expect(audit().failure).toEqual(TIMEOUT_FAILURE);
    act(() => {
      browser.port().emit(result(runId));
    });
    expect(audit().status).toBe('error');
    expect(audit().result).toBeNull();
  });

  it('audits again on the open port with a new Run id, without injecting again', async () => {
    const browser = new FakeBrowser();
    await mount(browser);
    const port = browser.port();
    const first = port.runId();
    act(() => {
      port.emit(result(first));
    });
    act(() => {
      audit().haunt();
    });
    expect(audit().status).toBe('auditing');
    expect(audit().result).toBeNull();
    const second = port.runId();
    expect(second).not.toBe(first);
    expect(browser.injections).toEqual(['all']);
    expect(browser.ports).toHaveLength(1);
    act(() => {
      port.emit(result(first));
    });
    expect(audit().status).toBe('auditing');
    act(() => {
      port.emit(result(second, payload(['image-alt', 'image-alt-2'])));
    });
    expect(audit().result?.ghosts).toHaveLength(2);
  });

  it('clears the results when the page is replaced, and reads the tab again before the next audit', async () => {
    const browser = new FakeBrowser();
    await mount(browser);
    act(() => {
      browser.port().emit(result(browser.port().runId()));
    });
    act(() => {
      browser.port().drop();
    });
    expect(audit().status).toBe('pageChanged');
    expect(audit().result).toBeNull();
    expect(audit().pageName).toBeNull();
    expect(announced.at(-1)).toBe(PAGE_CHANGED_TEXT);

    // The tab now shows a restricted page: the next Haunt reads it and does not inject.
    browser.url = 'chrome://extensions/';
    act(() => {
      audit().haunt();
    });
    await settle();
    expect(audit().failure).toEqual(RESTRICTED_FAILURE);
    expect(browser.injections).toEqual(['all']);
    expect(browser.ports).toHaveLength(1);
  });

  it('says some frames could not be audited after a frame-0 fallback or a frame-tested Shadow', async () => {
    const fallback = new FakeBrowser();
    fallback.failInject = 'allFrames';
    await mount(fallback);
    expect(fallback.injections).toEqual(['all', 'top']);
    act(() => {
      fallback.port().emit(result(fallback.port().runId()));
    });
    expect(audit().notices).toEqual([FRAMES_NOTICE]);

    act(() => {
      root.unmount();
    });
    root = createRoot(container);
    const shadows = new FakeBrowser();
    await mount(shadows);
    act(() => {
      shadows.port().emit(result(shadows.port().runId(), payload(['image-alt'], ['frame-tested'])));
    });
    expect(audit().notices).toEqual([FRAMES_NOTICE]);
  });

  it('closes its port when the panel goes away', async () => {
    const browser = new FakeBrowser();
    await mount(browser);
    act(() => {
      root.unmount();
    });
    expect(browser.port().closed).toBe(true);
    root = createRoot(container);
  });
});

// Spec 07 task 5.3: every row of design.md's Error Handling table that injection or the page can
// give, through classifyInjectionError for the browser's messages (07-R7.1 to R7.6).
describe('usePanelAudit: failures (spec 07 task 5.3)', () => {
  const { chromeUrl, noHostPermission } = MEASURED_BROWSER_MESSAGES;

  /** Mounts with every injection rejecting with `message`, for a tab showing `url`. */
  async function refused(message: string, url: string | undefined): Promise<FakeBrowser> {
    const browser = new FakeBrowser();
    browser.url = url;
    browser.failInject = 'all';
    browser.injectError = message;
    await mount(browser);
    return browser;
  }

  it('a chrome:// refusal (the URL hidden from the panel) gets the 07-R7.1 text and no retry', async () => {
    const browser = await refused(chromeUrl, undefined);
    expect(browser.injections).toEqual(['all', 'top']);
    expect(audit().status).toBe('error');
    expect(audit().failure).toEqual({ code: 'RESTRICTED', text: RESTRICTED_TEXT, retry: false });
    expect(audit().failure).toEqual(RESTRICTED_FAILURE);
    expect(browser.ports).toHaveLength(0);
    expect(audit().busy).toBe(false);
  });

  it('no access to the tab gets the reason, the toolbar step and a retry that injects again', async () => {
    const browser = await refused(noHostPermission, undefined);
    expect(audit().failure).toEqual({ code: 'NO_GRANT', text: NO_GRANT_TEXT, retry: true });
    // The user clicked the toolbar button meanwhile (the Grant now covers the tab): retry works.
    browser.failInject = 'none';
    browser.url = PAGE;
    act(() => {
      audit().haunt();
    });
    await settle();
    expect(browser.injections).toEqual(['all', 'top', 'all']);
    expect(audit().status).toBe('auditing');
    expect(audit().failure).toBeNull();
  });

  it('a tab that closes during injection gets TAB_GONE and no retry', async () => {
    await refused('No tab with id: 7', PAGE);
    expect(audit().failure).toEqual({ code: 'TAB_GONE', text: TAB_GONE_TEXT, retry: false });
  });

  it('a closed tab found by reading it gets TAB_GONE and nothing is injected', async () => {
    const browser = new FakeBrowser();
    browser.url = new Error('No tab with id: 7.');
    await mount(browser);
    expect(audit().failure).toEqual(TAB_GONE_FAILURE);
    expect(audit().failure?.retry).toBe(false);
    expect(browser.injections).toEqual([]);
  });

  it('a file: tab gets the file-access text of 07-R7.2, whatever the browser said', async () => {
    await refused(noHostPermission, 'file:///home/me/page.html');
    expect(audit().failure).toEqual({ code: 'FILE_ACCESS', text: FILE_ACCESS_TEXT, retry: true });
  });

  it('any other message gets the fallback with the browser’s words and a retry (07-R7.3)', async () => {
    await refused('Frame with ID 0 is showing error page', PAGE);
    expect(audit().failure).toEqual({
      code: 'UNKNOWN',
      text: `${UNKNOWN_LEAD} Frame with ID 0 is showing error page. ${UNKNOWN_NEXT_STEP}`,
      retry: true,
    });
  });

  it('NOT_HTML from the page (a PDF, an SVG) gets the 07-R7.4 text and no retry', async () => {
    const browser = new FakeBrowser();
    await mount(browser);
    const port = browser.port();
    act(() => {
      port.emit({
        source: CONTENT_MESSAGE_SOURCE,
        runId: port.runId(),
        type: 'error',
        code: 'NOT_HTML',
        message: 'The document in this tab is not an HTML page.',
      });
    });
    expect(audit().failure).toEqual(NOT_HTML_FAILURE);
    expect(audit().failure?.retry).toBe(false);
    expect(audit().result).toBeNull();
  });

  it('AXE_FAILED gets "The audit failed: " with the message, a retry, and asks the page to clear (07-R7.5)', async () => {
    const browser = new FakeBrowser();
    await mount(browser);
    const port = browser.port();
    act(() => {
      port.emit({
        source: CONTENT_MESSAGE_SOURCE,
        runId: port.runId(),
        type: 'error',
        code: 'AXE_FAILED',
        message: 'axe exploded',
      });
    });
    expect(audit().failure).toEqual({
      code: 'AXE_FAILED',
      text: 'The audit failed: axe exploded.',
      retry: true,
    });
    expect(audit().result).toBeNull();
    expect(port.posted.at(-1)).toEqual({ type: 'clear' });
  });
});
