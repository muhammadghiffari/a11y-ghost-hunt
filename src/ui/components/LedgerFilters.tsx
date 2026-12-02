import { Check } from 'lucide-react';
import type { Ref } from 'react';
import { IMPACTS, SPECIES } from '../../core/constants';
import type { Ghost, Impact } from '../../core/types';
import { ICON_PROPS } from '../iconProps';
import { announcementText, impactCounts, speciesOptions, type Filters } from '../state/filters';
import { impactName } from '../state/ledgerText';

export interface LedgerFiltersProps {
  /** Every ghost of the audit; the counts are taken from it. */
  ghosts: readonly Ghost[];
  filters: Filters;
  /** How many ghosts the filters let through. */
  shown: number;
  onChange: (filters: Filters) => void;
  /** The "All" impact button, so focus has a place to go when the filters are reset. */
  allRef?: Ref<HTMLButtonElement> | undefined;
}

const IMPACT_OPTIONS: ReadonlyArray<Impact | 'all'> = ['all', ...IMPACTS];

/**
 * The Ledger filters (spec 04 R3.2): impact as toggle buttons with `aria-pressed`, species as a
 * `<select>`, combined with AND. Pressed never relies on color: the border changes and a check
 * shows. Each option carries the count it would show, given the other filter.
 */
export function LedgerFilters(props: LedgerFiltersProps) {
  const { ghosts, filters, onChange } = props;
  const counts = impactCounts(ghosts, filters.species);
  const species = speciesOptions(ghosts, filters);
  const allSpecies = ghosts.filter(
    (g) => filters.impact === 'all' || g.impact === filters.impact,
  ).length;
  return (
    <div className="ledger-filters">
      <div className="ledger-filters__group" role="group" aria-labelledby="impact-filter-label">
        <span id="impact-filter-label" className="ledger-filters__label">
          Impact
        </span>
        <div className="ledger-filters__buttons">
          {IMPACT_OPTIONS.map((impact) => {
            const pressed = filters.impact === impact;
            return (
              <button
                key={impact}
                ref={impact === 'all' ? props.allRef : undefined}
                type="button"
                className={`button filter-button filter-button--${impact}`}
                aria-pressed={pressed}
                onClick={() => {
                  if (!pressed) onChange({ ...filters, impact });
                }}
              >
                {pressed && <Check {...ICON_PROPS} className="filter-button__check" />}
                {impact !== 'all' && <span className="impact-dot" aria-hidden="true" />}
                <span>{impact === 'all' ? 'All' : impactName(impact)}</span>
                <span className="filter-button__count">{counts[impact]}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="field ledger-filters__species">
        <label className="ledger-filters__label" htmlFor="species-filter">
          Species
        </label>
        <select
          id="species-filter"
          className="control control--select"
          value={filters.species}
          onChange={(event) => {
            const value = event.target.value;
            const next = value === 'all' ? 'all' : SPECIES.find((s) => s === value);
            if (next !== undefined) onChange({ ...filters, species: next });
          }}
        >
          <option value="all">All species ({allSpecies})</option>
          {species.map((option) => (
            <option key={option.species} value={option.species}>
              {option.species} ({option.count})
            </option>
          ))}
        </select>
      </div>
      <p className="ledger-filters__result">{announcementText(props.shown, ghosts.length)}</p>
    </div>
  );
}
