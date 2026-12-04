import { useId } from 'react';
import type { CopyOutcome } from '../state/useCopyPrompt';
import { COPY_BY_HAND_LABEL, COPY_FAILED_TEXT, copiedLine } from '../state/panelText';

/**
 * What a copy button's last copy did (07-R16.3). Copied: a visible line saying what is on the
 * clipboard (the status region announces "Copied"). Refused: an alert with the honest reason and
 * the prompt in a read-only box, so it can be selected and copied by hand.
 */
export function CopyFeedback(props: { outcome: CopyOutcome | null }) {
  const boxId = useId();
  const { outcome } = props;
  if (outcome === null) return null;
  if (outcome.ok) return <p className="panel-copy__done">{copiedLine(outcome.subject)}</p>;
  return (
    <div className="panel-copy__failed">
      <p role="alert">{COPY_FAILED_TEXT}</p>
      <label htmlFor={boxId}>{COPY_BY_HAND_LABEL}</label>
      <textarea id={boxId} className="panel-copy__text" readOnly rows={8} value={outcome.text} />
    </div>
  );
}
