import type { Ghost } from '../../../core/types';
import { targetText } from '../../../ui/state/ledgerText';
import { fixPromptText } from '../../fixPrompt';
import { COPY_ROW_LABEL, rowPromptSubject } from '../state/panelText';
import type { CopyPrompt } from '../state/useCopyPrompt';
import { CopyFeedback } from './CopyFeedback';

export interface CopyPromptButtonProps {
  ghost: Ghost;
  /** The page's address as the Report names it; the prompt drops any query or fragment. */
  address: string;
  /** The row's heading, which describes the button, as it does "Show on page". */
  headingId: string;
  resultId: number;
  copier: CopyPrompt;
}

/** "Copy fix prompt" in one Ledger row (07-R16.1), with what its last copy did under it. */
export function CopyPromptButton(props: CopyPromptButtonProps) {
  const { ghost, copier, resultId } = props;
  const key = `ghost:${ghost.id}`;
  return (
    <>
      <button
        type="button"
        className="button"
        aria-describedby={props.headingId}
        onClick={() => {
          copier.copy(
            resultId,
            key,
            fixPromptText(props.address, [ghost]),
            rowPromptSubject(ghost.ruleId, targetText(ghost.target)),
          );
        }}
      >
        {COPY_ROW_LABEL}
      </button>
      <div className="panel-copy__row-feedback">
        <CopyFeedback outcome={copier.outcomeFor(resultId, key)} />
      </div>
    </>
  );
}
