import { INJECTED_FILES, PANEL_PORT_NAME } from '../../constants';
import type { PanelToContent } from '../../messages';

/**
 * The port the panel opens to the tab's top frame, as far as the panel uses it. A
 * `chrome.runtime.Port` is one; tests pass a fake (07 design.md, "Testing Strategy").
 */
export interface PanelPort {
  /** Throws when the port is disconnected. */
  postMessage(message: PanelToContent): void;
  disconnect(): void;
  readonly onMessage: { addListener(listener: (message: unknown) => void): void };
  readonly onDisconnect: { addListener(listener: () => void): void };
}

/** The browser calls of the side panel's flow (07 design.md, side panel steps 1 to 3). */
export interface PanelBrowser {
  /**
   * The tab's address, or undefined when the browser does not show it to the extension (U34).
   * Rejects when there is no such tab.
   */
  tabUrl(tabId: number): Promise<string | undefined>;
  /**
   * Injects INJECTED_FILES into every frame the browser allows (`all`) or into the top frame
   * only (`top`). Rejects with the browser's message.
   */
  inject(tabId: number, frames: 'all' | 'top'): Promise<void>;
  /** Opens a port named PANEL_PORT_NAME to the tab's top frame (U16). */
  connect(tabId: number): PanelPort;
}

/** The real calls, through `chrome.tabs` and `chrome.scripting`. The service worker is not used. */
export const chromeBrowser: PanelBrowser = {
  async tabUrl(tabId) {
    const tab = await chrome.tabs.get(tabId);
    return tab.url;
  },
  async inject(tabId, frames) {
    await chrome.scripting.executeScript({
      target: frames === 'all' ? { tabId, allFrames: true } : { tabId, frameIds: [0] },
      files: [...INJECTED_FILES],
    });
  },
  connect(tabId) {
    return chrome.tabs.connect(tabId, { name: PANEL_PORT_NAME, frameId: 0 });
  },
};
