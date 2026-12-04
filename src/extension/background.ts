// The service worker (spec 07 design.md, "Service worker"). A click on the toolbar button, or
// the _execute_action shortcut, opens the side panel for that tab, and that is all: no state,
// no listener for other extensions or pages, no network. The panel does the rest itself.
import { PANEL_PAGE, PANEL_TAB_PARAM } from './constants';

chrome.action.onClicked.addListener((tab) => {
  if (tab.id === undefined) return;
  // Both calls start in the same task as the click; setOptions is not awaited, so the user
  // gesture that sidePanel.open needs is still there (unverified, to be confirmed by the spike,
  // U4: the spike measured that open() without a gesture rejects, not this path).
  void chrome.sidePanel.setOptions({
    tabId: tab.id,
    path: `${PANEL_PAGE}?${PANEL_TAB_PARAM}=${String(tab.id)}`,
    enabled: true,
  });
  void chrome.sidePanel.open({ tabId: tab.id });
});
