import { IMPACTS } from '../../core/constants';
import type { Ghost, Impact } from '../../core/types';

const IMPACT_NAMES: Record<Impact, string> = {
  critical: 'Critical',
  serious: 'Serious',
  moderate: 'Moderate',
  minor: 'Minor',
};

/** The impact as a word, so it is never shown by color alone (spec 04 R5.4). */
export function impactName(impact: Impact): string {
  return IMPACT_NAMES[impact];
}

function plural(n: number, one: string, many: string): string {
  return `${String(n)} ${n === 1 ? one : many}`;
}

/** "9 ghosts: 2 critical, 4 serious, 2 moderate, 1 minor." Impacts with no ghosts are left out. */
export function ghostCountText(ghosts: ReadonlyArray<Pick<Ghost, 'impact'>>): string {
  const total = plural(ghosts.length, 'ghost', 'ghosts');
  const parts = IMPACTS.map(
    (impact) => [impact, ghosts.filter((g) => g.impact === impact).length] as const,
  )
    .filter(([, n]) => n > 0)
    .map(([impact, n]) => `${String(n)} ${impact}`);
  return parts.length === 0 ? `${total}.` : `${total}: ${parts.join(', ')}.`;
}

/** The success criteria, or a plain statement that the rule names none. */
export function wcagText(wcag: readonly string[]): string {
  return wcag.length === 0 ? 'None listed (best practice)' : wcag.join(', ');
}

/** A target as one line: frames joined with " >> ", as in the ghost id. */
export function targetText(target: readonly string[]): string {
  return target.join(' >> ');
}

/** The id of the Ledger heading of the ghost at this index of the audit's ghost list. */
export function ghostHeadingId(index: number): string {
  return `ghost-${String(index)}-heading`;
}
