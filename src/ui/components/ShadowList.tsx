import type { Shadow } from '../../core/types';
import { Glyph } from '../glyphs/Glyph';
import { targetText, wcagText } from '../state/ledgerText';

/**
 * axe's "needs review" nodes, apart from the ghosts (spec 01 R3.6, spec 04 R3.5). They have no
 * impact, never change the level and are not filtered, so their stone has a plain edge.
 */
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
            <li key={`${String(index)}:${shadow.id}`} className="ghost-row ghost-row--shadow">
              <div className="ghost-row__head">
                <span className="tombstone" aria-hidden="true">
                  <Glyph species={shadow.species} />
                </span>
                <div className="ghost-row__title">
                  <h3 className="ghost-row__heading">
                    <span className="ghost-row__species">{shadow.species}:</span>{' '}
                    <span className="ghost-row__rule">{shadow.ruleId}</span>
                  </h3>
                </div>
              </div>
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
