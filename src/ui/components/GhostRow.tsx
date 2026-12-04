import type { ReactNode } from 'react';
import type { Ghost } from '../../core/types';
import { Glyph } from '../glyphs/Glyph';
import { impactName, targetText, wcagText } from '../state/ledgerText';
import { hasPagePosition } from '../state/markers';

export interface GhostRowProps {
  ghost: Ghost;
  /** The id of the row's heading, which takes focus when the ghost's marker is clicked (R2.3). */
  headingId: string;
  /** The selected ghost's row carries aria-current (R3.4). */
  selected: boolean;
  /** Scrolls the Stage to this ghost's marker. Only offered when the ghost has a page position. */
  onShowOnPage: () => void;
  /** More controls after "Show on page"; the extension's side panel adds "Copy fix prompt". */
  actions?: ReactNode;
}

/**
 * One ghost as a tombstone card (spec 04 R3.1): an arched stone with the species glyph and the
 * marker's border (size, width and style by impact), the species and rule as the heading, the
 * impact as text, then the problem, WCAG, element and snippet. Everything a marker shows is here
 * too, as text.
 */
export function GhostRow(props: GhostRowProps) {
  const { ghost, selected } = props;
  return (
    <li
      className={`ghost-row ghost-row--${ghost.impact}`}
      aria-current={selected ? 'true' : undefined}
    >
      <div className="ghost-row__head">
        <span className="tombstone" aria-hidden="true">
          <Glyph species={ghost.species} />
        </span>
        <div className="ghost-row__title">
          <h3 id={props.headingId} className="ghost-row__heading" tabIndex={-1}>
            <span className="ghost-row__species">{ghost.species}:</span>{' '}
            <span className="ghost-row__rule">{ghost.ruleId}</span>
          </h3>
          <dl className="ghost-row__impact">
            <dt>Impact</dt>
            <dd>{impactName(ghost.impact)}</dd>
          </dl>
        </div>
        {/* Selection is aria-current for assistive technology; this is its visible twin. */}
        {selected && (
          <span className="ghost-row__selected" aria-hidden="true">
            Selected
          </span>
        )}
      </div>
      <dl className="facts">
        <dt>Problem</dt>
        <dd>{ghost.help}</dd>
        <dt>WCAG</dt>
        <dd>{wcagText(ghost.wcag)}</dd>
        <dt>Element</dt>
        <dd>
          <code>{targetText(ghost.target)}</code>
        </dd>
        <dt>HTML</dt>
        <dd>
          <code className="snippet">{ghost.html}</code>
        </dd>
      </dl>
      <div className="ghost-row__actions">
        {!hasPagePosition(ghost) ? (
          // No rect, an empty one (elements in <head>) or the whole page (<html>): no marker on
          // the Stage, so this row is the only place it is (R2.7).
          <p className="ghost-row__unplaced">No position on the page</p>
        ) : (
          // Described by the heading, so a list of these buttons still says which ghost each is.
          <button
            type="button"
            className="button"
            aria-describedby={props.headingId}
            onClick={props.onShowOnPage}
          >
            Show on page
          </button>
        )}
        {props.actions}
      </div>
    </li>
  );
}
