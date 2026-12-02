import { diffArrays } from 'diff';

/** Comments, tags, text runs, and any single leftover character, so nothing is ever dropped. */
const TOKEN = /<!--[\s\S]*?-->|<[^>]*>|[^<]+|[\s\S]/g;

/** Splits HTML into tags and text for the diff. Joining the tokens gives `html` back (R7.4). */
export function tokenizeForDiff(html: string): string[] {
  return html.match(TOKEN) ?? [];
}

export type DiffOp = { op: 'keep' | 'add' | 'remove'; token: string };
export type DiffRow = DiffOp | { op: 'skip'; count: number };

/** Token-level diff of two sides (R7.2): keep and remove give `before`, keep and add give `after`. */
export function diffTokens(before: readonly string[], after: readonly string[]): DiffOp[] {
  return diffArrays([...before], [...after]).flatMap((part) => {
    const op: DiffOp['op'] = part.added ? 'add' : part.removed ? 'remove' : 'keep';
    return part.value.map((token) => ({ op, token }));
  });
}

/**
 * Collapses each run of unchanged tokens into `{ op: 'skip', count }`, keeping `context`
 * tokens next to every change (none at the start or end of the document). A diff without
 * changes becomes a single skip.
 */
export function collapseUnchanged(ops: readonly DiffOp[], context: number): DiffRow[] {
  const rows: DiffRow[] = [];
  let i = 0;
  while (i < ops.length) {
    const op = ops[i];
    if (op === undefined) break;
    if (op.op !== 'keep') {
      rows.push(op);
      i += 1;
      continue;
    }
    let j = i;
    while (j < ops.length && ops[j]?.op === 'keep') j += 1;
    const head = i === 0 ? 0 : context;
    const tail = j === ops.length ? 0 : context;
    const hidden = j - i - head - tail;
    if (hidden > 0) {
      rows.push(
        ...ops.slice(i, i + head),
        { op: 'skip', count: hidden },
        ...ops.slice(j - tail, j),
      );
    } else {
      rows.push(...ops.slice(i, j));
    }
    i = j;
  }
  return rows;
}
