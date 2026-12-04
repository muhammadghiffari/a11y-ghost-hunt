import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, type FormEvent } from 'react';
import { HauntButton } from '../../../ui/components/HauntButton';
import { Notices } from '../../../ui/components/Notices';
import { ICON_PROPS } from '../../../ui/iconProps';
import type { PanelAudit } from '../state/usePanelAudit';
import {
  AUDITING_TEXT,
  INVALID_TAB_TEXT,
  PAGE_CHANGED_TEXT,
  RETRY_LABEL,
} from '../state/panelText';

/**
 * The Séance Table region of the side panel (spec 07 R4.3): the tool's markup pattern and
 * styles (`section.seance`, its heading), holding the live tab's controls: the page's address,
 * the Haunt button, the panel's one alert region (07-R7.6) with "Try the audit again", and the
 * notices. It never shows the web app's intake controls, because a live page is audited at its
 * own width. "Clear ghosts from the page" arrives with the Overlay (task 3.4).
 */
export function PanelSeance(props: { audit: PanelAudit }) {
  const { audit } = props;
  const retryRef = useRef<HTMLButtonElement>(null);
  const failure = audit.failure;
  const invalid = audit.status === 'invalid';
  const alertText = invalid ? INVALID_TAB_TEXT : (failure?.text ?? '');
  const retry = failure?.retry === true;

  // As in the web app's Haunted Page: a failed audit's retry takes focus.
  useEffect(() => {
    if (retry) retryRef.current?.focus();
  }, [retry, failure]);

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!audit.busy) audit.haunt();
  };

  return (
    <section className="seance panel-seance" aria-labelledby="seance-heading">
      <h2 id="seance-heading">Séance Table</h2>
      {audit.pageName !== null && (
        <p className="seance__page">
          Page: <span className="evidence">{audit.pageName}</span>
        </p>
      )}
      {!invalid && (
        <form className="panel-seance__form" onSubmit={onSubmit}>
          <HauntButton busy={audit.busy} disabled={audit.busy} />
          {audit.busy && <p className="caption">{AUDITING_TEXT}</p>}
        </form>
      )}
      {audit.status === 'pageChanged' && <p>{PAGE_CHANGED_TEXT}</p>}
      {/* Present from the first render and changed in place, so every failure is announced. */}
      <p role="alert" className="panel-alert">
        {alertText}
      </p>
      {retry && (
        <button
          ref={retryRef}
          type="button"
          className="button"
          onClick={() => {
            audit.haunt();
          }}
        >
          <RotateCcw {...ICON_PROPS} />
          <span>{RETRY_LABEL}</span>
        </button>
      )}
      <Notices lines={audit.notices} />
    </section>
  );
}
