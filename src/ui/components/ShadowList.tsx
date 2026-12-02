import type { Shadow } from '../../core/types';
import { targetText, wcagText } from '../state/ledgerText';

/** axe's "needs review" nodes, apart from the ghosts; they never change the level (spec 01 R3.6). */
export function ShadowList(props: { shadows: readonly Shadow[] }) {
  const { shadows } = props;
  return (
    <details className="shadow-list">
      <summary>Shadows (needs a human look): {shadows.length}</summary>
      <p>
        Automated rules could not decide on these elements, so they are not counted as ghosts and do
        not change the Haunting Level. Check each one by hand.
      </p>
      {shadows.length > 0 && (
        <ul className="ledger__list">
          {shadows.map((shadow, index) => (
            <li key={`${String(index)}:${shadow.id}`} className="ghost-row">
              <h3>
                {shadow.species}: {shadow.ruleId}
              </h3>
              <dl className="facts">
                <dt>Problem</dt>
                <dd>{shadow.help}</dd>
                <dt>Why it needs a look</dt>
                <dd>{shadow.message}</dd>
                <dt>WCAG</dt>
                <dd>{wcagText(shadow.wcag)}</dd>
                <dt>Element</dt>
                <dd>
                  <code>{targetText(shadow.target)}</code>
                </dd>
                <dt>HTML</dt>
                <dd>
                  <code className="snippet">{shadow.html}</code>
                </dd>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
