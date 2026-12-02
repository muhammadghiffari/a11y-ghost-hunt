import { useCallback, useMemo, useState } from 'react';
import { DEFAULT_WIDTH } from '../../core/constants';
import { mapResults } from '../../core/ghosts';
import { buildReport } from '../../core/report';
import { sanitizeHtml } from '../../core/sanitize';
import { GlyphSprite } from '../glyphs/GlyphSprite';
import { noticeLines } from '../state/noticeText';
import { useAudit } from '../state/useAudit';
import { useMotionPreference } from '../state/useMotionPreference';
import { Atmosphere } from './Atmosphere';
import { HauntedPage } from './HauntedPage';
import { Hero } from './Hero';
import { Ledger } from './Ledger';
import { SeanceTable } from './SeanceTable';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { SkipLink } from './SkipLink';

export function App() {
  const motion = useMotionPreference();
  const [notices, setNotices] = useState<string[] | null>(null);
  const [width, setWidth] = useState<number>(DEFAULT_WIDTH);
  const [targetName, setTargetName] = useState('');
  const audit = useAudit(width);
  const { run } = audit;

  // Returns the refusal text when the page has no safe form to audit, else null.
  const onHaunt = useCallback(
    (source: string, _width: number, name: string): string | null => {
      setTargetName(name);
      const result = sanitizeHtml(source, new DOMParser());
      // Always start the run: a refused page ends it at once with no frame and no ghosts, so
      // the previous page's result never stays next to the refusal (spec 01 R1.6).
      run(source);
      if (!result.ok) {
        // Notices from an earlier page must not stay next to the refusal. An empty list keeps
        // the first-run state as it was: shown until one Haunt has really happened.
        setNotices((previous) => (previous === null ? null : []));
        return result.error.message;
      }
      setNotices(noticeLines(result.value.report));
      return null;
    },
    [run],
  );

  // Ghosts and Shadows only from a finished run; a running, failed or refused run shows none.
  const found = useMemo(() => {
    if (audit.status !== 'done' || audit.payload === null) return null;
    const { ghosts, shadows } = mapResults(audit.payload);
    const report = buildReport({
      name: targetName,
      width,
      axeVersion: audit.payload.axeVersion,
      ghosts,
      shadows,
    });
    return { ghosts, shadows, report };
  }, [audit.status, audit.payload, targetName, width]);

  return (
    <div className="app">
      <SkipLink />
      <GlyphSprite />
      <Atmosphere />
      <SiteHeader
        reduced={motion.reduced}
        lockedBySystem={motion.lockedBySystem}
        onToggle={motion.toggle}
      />
      <main id="main" className="site-main" tabIndex={-1}>
        <Hero firstRun={notices === null} />
        {/* DOM order is the visual order (spec 04 R1.3): Séance Table, Haunted Page, Ledger. */}
        <SeanceTable onHaunt={onHaunt} onWidthChange={setWidth} notices={notices} />
        <HauntedPage audit={audit} width={width} />
        {found !== null && (
          <Ledger ghosts={found.ghosts} shadows={found.shadows} report={found.report} />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
