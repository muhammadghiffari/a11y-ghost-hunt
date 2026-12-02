import type { Ref } from 'react';
import type { MarkerLayout } from '../state/markers';
import type { UseAudit } from '../state/useAudit';
import { AuditFrame } from './AuditFrame';
import { GhostOverlay } from './GhostOverlay';
import { MarkerNotice } from './MarkerNotice';

export interface HauntedPageProps {
  audit: UseAudit;
  width: number;
  /** The Stage canvas height: the frame height, at least STAGE_MIN_SIZE. */
  stageHeight: number;
  /** Markers of the finished audit (after the Ledger filters), or null while there is none. */
  layout: MarkerLayout | null;
  /** Ghosts the Ledger shows with the current filters, for the cap notice. */
  total: number;
  selectedId: string | null;
  onSelectMarker: (ghostId: string) => void;
  stageRef: Ref<HTMLDivElement>;
}

/**
 * The audited page in its sandbox with the ghost markers above it (spec 01 R2, spec 04 R2). The
 * status line is not a live region here: the app announces it through its StatusRegion.
 */
export function HauntedPage(props: HauntedPageProps) {
  const { audit, layout } = props;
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
        <p className="caption empty-state">
          Nothing haunted yet. Choose a demo or paste a page above.
        </p>
      )}
      {layout !== null && layout.hiddenByCap > 0 && (
        <MarkerNotice shown={layout.markers.length} total={props.total} />
      )}
      <AuditFrame
        srcDoc={audit.srcDoc}
        runId={audit.runId}
        width={props.width}
        height={audit.frameHeight}
        stageHeight={props.stageHeight}
        stageRef={props.stageRef}
        frameRef={audit.frameRef}
        statusMessage={audit.statusMessage}
        errorMessage={errorMessage}
        live={false}
      >
        {layout !== null && (
          <GhostOverlay
            markers={layout.markers}
            stageWidth={props.width}
            selectedId={props.selectedId}
            onSelect={props.onSelectMarker}
          />
        )}
      </AuditFrame>
    </section>
  );
}
