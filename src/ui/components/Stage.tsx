import type { ReactNode, Ref } from 'react';

export interface StageProps {
  /** The canvas size in CSS px: the audited width and the frame height (at least STAGE_MIN_SIZE). */
  width: number;
  height: number;
  stageRef?: Ref<HTMLDivElement> | undefined;
  /** The iframe and the layers above it (markers, later the lenses of spec 02). */
  children: ReactNode;
}

/**
 * The Haunted Page's scroll region (spec 04 R1.4): focusable and named, so the keyboard can scroll
 * it. The canvas inside keeps the audited size, so the page scrolls here instead of widening the
 * app, and the layers above the frame share its coordinates.
 */
export function Stage(props: StageProps) {
  return (
    <div
      ref={props.stageRef}
      className="stage"
      role="region"
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scroll region must be focusable
      tabIndex={0}
      aria-label="Haunted Page, scrollable"
    >
      <div className="stage__canvas" style={{ width: props.width, height: props.height }}>
        {props.children}
      </div>
    </div>
  );
}
