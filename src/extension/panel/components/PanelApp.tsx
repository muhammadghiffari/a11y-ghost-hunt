import { useCallback, useMemo, useState } from 'react';
import { GhostMark } from '../../../ui/components/GhostMark';
import { Ledger } from '../../../ui/components/Ledger';
import { MotionToggle } from '../../../ui/components/MotionToggle';
import { SiteFooter } from '../../../ui/components/SiteFooter';
import { SkipLink } from '../../../ui/components/SkipLink';
import { StatusRegion } from '../../../ui/components/StatusRegion';
import { GlyphSprite } from '../../../ui/glyphs/GlyphSprite';
import {
  NO_FILTERS,
  announcementText,
  applyFilters,
  type Filters,
} from '../../../ui/state/filters';
import { useAnnouncer } from '../../../ui/state/useAnnouncer';
import { useMotionPreference } from '../../../ui/state/useMotionPreference';
import { REPORT_NOTE } from '../state/panelText';
import { tabIdFromSearch } from '../state/panelTab';
import { usePanelAudit } from '../state/usePanelAudit';
import { PanelSeance } from './PanelSeance';

/** "Show on page" needs the Overlay in the page (spec 07 task 3.4); until then it does nothing. */
const SHOW_ON_PAGE_LATER = (): void => {};

/**
 * The side panel (spec 07 R4.2): a skip link, a header with the wordmark as the page's one
 * <h1> and the Reduce motion toggle, <main id="main"> with the Séance Table region and then the
 * Ledger of the last finished audit, and the footer. One column, built for 320 CSS px. The footer
 * gets "Privacy and permissions" and "What Ghost Hunt can't do" in task 6.2.
 */
export function PanelApp() {
  const motion = useMotionPreference();
  const { announcement, announce } = useAnnouncer();
  const [tabId] = useState(() => tabIdFromSearch(window.location.search));
  const audit = usePanelAudit(tabId, { announce });
  const { result, resultId } = audit;
  // The filters belong to one audit: each new result starts with none, as a new Haunt does in
  // the web app.
  const [chosen, setChosen] = useState<{ resultId: number; filters: Filters }>({
    resultId: 0,
    filters: NO_FILTERS,
  });
  const filters = chosen.resultId === resultId ? chosen.filters : NO_FILTERS;

  const shown = useMemo(
    () => (result === null ? [] : applyFilters(result.ghosts, filters)),
    [result, filters],
  );

  const changeFilters = useCallback(
    (next: Filters): void => {
      setChosen({ resultId, filters: next });
      if (result !== null) {
        announce(announcementText(applyFilters(result.ghosts, next).length, result.ghosts.length));
      }
    },
    [result, resultId, announce],
  );

  return (
    <div className="panel-app">
      <SkipLink />
      <GlyphSprite />
      <header className="panel-header">
        <h1 className="wordmark">
          <GhostMark />
          <span>A11y Ghost Hunt</span>
        </h1>
        <MotionToggle
          reduced={motion.reduced}
          lockedBySystem={motion.lockedBySystem}
          onToggle={motion.toggle}
        />
      </header>
      <main id="main" className="panel-main" tabIndex={-1}>
        <PanelSeance audit={audit} />
        {result !== null && (
          <Ledger
            key={resultId}
            ghosts={result.ghosts}
            shown={shown}
            shadows={result.shadows}
            report={result.report}
            filters={filters}
            onFiltersChange={changeFilters}
            selectedId={null}
            onShowOnPage={SHOW_ON_PAGE_LATER}
            levelChange={null}
            downloadNote={<p className="panel-report-note">{REPORT_NOTE}</p>}
          />
        )}
        {/* Inside a landmark, so axe's region rule holds; visually hidden. */}
        <StatusRegion announcement={announcement} />
      </main>
      <SiteFooter />
    </div>
  );
}
