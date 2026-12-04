import type { SinceLastHaunt } from '../../sinceLastHaunt';
import { sinceLastHauntText } from '../../sinceLastHaunt';

/** The name of the section and of its list of exorcised ghosts. */
export const SINCE_HEADING = 'Since the last Haunt';
export const EXORCISED_LIST_LABEL = 'Exorcised since the last Haunt';

/**
 * Above the Ledger, after a Haunt of the same page (07-R17.2): "Since the last Haunt: N
 * exorcised, N new, N still here", then each exorcised ghost by rule and selector. Rendered only
 * when there is something to compare (07-R17.3).
 */
export function SinceLastHauntSection(props: { since: SinceLastHaunt }) {
  const { since } = props;
  return (
    <section className="panel panel-since" aria-label={SINCE_HEADING}>
      <p className="panel-since__summary">{sinceLastHauntText(since)}.</p>
      {since.exorcised.length > 0 && (
        <ul className="panel-since__list" aria-label={EXORCISED_LIST_LABEL}>
          {since.exorcised.map((ghost) => (
            <li key={ghost.id}>
              <code>{ghost.ruleId}</code> on <code>{ghost.selector}</code>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
