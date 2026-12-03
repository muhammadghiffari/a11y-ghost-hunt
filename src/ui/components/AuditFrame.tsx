import type { ReactNode, Ref, RefObject } from 'react';
import { SANDBOX_ATTRIBUTE } from '../../core/constants';
import { Stage } from './Stage';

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
  /** The Stage canvas height; defaults to the frame height. The app keeps it >= STAGE_MIN_SIZE. */
  stageHeight?: number | undefined;
  /** The Stage canvas width; defaults to the frame width (no scaling). */
  stageWidth?: number | undefined;
  /** Stage px per page px: the frame is scaled to fit by a CSS transform. Defaults to 1. */
  scale?: number | undefined;
  /** Gets the Stage's inner width, so the app can fit the page to it. */
  onStageWidth?: ((width: number) => void) | undefined;
  stageRef?: Ref<HTMLDivElement> | undefined;
  /** Shown right after the error line, before the Stage: the next step, such as a retry. */
  errorAction?: ReactNode;
  /** Layers drawn above the frame inside the Stage, such as the ghost markers. */
  children?: ReactNode;
}

/**
 * Hosts the audited page. The sandbox is exactly `allow-scripts`: never add allow-same-origin
 * (it would give the page the app's origin), allow-top-navigation, allow-popups or allow-forms.
 */
export function AuditFrame(props: AuditFrameProps) {
  const live = props.live ?? true;
  return (
    <div className="audit-frame">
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
      {props.errorAction}
      {props.srcDoc !== null && (
        <Stage
          width={props.stageWidth ?? props.width}
          height={props.stageHeight ?? props.height}
          scale={props.scale}
          onWidth={props.onStageWidth}
          stageRef={props.stageRef}
        >
          <iframe
            key={props.runId}
            ref={props.frameRef}
            title="Audited page"
            sandbox={SANDBOX_ATTRIBUTE}
            srcDoc={props.srcDoc}
            style={{ width: props.width, height: props.height, border: 0, background: 'white' }}
          />
          {props.children}
        </Stage>
      )}
    </div>
  );
}
