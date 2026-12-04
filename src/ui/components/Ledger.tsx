import { useRef, useState, type ReactNode } from 'react';
import type { Ghost, Report, Shadow } from '../../core/types';
import { NO_FILTERS, type Filters } from '../state/filters';
import { ghostCountText, ghostHeadingId } from '../state/ledgerText';
import { GhostRow } from './GhostRow';
import { HauntMeter, type LevelChange } from './HauntMeter';
import { LedgerFilters } from './LedgerFilters';
import { ReportDownloads } from './ReportDownloads';
import { ShadowList } from './ShadowList';

export interface LedgerProps {
  /** Every ghost of the audit, in ghost order. */
  ghosts: readonly Ghost[];
  /** The ghosts that pass the filters, in ghost order (the markers show the same list). */
  shown: readonly Ghost[];
  shadows: readonly Shadow[];
  /** The Report of the same audit: its level is the one shown, and it is what gets downloaded. */
  report: Report;
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
  selectedId: string | null;
  onShowOnPage: (ghostId: string) => void;
  levelChange: LevelChange | null;
  /** Shown right after the download buttons; the extension's side panel says what a report holds. */
  downloadNote?: ReactNode;
  /** Shown above the filters and the list when there are ghosts (the side panel's copy controls). */
  beforeList?: ReactNode;
  /** More controls for one ghost's row, given its heading id (the side panel's "Copy fix prompt"). */
  rowActions?: (ghost: Ghost, headingId: string) => ReactNode;
}

/**
 * The audit result as plain, semantic HTML (spec 04 R3): the Haunting meter, the count, the
 * downloads, the filters, every ghost that passes them as a tombstone card, and the Shadows
 * apart. The rows rise in once when the audit completes (ledger.css), not when a filter changes.
 */
export function Ledger(props: LedgerProps) {
  const { ghosts, shown, shadows, report } = props;
  const allRef = useRef<HTMLButtonElement>(null);
  // The Ledger mounts once per finished audit; the reveal belongs to that moment only.
  const [reveal, setReveal] = useState(true);
  const indexOf = new Map<Ghost, number>(ghosts.map((ghost, index) => [ghost, index]));
  // At most one row is current, even if two ghosts were ever to share an id (R3.4).
  const currentIndex =
    props.selectedId === null ? -1 : ghosts.findIndex((g) => g.id === props.selectedId);

  const changeFilters = (next: Filters): void => {
    setReveal(false);
    props.onFiltersChange(next);
  };

  return (
    <section id="ledger" className="panel ledger" aria-labelledby="ledger-heading">
      <h2 id="ledger-heading">Ledger</h2>
      <HauntMeter level={report.level} change={props.levelChange} />
      <div className="ledger__summary">
        <p>{ghostCountText(ghosts)}</p>
        <ReportDownloads report={report} />
        {props.downloadNote}
      </div>
      {ghosts.length === 0 ? (
        <p className="empty-state">
          No automated violations found. Automated tools can&apos;t find every issue, so check by
          hand too.
        </p>
      ) : (
        <>
          {props.beforeList}
          <LedgerFilters
            ghosts={ghosts}
            filters={props.filters}
            shown={shown.length}
            onChange={changeFilters}
            allRef={allRef}
          />
          {shown.length === 0 ? (
            <div className="ledger__no-match">
              <p>No ghosts match these filters.</p>
              <button
                type="button"
                className="button"
                onClick={() => {
                  changeFilters(NO_FILTERS);
                  // This button goes away with the filters; focus moves to "All", which is now pressed.
                  allRef.current?.focus();
                }}
              >
                Show all ghosts
              </button>
            </div>
          ) : (
            <ol
              className={`ledger__list${reveal ? ' ledger__list--reveal' : ''}`}
              aria-label="Ghosts"
            >
              {shown.map((ghost) => {
                const index = indexOf.get(ghost) ?? -1;
                const headingId = ghostHeadingId(index);
                return (
                  <GhostRow
                    key={`${String(index)}:${ghost.id}`}
                    ghost={ghost}
                    headingId={headingId}
                    selected={index === currentIndex}
                    onShowOnPage={() => {
                      props.onShowOnPage(ghost.id);
                    }}
                    actions={props.rowActions?.(ghost, headingId)}
                  />
                );
              })}
            </ol>
          )}
        </>
      )}
      <ShadowList shadows={shadows} />
    </section>
  );
}
