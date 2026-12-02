import type { Ghost } from './types';

export interface GhostDiff {
  /** Only in before: the fix removed them. */
  fixed: string[];
  /** In both. */
  remaining: string[];
  /** Only in after: the change created them. */
  new: string[];
}

/** Ids without repeats, in code-unit order (the default sort compares UTF-16 code units). */
function sortedIds(ids: Iterable<string>): string[] {
  return [...new Set(ids)].sort();
}

/**
 * Partitions the ghost ids of two audits of the same page (R6). The three lists are disjoint,
 * fixed plus remaining are the before ids, remaining plus new are the after ids, and equal
 * input gives empty fixed and new lists.
 */
export function diffGhosts(
  before: ReadonlyArray<Pick<Ghost, 'id'>>,
  after: ReadonlyArray<Pick<Ghost, 'id'>>,
): GhostDiff {
  const beforeIds = new Set(before.map((ghost) => ghost.id));
  const afterIds = new Set(after.map((ghost) => ghost.id));
  return {
    fixed: sortedIds([...beforeIds].filter((id) => !afterIds.has(id))),
    remaining: sortedIds([...beforeIds].filter((id) => afterIds.has(id))),
    new: sortedIds([...afterIds].filter((id) => !beforeIds.has(id))),
  };
}
