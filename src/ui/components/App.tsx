import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_WIDTH, MAX_MARKERS, STAGE_MIN_SIZE } from '../../core/constants';
import { mapResults } from '../../core/ghosts';
import { buildReport } from '../../core/report';
import { sanitizeHtml } from '../../core/sanitize';
import { GlyphSprite } from '../glyphs/GlyphSprite';
import { NO_FILTERS, announcementText, applyFilters, type Filters } from '../state/filters';
import { ghostHeadingId } from '../state/ledgerText';
import { hasPagePosition, layoutMarkers } from '../state/markers';
import { noticeLines } from '../state/noticeText';
import { fitScale } from '../state/stageFit';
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
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // True from a Haunt until its audit ends, so only the button that started it shows it is
  // working (an Exorcism re-audit uses the same run and must not).
  const [hauntPending, setHauntPending] = useState(false);
  // The Stage's inner width, measured by the Stage itself; null until it is on the page.
  const [stageAvailable, setStageAvailable] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const audit = useAudit(width);
  const { run } = audit;

  useEffect(() => {
    if (audit.status !== 'auditing') setHauntPending(false);
  }, [audit.status]);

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

  // The filters apply to the Ledger and the markers alike (R3.2).
  const shown = useMemo(
    () => (found === null ? [] : applyFilters(found.ghosts, filters)),
    [found, filters],
  );
  // The frame keeps the audited width, so the page lays out as it was audited and the ghost
  // rects stay in page px. A CSS transform scales it down to fit the Stage (R1.4), and the
  // markers are laid out with the same scale (layoutMarkers `scale`, spec 04 design), so they
  // keep their impact sizes (R2.2) and stay inside the Stage. The canvas is never smaller than
  // STAGE_MIN_SIZE, so the spiral always finds room.
  const scale = fitScale(stageAvailable, width);
  const stageWidth = Math.max(width * scale, STAGE_MIN_SIZE);
  const stageHeight = Math.max(audit.frameHeight * scale, STAGE_MIN_SIZE);
  const layout = useMemo(
    () => (found === null ? null : layoutMarkers(shown, { scale, stageWidth, stageHeight })),
    [found, shown, scale, stageWidth, stageHeight],
  );
  // A selection only counts while its ghost is in the current result (an Exorcism can remove it).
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
  // The meter shows the change of the last Exorcism move once its re-audit answered (R4.3).
  const levelChange =
    exorcism.summary !== null && exorcism.summary.levelBefore !== null
      ? { before: exorcism.summary.levelBefore, after: exorcism.summary.levelAfter }
      : null;

  const scrollBehavior: ScrollBehavior = motion.reduced ? 'auto' : 'smooth';

  // Marker to Ledger (R2.3): select, then move focus to the row's heading and bring it into view.
  const selectFromMarker = useCallback(
    (ghostId: string): void => {
      setSelectedId(ghostId);
      const index = found?.ghosts.findIndex((g) => g.id === ghostId) ?? -1;
      const heading = document.getElementById(ghostHeadingId(index));
      if (heading === null) return;
      heading.focus({ preventScroll: true });
      heading.closest('li')?.scrollIntoView({ block: 'center', behavior: scrollBehavior });
    },
    [found, scrollBehavior],
  );

  // Ledger to marker (R2.3): select, and scroll the Stage so the marker is in the middle of it.
  // Focus stays on the button; the status region says what happened.
  const showOnPage = useCallback(
    (ghostId: string): void => {
      setSelectedId(ghostId);
      const stage = stageRef.current;
      const ghost = found?.ghosts.find((g) => g.id === ghostId);
      if (stage === null || ghost === undefined || !hasPagePosition(ghost)) return;
      const marker = layout?.markers.find((m) => m.ghostId === ghostId);
      // A ghost past the cap has no marker; the Stage still scrolls to where it is (its page px
      // times the Stage scale, as for the markers).
      const x = marker?.x ?? (ghost.rect.x + ghost.rect.width / 2) * scale;
      const y = marker?.y ?? (ghost.rect.y + ghost.rect.height / 2) * scale;
      stage.scrollIntoView({ block: 'nearest', behavior: scrollBehavior });
      stage.scrollTo({
        left: x - stage.clientWidth / 2,
        top: y - stage.clientHeight / 2,
        behavior: scrollBehavior,
      });
      announce(
        marker === undefined
          ? `The Haunted Page is scrolled to this ghost. It has no marker, because only the first ${String(MAX_MARKERS)} ghosts get one.`
          : `Shown on the Haunted Page: ${marker.label}.`,
      );
    },
    [found, layout, scale, scrollBehavior, announce],
  );

  const changeFilters = useCallback(
    (next: Filters): void => {
      setFilters(next);
      if (found !== null) {
        announce(announcementText(applyFilters(found.ghosts, next).length, found.ghosts.length));
      }
    },
    [found, announce],
  );

  // Returns the refusal text when the page has no safe form to audit, else null.
  const onHaunt = useCallback(
    (source: string, _width: number, name: string): string | null => {
      setTargetName(name);
      setHauntPending(true);
      // A new page starts with no filter and no selection; an Exorcism of it keeps both.
      setFilters(NO_FILTERS);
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
        sections={{ ledger: found !== null, exorcism: exorcism.active }}
      />
      <main id="main" className="site-main" tabIndex={-1}>
        {/* Any Haunt ends the one-time intro at once (known issue 4). */}
        <Hero firstRun={notices === null} hauntStarted={audit.runId > 0} />
        {/* DOM order is the visual order (spec 04 R1.3): Séance Table, Haunted Page, Ledger. */}
        <SeanceTable
          onHaunt={onHaunt}
          onWidthChange={setWidth}
          notices={notices}
          busy={hauntPending && audit.status === 'auditing'}
        />
        <HauntedPage
          audit={audit}
          width={width}
          scale={scale}
          stageWidth={stageWidth}
          stageHeight={stageHeight}
          onStageWidth={setStageAvailable}
          layout={layout}
          total={shown.length}
          selectedId={selected}
          onSelectMarker={selectFromMarker}
          stageRef={stageRef}
        />
        {(found !== null || exorcism.active) && (
          // One column beside the Haunted Page from 1024 px: the Ledger, then Exorcism (R1.3).
          <div className="results-column">
            {found !== null && (
              <Ledger
                ghosts={found.ghosts}
                shown={shown}
                shadows={found.shadows}
                report={found.report}
                filters={filters}
                onFiltersChange={changeFilters}
                selectedId={selected}
                onShowOnPage={showOnPage}
                levelChange={levelChange}
              />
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
