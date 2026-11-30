import type { RefObject } from 'react';
import { SANDBOX_ATTRIBUTE } from '../../core/constants';

export interface AuditFrameProps {
  srcDoc: string | null;
  runId: number;
  width: number;
  height: number;
  frameRef: RefObject<HTMLIFrameElement>;
  /** Polite live region text, for example "Auditing...". */
  statusMessage: string;
  /** Alert region text, or null. */
  errorMessage: string | null;
}

/**
 * Hosts the audited page. The sandbox is exactly `allow-scripts`: never add allow-same-origin
 * (it would give the page the app's origin), allow-top-navigation, allow-popups or allow-forms.
 */
export function AuditFrame(props: AuditFrameProps) {
  return (
    <div>
      <p role="status" aria-live="polite" id="audit-status">
        {props.statusMessage}
      </p>
      <p role="alert" id="audit-error">
        {props.errorMessage}
      </p>
      {props.srcDoc !== null && (
        <iframe
          key={props.runId}
          ref={props.frameRef}
          title="Audited page"
          sandbox={SANDBOX_ATTRIBUTE}
          srcDoc={props.srcDoc}
          style={{ width: props.width, height: props.height, border: 0, background: 'white' }}
        />
      )}
    </div>
  );
}
