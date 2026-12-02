import type { RefObject } from 'react';
import { SANDBOX_ATTRIBUTE } from '../../core/constants';

export interface AuditFrameProps {
  srcDoc: string | null;
  runId: number;
  width: number;
  height: number;
  frameRef: RefObject<HTMLIFrameElement>;
  /** Status line text, for example "Auditing...". */
  statusMessage: string;
  /** Alert region text, or null. */
  errorMessage: string | null;
  /**
   * True (the default): the status line is its own polite live region. The app passes false and
   * announces the same text through its one StatusRegion instead (spec 04 task 5.3).
   */
  live?: boolean | undefined;
}

/**
 * Hosts the audited page. The sandbox is exactly `allow-scripts`: never add allow-same-origin
 * (it would give the page the app's origin), allow-top-navigation, allow-popups or allow-forms.
 */
export function AuditFrame(props: AuditFrameProps) {
  const live = props.live ?? true;
  return (
    <div>
      {live ? (
        <p role="status" aria-live="polite" id="audit-status">
          {props.statusMessage}
        </p>
      ) : (
        <p id="audit-status">{props.statusMessage}</p>
      )}
      <p role="alert" id="audit-error">
        {props.errorMessage}
      </p>
      {props.srcDoc !== null && (
        // The frame keeps the audited width, so it scrolls inside this region instead of
        // widening the page; the region is focusable so the keyboard can scroll it (spec 04 R1.4).
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scroll region must be focusable
        <div className="stage" role="region" tabIndex={0} aria-label="Haunted Page, scrollable">
          <iframe
            key={props.runId}
            ref={props.frameRef}
            title="Audited page"
            sandbox={SANDBOX_ATTRIBUTE}
            srcDoc={props.srcDoc}
            style={{ width: props.width, height: props.height, border: 0, background: 'white' }}
          />
        </div>
      )}
    </div>
  );
}
