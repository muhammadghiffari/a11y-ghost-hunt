import type { UseAudit } from '../state/useAudit';
import { AuditFrame } from './AuditFrame';

export interface HauntedPageProps {
  audit: UseAudit;
  width: number;
}

/**
 * The audited page in its sandbox, with the audit status line and error region (spec 01 R2).
 * The status line is not a live region here: the app announces it through its StatusRegion.
 */
export function HauntedPage(props: HauntedPageProps) {
  const { audit } = props;
  // A page the Sanitizer refused is reported beside the paste box, so it is not repeated here.
  const errorMessage = audit.error?.code === 'NO_FIXED_POINT' ? null : audit.errorMessage;
  return (
    <section
      id="haunted-page"
      className="panel haunted-page"
      aria-labelledby="haunted-page-heading"
    >
      <h2 id="haunted-page-heading">Haunted Page</h2>
      {audit.status === 'idle' && (
        <p className="caption">Nothing haunted yet. Choose a demo or paste a page above.</p>
      )}
      <AuditFrame
        srcDoc={audit.srcDoc}
        runId={audit.runId}
        width={props.width}
        height={audit.frameHeight}
        frameRef={audit.frameRef}
        statusMessage={audit.statusMessage}
        errorMessage={errorMessage}
        live={false}
      />
    </section>
  );
}
