import { diffGhosts } from '../../core/diff';
import { hauntingLevel } from '../../core/level';
import type { Ghost } from '../../core/types';
import type { ApplyResult } from '../../exorcism/types';

/** What changed the source: an Exorcism, or a step through the history. */
export type HistoryMove = 'apply' | 'undo' | 'redo' | 'reset';

export interface ExorcismSummary {
  /** The sentence for the polite live region (R5.2). */
  text: string;
  /** Ghosts the re-audit found that were not there before, listed in full (R5.5). */
  newGhosts: Ghost[];
  /** Ids whose recipe made a change but which the re-audit still reports (R5.3). */
  stillHaunted: string[];
  /** The Haunting Level before the move (null when unknown) and after it, for the meter (04-R4.3). */
  levelBefore: number | null;
  levelAfter: number;
}

function count(n: number, one: string, many: string): string {
  return `${String(n)} ${n === 1 ? one : many}`;
}

const MOVE_TEXT: Record<Exclude<HistoryMove, 'apply'>, string> = {
  undo: 'Undid the last exorcism.',
  redo: 'Redid the exorcism.',
  reset: 'Back to the original page.',
};

/**
 * The before/after summary of one move, from the ghosts before it and the re-audit after it.
 * For an Exorcism: "7 fixed, 2 remaining, 0 new. Haunting level 62 to 18." plus explicit
 * sentences for new ghosts and for fixes that were applied but are still reported.
 */
export function summarize(
  move: HistoryMove,
  before: readonly Ghost[] | null,
  after: readonly Ghost[],
  applied: readonly string[],
): ExorcismSummary {
  const levelBefore = before === null ? null : hauntingLevel(before);
  const levelAfter = hauntingLevel(after);
  const level =
    levelBefore === null
      ? `Haunting level is now ${String(levelAfter)}.`
      : `Haunting level ${String(levelBefore)} to ${String(levelAfter)}.`;
  if (move !== 'apply' || before === null) {
    const lead = move === 'apply' ? 'The page was exorcised.' : MOVE_TEXT[move];
    return { text: `${lead} ${level}`, newGhosts: [], stillHaunted: [], levelBefore, levelAfter };
  }
  const diff = diffGhosts(before, after);
  const afterIds = new Set(after.map((g) => g.id));
  const stillHaunted = [...new Set(applied)].filter((id) => afterIds.has(id)).sort();
  const newIds = new Set(diff.new);
  const newGhosts = after.filter((g) => newIds.has(g.id));
  const parts = [
    `${String(diff.fixed.length)} fixed, ${String(diff.remaining.length)} remaining, ${String(diff.new.length)} new. ${level}`,
  ];
  if (stillHaunted.length > 0) {
    parts.push(
      `${count(stillHaunted.length, 'fix was', 'fixes were')} applied but the audit still reports ${stillHaunted.length === 1 ? 'its ghost' : 'their ghosts'}: Applied, still haunted.`,
    );
  }
  if (newGhosts.length > 0) {
    parts.push(
      `${count(newGhosts.length, 'new ghost', 'new ghosts')} appeared after this exorcism, listed below.`,
    );
  }
  return { text: parts.join(' '), newGhosts, stillHaunted, levelBefore, levelAfter };
}

/** Shown when an Exorcism had nothing to write ("Apply produced no changes", design.md). */
export function nothingToChangeText(skipped: ApplyResult['skipped']): string {
  if (skipped.length === 0) return 'Nothing to change: these fixes are already in the page.';
  return `Nothing to change. ${count(skipped.length, 'fix was', 'fixes were')} skipped: ${skipped.map((s) => s.reason).join(' ')}`;
}

/** Shown right after an Exorcism, until the re-audit answers. */
export function appliedText(changes: number, skipped: number): string {
  const skippedText = skipped > 0 ? ` ${count(skipped, 'fix was', 'fixes were')} skipped.` : '';
  return `Exorcised: ${count(changes, 'change', 'changes')} made.${skippedText} Checking the page again.`;
}

/** `4.53:1`, rounded down like axe does, so a ratio never looks better than it is. */
export function ratioText(ratio: number): string {
  return `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;
}
