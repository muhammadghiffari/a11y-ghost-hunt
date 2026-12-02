import { levelSentence } from '../../core/level';
import type { Ghost, Report, Shadow } from '../../core/types';
import { ghostCountText } from '../state/ledgerText';
import { GhostRow } from './GhostRow';
import { ReportDownloads } from './ReportDownloads';
import { ShadowList } from './ShadowList';

export interface LedgerProps {
  ghosts: readonly Ghost[];
  shadows: readonly Shadow[];
  /** The Report of the same audit: its level is the one shown, and it is what gets downloaded. */
  report: Report;
}

/**
 * The audit result as plain, semantic HTML (spec 01 task 9): the Haunting Level, every ghost in
 * ghost order, and the Shadows apart. Filters, markers and styling come with spec 04.
 */
export function Ledger(props: LedgerProps) {
  const { ghosts, shadows, report } = props;
  return (
    <section id="ledger" className="panel ledger" aria-labelledby="ledger-heading">
      <h2 id="ledger-heading">Ledger</h2>
      <p className="ledger__level">{levelSentence(report.level)}</p>
      <p>{ghostCountText(ghosts)}</p>
      <ReportDownloads report={report} />
      {ghosts.length === 0 ? (
        <p>
          No automated violations found. Automated tools can&apos;t find every issue, so check by
          hand too.
        </p>
      ) : (
        <ol className="ledger__list" aria-label="Ghosts">
          {ghosts.map((ghost, index) => (
            <GhostRow key={`${String(index)}:${ghost.id}`} ghost={ghost} />
          ))}
        </ol>
      )}
      <ShadowList shadows={shadows} />
    </section>
  );
}
