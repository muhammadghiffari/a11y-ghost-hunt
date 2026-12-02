import type { Ghost } from '../../core/types';
import type { Change } from '../../exorcism/types';
import { targetText } from '../state/ledgerText';

export interface ChangeListProps {
  changes: readonly Change[];
  /** The ghosts the changes were made for. */
  ghosts: readonly Ghost[];
  /** The id of the ghost's plan card when it is still on screen, else null. */
  cardIdFor: (ghostId: string) => string | null;
}

function shown(value: string | null, missing: string): string {
  return value === null ? missing : value === '' ? '(empty)' : value;
}

/** Every Change of the last Exorcism, linked to its ghost (R7.1). */
export function ChangeList(props: ChangeListProps) {
  const byId = new Map(props.ghosts.map((g) => [g.id, g]));
  return (
    <ol className="change-list" aria-label="Changes in the last exorcism">
      {props.changes.map((change, index) => {
        const ghost = byId.get(change.ghostId);
        const name = ghost === undefined ? change.ghostId : `${ghost.species}: ${ghost.ruleId}`;
        const card = props.cardIdFor(change.ghostId);
        return (
          <li key={`${String(index)}:${change.ghostId}`} className="change-list__item">
            <p>
              {card === null ? name : <a href={`#${card}`}>{name}</a>}
              {ghost !== undefined && (
                <>
                  {' '}
                  on <code>{targetText(ghost.target)}</code>
                </>
              )}
            </p>
            <p className="fix-preview__value">
              <span className="fix-preview__label">
                {change.kind === 'attr' ? 'Attribute' : 'Page title'}
              </span>{' '}
              <code>{change.kind === 'attr' ? change.name : 'title'}</code>
            </p>
            <p className="fix-preview__value">
              <span className="fix-preview__label">Before</span>{' '}
              <code>{shown(change.before, '(not set)')}</code>
            </p>
            <p className="fix-preview__value">
              <span className="fix-preview__label">After</span>{' '}
              <code>{shown(change.after, '(removed)')}</code>
            </p>
          </li>
        );
      })}
    </ol>
  );
}
