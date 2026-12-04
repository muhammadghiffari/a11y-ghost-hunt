import { diffGhosts } from '../core/diff';
import type { Ghost } from '../core/types';
import { targetText } from '../ui/state/ledgerText';

// "Before and after" (spec 07 Requirement 17): what changed since the last Haunt of the same page.
// The panel keeps the last finished audit's target and ghosts in memory only, and compares the
// next audit with them using spec 01's diffGhosts. Pure: no chrome.*, no DOM, no storage.

/** What the panel remembers of one finished audit: no more than the Ledger already shows. */
export interface HauntMemory {
  /** The Report target's name: the page's address without query or fragment. */
  target: string;
  ghosts: ReadonlyArray<Pick<Ghost, 'id' | 'ruleId' | 'target'>>;
}

/** One ghost the last Haunt had and this one has not. */
export interface ExorcisedGhost {
  id: string;
  ruleId: string;
  /** Its selector as the Ledger writes it (frames joined with " >> "). */
  selector: string;
}

export interface SinceLastHaunt {
  /** In diffGhosts' order (by id). */
  exorcised: ExorcisedGhost[];
  newCount: number;
  stillCount: number;
}

/** What to remember of an audit of `target`. */
export function hauntMemory(
  target: string,
  ghosts: ReadonlyArray<Pick<Ghost, 'id' | 'ruleId' | 'target'>>,
): HauntMemory {
  return {
    target,
    ghosts: ghosts.map((g) => ({ id: g.id, ruleId: g.ruleId, target: [...g.target] })),
  };
}

/**
 * The change from `previous` to `current` (07-R17.2), or null when there is nothing to compare:
 * no earlier audit in this panel, or one of another page (07-R17.3).
 */
export function sinceLastHaunt(
  previous: HauntMemory | null,
  current: HauntMemory,
): SinceLastHaunt | null {
  if (previous === null || previous.target !== current.target) return null;
  const diff = diffGhosts(previous.ghosts, current.ghosts);
  const before = new Map(previous.ghosts.map((g) => [g.id, g]));
  return {
    exorcised: diff.fixed.map((id) => {
      const ghost = before.get(id);
      return {
        id,
        ruleId: ghost?.ruleId ?? id,
        selector: ghost === undefined ? '' : targetText(ghost.target),
      };
    }),
    newCount: diff.new.length,
    stillCount: diff.remaining.length,
  };
}

/** "Since the last Haunt: 2 exorcised, 1 new, 5 still here" (07-R17.2). */
export function sinceLastHauntText(since: SinceLastHaunt): string {
  return `Since the last Haunt: ${String(since.exorcised.length)} exorcised, ${String(since.newCount)} new, ${String(since.stillCount)} still here`;
}
