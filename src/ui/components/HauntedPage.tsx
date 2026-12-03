import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, type Ref } from 'react';
import { ICON_PROPS } from '../iconProps';
import type { MarkerLayout } from '../state/markers';
import type { UseAudit } from '../state/useAudit';
import { AuditFrame } from './AuditFrame';
import { GhostOverlay } from './GhostOverlay';
import { MarkerNotice } from './MarkerNotice';

export interface HauntedPageProps {
  audit: UseAudit;
  /** The audited width in page px. */
  width: number;
  /** Stage px per page px (the page is scaled down to fit the Stage). */
  scale: number;
  /** The Stage canvas size in Stage px: the scaled page, at least STAGE_MIN_SIZE each way. */
  stageWidth: number;
  stageHeight: number;
  /** Gets the Stage's inner width, so the page can be fitted to it. */
  onStageWidth: (width: number) => void;
  /** Markers of the finished audit (after the Ledger filters), or null while there is none. */
  layout: MarkerLayout | null;
  /** Ghosts the Ledger shows with the current filters, for the cap notice. */
  total: number;
  selectedId: string | null;
  onSelectMarker: (ghostId: string) => void;
  stageRef: Ref<HTMLDivElement>;
}

/** The next step for an audit that did not finish (spec 04 R9.3: the reason, then what to do). */
const NEXT_STEP: Record<'TIMEOUT' | 'RUNNER_ERROR', string> = {
  TIMEOUT: 'Long or complex pages can take longer. Try again, or haunt one section of the page.',
  RUNNER_ERROR:
    'Something in the page stopped the audit. Try again, or haunt a smaller part of the page.',
};

/**
 * The audited page in its sandbox with the ghost markers above it (spec 01 R2, spec 04 R2): an
 * unlit window before the first Haunt, the summoning while an audit runs, and a lit window once
 * it is done. An audit that times out or fails says why and offers a retry, which takes focus
 * (spec 04 design, Error Handling). The status line is not a live region here: the app
 * announces it through its StatusRegion.
 */
export function HauntedPage(props: HauntedPageProps) {
  const { audit, layout } = props;
  const retryRef = useRef<HTMLButtonElement>(null);
  // A page the Sanitizer refused is reported beside the paste box, so it is not repeated here.
  const code = audit.error?.code;
  const retryable = audit.status === 'error' && (code === 'TIMEOUT' || code === 'RUNNER_ERROR');
  const errorMessage = code === 'NO_FIXED_POINT' ? null : audit.errorMessage;

  useEffect(() => {
    if (retryable) retryRef.current?.focus();
  }, [retryable, audit.runId]);

  const state =
    audit.status === 'done' ? 'lit' : audit.status === 'auditing' ? 'summoning' : audit.status;
  return (
    <section
      id="haunted-page"
      className={`panel haunted-page haunted-page--${state}`}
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
        stageWidth={props.stageWidth}
        stageHeight={props.stageHeight}
        scale={props.scale}
        onStageWidth={props.onStageWidth}
        stageRef={props.stageRef}
        frameRef={audit.frameRef}
        statusMessage={audit.statusMessage}
        errorMessage={errorMessage}
        live={false}
        errorAction={
          retryable && (
            <div className="haunted-page__retry">
              <p>{NEXT_STEP[code]}</p>
              <button
                ref={retryRef}
                type="button"
                className="button"
                onClick={() => {
                  audit.rerun();
                }}
              >
                <RotateCcw {...ICON_PROPS} />
                <span>Try the audit again</span>
              </button>
            </div>
          )
        }
      >
        {layout !== null && (
          <GhostOverlay
            markers={layout.markers}
            stageWidth={props.stageWidth}
            selectedId={props.selectedId}
            onSelect={props.onSelectMarker}
          />
        )}
      </AuditFrame>
    </section>
  );
}
