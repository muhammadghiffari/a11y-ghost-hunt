import { useMemo, useState } from 'react';
import { GhostMark } from '../../../ui/components/GhostMark';
import { Ledger } from '../../../ui/components/Ledger';
import { MotionToggle } from '../../../ui/components/MotionToggle';
import { SkipLink } from '../../../ui/components/SkipLink';
import { StatusRegion } from '../../../ui/components/StatusRegion';
import { GlyphSprite } from '../../../ui/glyphs/GlyphSprite';
import { applyFilters } from '../../../ui/state/filters';
import { useAnnouncer } from '../../../ui/state/useAnnouncer';
import { useMotionPreference } from '../../../ui/state/useMotionPreference';
import { REPORT_NOTE } from '../state/panelText';
import { tabIdFromSearch } from '../state/panelTab';
import { usePanelAudit } from '../state/usePanelAudit';
import { useCopyPrompt } from '../state/useCopyPrompt';
import { CopyPromptButton } from './CopyPromptButton';
import { LimitsSection } from './LimitsSection';
import { PanelSeance } from './PanelSeance';
import { PrivacySection } from './PrivacySection';
import { SeverePromptControls } from './SeverePromptControls';
import { SinceLastHauntSection } from './SinceLastHauntSection';

/**
 * The side panel (spec 07 R4.2): a skip link, a header with the wordmark as the page's one
 * <h1> and the Reduce motion toggle, <main id="main"> with the Séance Table region and then the
 * Ledger of the last finished audit, and the footer with "Privacy and permissions" and "What
 * Ghost Hunt can't do". One column, built for 320 CSS px. The Ledger drives the markers on the
 * page: its filters, "Show on page" and the selected row (07-R4.4, R4.5). Focus stays in the
 * panel; only the page scrolls.
 */
export function PanelApp() {
  const motion = useMotionPreference();
  const { announcement, announce } = useAnnouncer();
  const [tabId] = useState(() => tabIdFromSearch(window.location.search));
  const audit = usePanelAudit(tabId, { announce });
  // "Copy fix prompt" (07-R16): from the click to the clipboard, nothing stored or sent.
  const copier = useCopyPrompt({ announce });
  const { result, resultId, filters } = audit;

  const shown = useMemo(
    () => (result === null ? [] : applyFilters(result.ghosts, filters)),
    [result, filters],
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
        {/* 07-R17: only after a Haunt of the same page as the last finished one. */}
        {result !== null && result.since !== null && (
          <SinceLastHauntSection key={`since-${String(resultId)}`} since={result.since} />
        )}
        {result !== null && (
          <Ledger
            key={resultId}
            ghosts={result.ghosts}
            shown={shown}
            shadows={result.shadows}
            report={result.report}
            filters={filters}
            onFiltersChange={audit.setFilters}
            selectedId={audit.selectedId}
            onShowOnPage={(ghostId) => {
              // 07-R8.4: under reduced motion (the system's or the toggle's) the page jumps.
              audit.showOnPage(ghostId, motion.reduced);
            }}
            levelChange={null}
            downloadNote={<p className="panel-report-note">{REPORT_NOTE}</p>}
            beforeList={
              <SeverePromptControls
                ghosts={result.ghosts}
                address={result.report.target.name}
                resultId={resultId}
                copier={copier}
              />
            }
            rowActions={(ghost, headingId) => (
              <CopyPromptButton
                ghost={ghost}
                address={result.report.target.name}
                headingId={headingId}
                resultId={resultId}
                copier={copier}
              />
            )}
          />
        )}
        {/* Inside a landmark, so axe's region rule holds; visually hidden. */}
        <StatusRegion announcement={announcement} />
      </main>
      {/* 07-R4.2: the footer holds the privacy statement and the limits, written once in the code. */}
      <footer className="panel-footer">
        <PrivacySection />
        <LimitsSection />
      </footer>
    </div>
  );
}
