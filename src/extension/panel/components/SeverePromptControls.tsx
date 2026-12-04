import { ClipboardCopy } from 'lucide-react';
import { useId } from 'react';
import type { Ghost } from '../../../core/types';
import { ICON_PROPS } from '../../../ui/iconProps';
import { FIX_PROMPT_MAX_GHOSTS } from '../../constants';
import { fixPromptText, severeGhosts } from '../../fixPrompt';
import {
  COPY_SEVERE_LABEL,
  PROMPT_NOTE,
  severeCaption,
  severePromptSubject,
} from '../state/panelText';
import type { CopyPrompt } from '../state/useCopyPrompt';
import { CopyFeedback } from './CopyFeedback';

const KEY = 'severe';

export interface SeverePromptControlsProps {
  ghosts: readonly Ghost[];
  address: string;
  resultId: number;
  copier: CopyPrompt;
}

/**
 * Above the Ledger's list (07-R16.2, R16.5): the note that a prompt can hold the page's text,
 * and, when the audit has serious or critical ghosts, "Copy prompt for the serious and critical
 * ghosts" with how many it holds, and what its last copy did.
 */
export function SeverePromptControls(props: SeverePromptControlsProps) {
  const { copier, resultId } = props;
  const captionId = useId();
  const { chosen, total } = severeGhosts(props.ghosts);
  return (
    <div className="panel-copy">
      <p className="panel-copy__note">{PROMPT_NOTE}</p>
      {total > 0 && (
        <>
          <button
            type="button"
            className="button"
            aria-describedby={captionId}
            onClick={() => {
              copier.copy(
                resultId,
                KEY,
                fixPromptText(props.address, chosen, { outOf: total }),
                severePromptSubject(chosen.length),
              );
            }}
          >
            <ClipboardCopy {...ICON_PROPS} />
            <span>{COPY_SEVERE_LABEL}</span>
          </button>
          <p id={captionId} className="panel-copy__caption">
            {severeCaption(total, FIX_PROMPT_MAX_GHOSTS)}
          </p>
          <CopyFeedback outcome={copier.outcomeFor(resultId, KEY)} />
        </>
      )}
    </div>
  );
}
