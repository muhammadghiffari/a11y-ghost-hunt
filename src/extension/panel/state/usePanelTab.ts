import { useEffect, useState } from 'react';
import { PANEL_TAB_PARAM } from '../../constants';
import { classifyTab, reportTarget } from '../../tabTarget';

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
  const raw = new URLSearchParams(search).get(PANEL_TAB_PARAM);
  if (raw === null || !/^[1-9]\d{0,15}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

/**
 * The page as the Report names it (07-R5.2, `reportTarget`), for the "Page:" line. Only a tab
 * that `classifyTab` calls auditable or file has one: a restricted page, an unknown address and
 * an address the browser does not show give null. The line shows the name only; the Report's
 * width is the Content script's to measure, so the width given here is a placeholder.
 */
export function tabPageName(url: string | undefined): string | null {
  if (url === undefined) return null;
  const tabClass = classifyTab(url);
  if (tabClass !== 'auditable' && tabClass !== 'file') return null;
  const target = reportTarget(url, 1);
  return target.ok ? target.value.name : null;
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
        if (live) setTab({ status: 'ready', tabId, pageName: tabPageName(found.url) });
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
