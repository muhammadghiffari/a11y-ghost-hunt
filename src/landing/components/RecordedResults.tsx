import { useMemo } from 'react';
import type { Species } from '../../core/types';
import { Glyph } from '../../ui/glyphs/Glyph';
import { impactName } from '../../ui/state/ledgerText';
import { demoHref } from '../links';
import { ghostCount, type PreviewModel } from '../previewModel';
import { RECORDED } from '../recorded';
import { RecordedLabel } from './RecordedLabel';

export interface RecordedResultsProps {
  model: PreviewModel;
}

/** "color-contrast::.note" -> ".note": the ghost's own target, for people (spec 03 R7.1). */
function targetOf(ghostId: string): string {
  const at = ghostId.indexOf('::');
  return at < 0 ? ghostId : ghostId.slice(at + 2);
}

interface RegisterRow {
  species: Species;
  ruleId: string;
  count: number;
  wcag: readonly string[];
  impact: string;
}

/**
 * The reference's results panel, filled from the recorded audit only: the Haunting Level, the
 * ghosts by species and rule with their WCAG criteria as axe-core tagged them, what the safe
 * fixes did, and a link to the demo, where the audit runs for real.
 */
export function RecordedResults({ model }: RecordedResultsProps) {
  const register = useMemo(() => {
    const rows = new Map<string, RegisterRow>();
    for (const ghost of model.ghosts) {
      const key = `${ghost.species} ${ghost.ruleId}`;
      const row = rows.get(key);
      if (row === undefined) {
        rows.set(key, {
          species: ghost.species,
          ruleId: ghost.ruleId,
          count: 1,
          wcag: ghost.wcag,
          impact: impactName(ghost.impact),
        });
      } else {
        row.count += 1;
      }
    }
    return [...rows.values()];
  }, [model]);

  const remaining = useMemo(() => {
    const byRule = new Map<string, number>();
    for (const ghost of RECORDED.after.ghosts) {
      byRule.set(ghost.ruleId, (byRule.get(ghost.ruleId) ?? 0) + 1);
    }
    return [...byRule.entries()];
  }, []);

  return (
    <div className="lp-results">
      <div className="lp-results__level">
        <p className="lp-results__figure">
          <span className="lp-results__number">{String(model.levelBefore)}</span>
          <span className="lp-results__of">of 100</span>
        </p>
        <div className="lp-results__verdict">
          <p className="lp-results__label">Haunting Level: {model.labelBefore}</p>
          <p className="lp-results__counts">
            {ghostCount(model.ghosts.length)}, {String(model.shadows)}{' '}
            {model.shadows === 1 ? 'Shadow' : 'Shadows'} <RecordedLabel />
          </p>
        </div>
      </div>
      <h3 className="lp-subhead">The ghosts it found</h3>
      <ul className="lp-register">
        {register.map((row) => (
          <li key={`${row.species}-${row.ruleId}`} className="lp-register__row">
            <Glyph species={row.species} className="lp-register__glyph" />
            <span className="lp-register__species">{row.species}</span>
            <code className="lp-register__rule">{row.ruleId}</code>
            <span className="lp-register__facts">
              {ghostCount(row.count)}, {row.impact}
              {row.wcag.length > 0 ? `, WCAG ${row.wcag.join(', ')}` : ''}
            </span>
          </li>
        ))}
      </ul>
      <dl className="lp-facts">
        <div className="lp-facts__item">
          <dt>After the safe fixes</dt>
          <dd>
            {ghostCount(model.ghostsAfter)}, Haunting Level {String(model.levelAfter)} (
            {model.labelAfter}): {String(model.summary.fixed)} fixed,{' '}
            {String(model.summary.remaining)} remaining, {String(model.summary.new)} new
          </dd>
        </div>
      </dl>
      <details className="lp-details">
        <summary>What the safe fixes changed ({String(model.changes.length)} changes)</summary>
        <ol className="lp-changes">
          {model.changes.map((change) => (
            <li key={`${change.ghostId}-${change.kind}`}>
              <code>{targetOf(change.ghostId)}</code>:{' '}
              {change.kind === 'attr' ? (
                <>
                  <code>{change.name}</code> set to <code>{change.after ?? '(removed)'}</code>
                </>
              ) : (
                <>
                  title set to <code>{change.after}</code>
                </>
              )}
            </li>
          ))}
        </ol>
        <p>
          What is left needs a person:{' '}
          {remaining.map(([rule, count]) => `${String(count)} ${rule}`).join(', ')}.
        </p>
      </details>
      <p className="lp-results__try">
        <a className="button button--primary" href={demoHref()}>
          Haunt the Cursed Bakery in the demo
        </a>
      </p>
    </div>
  );
}
