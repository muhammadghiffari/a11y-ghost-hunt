import { SPECIES } from '../../core/constants';
import type { Ghost, Impact, Species } from '../../core/types';

/** The Ledger filters (R3.2). They apply to the Ledger and to the markers, combined with AND. */
export interface Filters {
  impact: Impact | 'all';
  species: Species | 'all';
}

export const NO_FILTERS: Readonly<Filters> = { impact: 'all', species: 'all' };

type Filterable = Pick<Ghost, 'impact' | 'species'>;

export function matchesFilters(ghost: Filterable, filters: Filters): boolean {
  return (
    (filters.impact === 'all' || ghost.impact === filters.impact) &&
    (filters.species === 'all' || ghost.species === filters.species)
  );
}

/** The ghosts that match both filters, in their original order. Never mutates the input. */
export function applyFilters<G extends Filterable>(ghosts: readonly G[], filters: Filters): G[] {
  return ghosts.filter((ghost) => matchesFilters(ghost, filters));
}

/** "Showing 3 of 9 ghosts", for the status region (R3.3). "ghost" only when the total is 1. */
export function announcementText(shown: number, total: number): string {
  return `Showing ${String(shown)} of ${String(total)} ${total === 1 ? 'ghost' : 'ghosts'}`;
}

/**
 * How many ghosts each impact button would show, given the species filter (faceted counts), so a
 * button never promises rows that the other filter hides.
 */
export function impactCounts(
  ghosts: readonly Filterable[],
  species: Filters['species'],
): Record<Impact | 'all', number> {
  const matching = applyFilters(ghosts, { impact: 'all', species });
  const of = (impact: Impact): number => matching.filter((g) => g.impact === impact).length;
  return {
    all: matching.length,
    critical: of('critical'),
    serious: of('serious'),
    moderate: of('moderate'),
    minor: of('minor'),
  };
}

/**
 * The species options of the select, in SPECIES order: every species the audit found, plus the
 * selected one, with the number of ghosts it would show given the impact filter.
 */
export function speciesOptions(
  ghosts: readonly Filterable[],
  filters: Filters,
): Array<{ species: Species; count: number }> {
  const present = new Set(ghosts.map((g) => g.species));
  return SPECIES.filter((s) => present.has(s) || filters.species === s).map((species) => ({
    species,
    count: applyFilters(ghosts, { impact: filters.impact, species }).length,
  }));
}
