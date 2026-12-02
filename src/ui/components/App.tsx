import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_WIDTH, STAGE_MIN_SIZE } from '../../core/constants';
import { mapResults } from '../../core/ghosts';
import { buildReport } from '../../core/report';
import { sanitizeHtml } from '../../core/sanitize';
import { GlyphSprite } from '../glyphs/GlyphSprite';
import { layoutMarkers } from '../state/markers';
import { noticeLines } from '../state/noticeText';
import { useAnnouncer } from '../state/useAnnouncer';
import { useAudit } from '../state/useAudit';
import { useExorcism } from '../state/useExorcism';
import { useMotionPreference } from '../state/useMotionPreference';
import { Atmosphere } from './Atmosphere';
import { ExorcismPanel } from './ExorcismPanel';
import { HauntedPage } from './HauntedPage';
import { Hero } from './Hero';
import { Ledger } from './Ledger';
import { SeanceTable } from './SeanceTable';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { SkipLink } from './SkipLink';
import { StatusRegion } from './StatusRegion';

export function App() {
  const motion = useMotionPreference();
  const { announcement, announce } = useAnnouncer();
  const [notices, setNotices] = useState<string[] | null>(null);
  const [width, setWidth] = useState<number>(DEFAULT_WIDTH);
  const [targetName, setTargetName] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const audit = useAudit(width);
  const { run } = audit;

  // The audit status ("Auditing...", "Audit finished: ...") goes through the one status region
  // (spec 01 R2.7, spec 04 task 5.3); the line in the Haunted Page shows the same text.
  useEffect(() => {
    if (audit.statusMessage !== '') announce(audit.statusMessage);
  }, [audit.statusMessage, audit.runId, announce]);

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

  // The marker layer has the canvas size: the audited width and the frame height, never smaller
  // than STAGE_MIN_SIZE, so the spiral always finds room (spec 04 design).
  const stageHeight = Math.max(audit.frameHeight, STAGE_MIN_SIZE);
  const layout = useMemo(
    () =>
      found === null
        ? null
        : layoutMarkers(found.ghosts, {
            scale: 1,
            stageWidth: Math.max(width, STAGE_MIN_SIZE),
            stageHeight,
          }),
    [found, width, stageHeight],
  );
  // A selection only counts while its ghost is in the current result.
  const selected =
    found !== null && selectedId !== null && found.ghosts.some((g) => g.id === selectedId)
      ? selectedId
      : null;

  // Exorcism edits the Sanitized HTML and re-audits each new source through the same run
  // (spec 03 task 8.1), so its plan always belongs to the ghosts on screen.
  const exorcism = useExorcism({
    ghosts: found?.ghosts ?? null,
    status: audit.status,
    runId: audit.runId,
    width,
    run,
  });
  const { start, stop } = exorcism;

  // Returns the refusal text when the page has no safe form to audit, else null.
  const onHaunt = useCallback(
    (source: string, _width: number, name: string): string | null => {
      setTargetName(name);
      setSelectedId(null);
      const result = sanitizeHtml(source, new DOMParser());
      // Always start the run: a refused page ends it at once with no frame and no ghosts, so
      // the previous page's result never stays next to the refusal (spec 01 R1.6).
      run(source);
      if (!result.ok) {
        // Notices from an earlier page must not stay next to the refusal. An empty list keeps
        // the first-run state as it was: shown until one Haunt has really happened.
        setNotices((previous) => (previous === null ? null : []));
        stop();
        return result.error.message;
      }
      setNotices(noticeLines(result.value.report));
      // A new page starts a new Exorcism: its original is the Sanitized HTML that was audited.
      start(result.value.html);
      return null;
    },
    [run, start, stop],
  );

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
        <HauntedPage
          audit={audit}
          width={width}
          stageHeight={stageHeight}
          layout={layout}
          total={found?.ghosts.length ?? 0}
          selectedId={selected}
          onSelectMarker={setSelectedId}
          stageRef={stageRef}
        />
        {(found !== null || exorcism.active) && (
          // One column beside the Haunted Page from 1024 px: the Ledger, then Exorcism (R1.3).
          <div className="results-column">
            {found !== null && (
              <Ledger ghosts={found.ghosts} shadows={found.shadows} report={found.report} />
            )}
            {exorcism.active && <ExorcismPanel exorcism={exorcism} targetName={targetName} />}
          </div>
        )}
        {/* Inside a landmark, so axe's region rule holds; out of the grid flow (visually hidden). */}
        <StatusRegion announcement={announcement} />
      </main>
      <SiteFooter />
    </div>
  );
}
