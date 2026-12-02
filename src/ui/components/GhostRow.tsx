import type { Ghost } from '../../core/types';
import { impactName, targetText, wcagText } from '../state/ledgerText';

/** One ghost as plain, semantic HTML (spec 01 task 9; spec 04 styles it later). */
export function GhostRow(props: { ghost: Ghost }) {
  const { ghost } = props;
  return (
    <li className="ghost-row">
      <h3>
        {ghost.species}: {ghost.ruleId}
      </h3>
      <dl className="facts">
        <dt>Impact</dt>
        <dd>{impactName(ghost.impact)}</dd>
        <dt>Problem</dt>
        <dd>{ghost.help}</dd>
        <dt>WCAG</dt>
        <dd>{wcagText(ghost.wcag)}</dd>
        <dt>Element</dt>
        <dd>
          <code>{targetText(ghost.target)}</code>
        </dd>
        <dt>HTML</dt>
        <dd>
          <code className="snippet">{ghost.html}</code>
        </dd>
      </dl>
      {/* No rect, so no marker on the Stage; the row is the only place this ghost is (R2.7). */}
      {ghost.rect === null && <p className="ghost-row__unplaced">No position on the page</p>}
    </li>
  );
}
