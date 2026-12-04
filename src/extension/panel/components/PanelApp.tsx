import { GhostMark } from '../../../ui/components/GhostMark';
import { MotionToggle } from '../../../ui/components/MotionToggle';
import { SiteFooter } from '../../../ui/components/SiteFooter';
import { SkipLink } from '../../../ui/components/SkipLink';
import { useMotionPreference } from '../../../ui/state/useMotionPreference';
import { usePanelTab } from '../state/usePanelTab';
import { PanelSeance } from './PanelSeance';

/**
 * The side panel (spec 07 R4.2): a skip link, a header with the wordmark as the page's one
 * <h1> and the Reduce motion toggle, <main id="main"> with the Séance Table region, and the
 * footer. One column, built for 320 CSS px. The Ledger joins <main> with the audit (task 2.9);
 * the footer gets "Privacy and permissions" and "What Ghost Hunt can't do" in task 6.2.
 */
export function PanelApp() {
  const motion = useMotionPreference();
  const tab = usePanelTab();
  return (
    <div className="panel-app">
      <SkipLink />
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
        <PanelSeance tab={tab} />
      </main>
      <SiteFooter />
    </div>
  );
}
