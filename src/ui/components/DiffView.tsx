import { useMemo } from 'react';
import { DIFF_CONTEXT } from '../../core/constants';
import { collapseUnchanged, diffTokens, tokenizeForDiff } from '../../exorcism/htmlDiff';

export interface DiffViewProps {
  before: string;
  after: string;
}

const MARK = { add: '+', remove: '-', keep: ' ' } as const;
const SPOKEN = { add: 'Added: ', remove: 'Removed: ', keep: '' } as const;

/**
 * The original and fixed source, tokenized by tag and text (R7.2). Additions carry `+` and
 * removals `-` as visible text (never color alone, plus words for screen readers), and long
 * unchanged runs collapse into "N unchanged". Whitespace-only unchanged tokens are not drawn.
 */
export function DiffView(props: DiffViewProps) {
  const rows = useMemo(
    () =>
      collapseUnchanged(
        diffTokens(tokenizeForDiff(props.before), tokenizeForDiff(props.after)),
        DIFF_CONTEXT,
      ),
    [props.before, props.after],
  );
  return (
    <ol className="diff" aria-label="HTML diff, original to fixed">
      {rows.map((row, index) => {
        if (row.op === 'skip') {
          return (
            <li key={index} className="diff__skip">
              {row.count} unchanged
            </li>
          );
        }
        if (row.op === 'keep' && row.token.trim() === '') return null;
        return (
          <li key={index} className={`diff__row diff__row--${row.op}`}>
            <span className="diff__mark" aria-hidden="true">
              {MARK[row.op]}
            </span>
            {row.op !== 'keep' && <span className="visually-hidden">{SPOKEN[row.op]}</span>}
            <code className="diff__token">{row.token}</code>
          </li>
        );
      })}
    </ol>
  );
}
