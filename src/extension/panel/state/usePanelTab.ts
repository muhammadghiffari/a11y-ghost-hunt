import { useEffect, useState } from 'react';

/**
 * The tab this panel belongs to (spec 07 design.md, side panel step 1). The service worker opens
 * the panel as `panel.html?tab=<id>`; the page's address comes from `chrome.tabs.get` when the
 * browser lets the panel see it (U34: measured with the e2e host permission, not with the Grant).
 */
export type PanelTab =
  | { status: 'invalid' }
  | { status: 'reading'; tabId: number }
  | { status: 'ready'; tabId: number; pageName: string | null };

/** The id in `?tab=`: a positive whole number, else null. */
export function tabIdFromSearch(search: string): number | null {
  const raw = new URLSearchParams(search).get('tab');
  if (raw === null || !/^[1-9]\d{0,15}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

/**
 * The page as the Report names it: origin plus path, without query, fragment or user info, or
 * `file://` plus the path (07-R5.2); null for any other scheme or an unreadable address.
 * Stand-in until the integration task: it is replaced by reportTarget of tabTarget.ts (task 2.1).
 */
export function pageName(url: string | undefined): string | null {
  if (url === undefined) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol === 'file:') return `file://${parsed.pathname}`;
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  return `${parsed.origin}${parsed.pathname}`;
}

export function usePanelTab(search: string = window.location.search): PanelTab {
  const tabId = tabIdFromSearch(search);
  const [tab, setTab] = useState<PanelTab>(() =>
    tabId === null ? { status: 'invalid' } : { status: 'reading', tabId },
  );

  useEffect(() => {
    if (tabId === null) return;
    let live = true;
    chrome.tabs.get(tabId).then(
      (found) => {
        if (live) setTab({ status: 'ready', tabId, pageName: pageName(found.url) });
      },
      () => {
        // The tab is gone or cannot be read; the panel still belongs to it.
        if (live) setTab({ status: 'ready', tabId, pageName: null });
      },
    );
    return () => {
      live = false;
    };
  }, [tabId]);

  return tab;
}
