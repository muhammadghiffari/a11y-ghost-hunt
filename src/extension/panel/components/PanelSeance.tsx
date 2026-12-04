import { Eraser, RotateCcw } from 'lucide-react';
import { useEffect, useRef, type FormEvent } from 'react';
import { HauntButton } from '../../../ui/components/HauntButton';
import { Notices } from '../../../ui/components/Notices';
import { ICON_PROPS } from '../../../ui/iconProps';
import type { PanelAudit } from '../state/usePanelAudit';
import {
  AUDITING_TEXT,
  CLEAR_LABEL,
  INVALID_TAB_TEXT,
  PAGE_CHANGED_TEXT,
  RETRY_LABEL,
  markedText,
} from '../state/panelText';

/**
 * The Séance Table region of the side panel (spec 07 R4.3): the tool's markup pattern and
 * styles (`section.seance`, its heading), holding the live tab's controls: the page's address,
 * the Haunt button, how many ghosts are marked on the page with "Clear ghosts from the page", the
 * panel's one alert region (07-R7.6) with "Try the audit again", and the notices. It never shows
 * the web app's intake controls, because a live page is audited at its own width.
 */
export function PanelSeance(props: { audit: PanelAudit }) {
  const { audit } = props;
  const retryRef = useRef<HTMLButtonElement>(null);
  const failure = audit.failure;
  const invalid = audit.status === 'invalid';
  const alertText = invalid ? INVALID_TAB_TEXT : (failure?.text ?? audit.pageAlert ?? '');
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
      {audit.result !== null && (
        // 07-R3.11: the markers are in a closed shadow root, so the panel says how many there are.
        <div className="panel-seance__marks">
          {audit.marks !== null && <p>{markedText(audit.marks.drawn)}</p>}
          <button
            type="button"
            className="button"
            onClick={() => {
              audit.clearPage();
            }}
          >
            <Eraser {...ICON_PROPS} />
            <span>{CLEAR_LABEL}</span>
          </button>
        </div>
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
