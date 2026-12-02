import { WandSparkles } from 'lucide-react';
import type { Ghost } from '../../core/types';
import { contrastInputs } from '../../exorcism/checks';
import type { Change, PlanItem, UserInput } from '../../exorcism/types';
import { ICON_PROPS } from '../iconProps';
import { targetText } from '../state/ledgerText';
import { AssistedForm } from './AssistedForm';
import { FixPreview } from './FixPreview';
import { GuidanceBlock } from './GuidanceBlock';

export interface PlanItemCardProps {
  item: PlanItem;
  ghost: Ghost;
  /** The card's element id; the guidance block inside gets `<cardId>-guidance`. */
  cardId: string;
  busy: boolean;
  /** The recipe was applied before and the re-audit still reports this ghost (R5.3). */
  stillHaunted: boolean;
  /** For an auto item: the Changes "Exorcise" would make (R7.5). */
  autoPreview: readonly Change[] | null;
  preview: (input: UserInput) => Change[];
  onInput: (input: UserInput | null) => void;
  onExorcise: () => void;
}

/** One plan item: what is wrong, what the fix does, its preview, and its Exorcise button. */
export function PlanItemCard(props: PlanItemCardProps) {
  const { item, ghost, cardId, busy, stillHaunted } = props;
  const titleId = `${cardId}-title`;
  const guidanceId = `${cardId}-guidance`;
  const colors = item.recipeId === 'contrast-fg' ? contrastInputs(ghost) : null;
  return (
    <li className="plan-item" id={cardId}>
      <h4 id={titleId} className="plan-item__title">
        {item.title}
      </h4>
      <p className="plan-item__ghost">
        {ghost.species}: {ghost.ruleId} on <code>{targetText(ghost.target)}</code>
      </p>
      {stillHaunted && (
        <p className="plan-item__haunted">
          <strong>Applied, still haunted.</strong> The fix was written, but the audit still reports
          this ghost. <a href={`#${guidanceId}`}>Read how to fix it by hand</a>.
        </p>
      )}
      {item.mode !== 'manual' && <p>{item.description}</p>}
      {item.mode === 'auto' && (
        <>
          {props.autoPreview !== null && (
            <FixPreview
              changes={props.autoPreview}
              contrast={colors !== null && colors.ok ? colors.value : undefined}
            />
          )}
          <div className="button-row">
            <button
              type="button"
              className="button"
              aria-describedby={titleId}
              aria-disabled={busy ? true : undefined}
              onClick={() => {
                if (!busy) props.onExorcise();
              }}
            >
              <WandSparkles {...ICON_PROPS} />
              <span>Exorcise</span>
            </button>
          </div>
        </>
      )}
      {item.mode === 'assisted' && item.input !== undefined && (
        <AssistedForm
          spec={item.input}
          preview={props.preview}
          onInput={props.onInput}
          onExorcise={props.onExorcise}
          busy={busy}
        />
      )}
      {(item.mode === 'manual' || stillHaunted) && (
        <GuidanceBlock ghost={ghost} reason={item.reason} id={guidanceId} />
      )}
    </li>
  );
}
