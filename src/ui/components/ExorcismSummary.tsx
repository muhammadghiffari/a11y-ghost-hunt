import type { Ref } from 'react';
import type { ExorcismSummary as Summary } from '../state/exorcismText';
import { targetText } from '../state/ledgerText';

export interface ExorcismSummaryProps {
  summary: Summary | null;
  notice: string | null;
  pending: string | null;
  /** Focus lands here after a single fix, whose card goes away with the re-audit. */
  summaryRef: Ref<HTMLDivElement>;
}

/**
 * The result of the last move in a polite live region (R5.2): fixed, remaining and new
 * ghosts with the Haunting Level before and after, and every new ghost listed (R5.5). The
 * "checking again" line between a fix and its re-audit is shown but not announced.
 */
export function ExorcismSummary(props: ExorcismSummaryProps) {
  const { summary, notice, pending } = props;
  return (
    <div ref={props.summaryRef} className="exorcism-summary" tabIndex={-1}>
      {pending !== null && <p className="exorcism-summary__pending">{pending}</p>}
      <div role="status" className="exorcism-summary__live">
        {summary !== null && <p className="exorcism-summary__text">{summary.text}</p>}
        {summary !== null && summary.newGhosts.length > 0 && (
          <ul className="exorcism-summary__new" aria-label="New ghosts">
            {summary.newGhosts.map((ghost, index) => (
              <li key={`${String(index)}:${ghost.id}`}>
                {ghost.species}: {ghost.ruleId} on <code>{targetText(ghost.target)}</code>
              </li>
            ))}
          </ul>
        )}
        {summary === null && notice !== null && <p>{notice}</p>}
      </div>
    </div>
  );
}
