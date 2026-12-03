import {
  useCallback,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type MutableRefObject,
  type ReactNode,
  type Ref,
} from 'react';

export interface StageProps {
  /** The canvas size in Stage px: the audited page at `scale` (at least STAGE_MIN_SIZE). */
  width: number;
  height: number;
  /** Stage px per page px. The frame inside is scaled by it with a CSS transform; 1 by default. */
  scale?: number | undefined;
  /** Gets the Stage's inner width now and whenever it changes, so the page can be fitted to it. */
  onWidth?: ((width: number) => void) | undefined;
  stageRef?: Ref<HTMLDivElement> | undefined;
  /** The iframe and the layers above it (markers, later the lenses of spec 02). */
  children: ReactNode;
}

/**
 * The Haunted Page's scroll region (spec 04 R1.4): focusable and named, so the keyboard can scroll
 * it. The frame inside keeps the audited width, so the page lays out as it was audited, and is
 * scaled down with a transform until it fits the Stage's width (design pass): no sideways scroll.
 * The canvas has the scaled size, so the markers above the frame share its Stage px.
 */
export function Stage(props: StageProps) {
  const { stageRef, onWidth } = props;
  const own = useRef<HTMLDivElement | null>(null);
  const setRef = useCallback(
    (element: HTMLDivElement | null): void => {
      own.current = element;
      if (typeof stageRef === 'function') stageRef(element);
      else if (stageRef !== null && stageRef !== undefined) {
        (stageRef as MutableRefObject<HTMLDivElement | null>).current = element;
      }
    },
    [stageRef],
  );

  // Measured before paint, so the first frame is already fitted. The gutter is reserved in CSS,
  // so a scrollbar coming or going never changes the width and the fit cannot oscillate.
  useLayoutEffect(() => {
    const element = own.current;
    if (element === null || onWidth === undefined) return;
    const report = (): void => {
      onWidth(element.clientWidth);
    };
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(report);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [onWidth]);

  // Computed values, like the marker positions, are the only inline styles (spec 04 design).
  const canvas: CSSProperties & Record<'--frame-scale', string> = {
    width: props.width,
    height: props.height,
    '--frame-scale': String(props.scale ?? 1),
  };
  // The window around the scroll region carries the viewfinder corners and the light; on the
  // scroll region itself they would scroll away with the page.
  return (
    <div className="stage-window">
      <div
        ref={setRef}
        className="stage"
        role="region"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scroll region must be focusable
        tabIndex={0}
        aria-label="Haunted Page, scrollable"
      >
        <div className="stage__canvas" style={canvas}>
          {props.children}
        </div>
      </div>
    </div>
  );
}
