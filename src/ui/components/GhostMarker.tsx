import { useRef, useState } from 'react';
import { MARKER_LABEL_HALF_WIDTH, MARKER_LABEL_ROOM } from '../../core/constants';
import { Glyph } from '../glyphs/Glyph';
import type { Marker } from '../state/markers';

export interface GhostMarkerProps {
  marker: Marker;
  stageWidth: number;
  selected: boolean;
  /** The label is shown (hover or selection, and not dismissed with Escape). */
  labelShown: boolean;
  onSelect: () => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
}

interface Placement {
  vertical: 'above' | 'below';
  horizontal: 'start' | 'center' | 'end';
}

function place(x: number, top: number, width: number): Placement {
  let horizontal: Placement['horizontal'] = 'center';
  if (x < MARKER_LABEL_HALF_WIDTH) horizontal = 'start';
  else if (x > width - MARKER_LABEL_HALF_WIDTH) horizontal = 'end';
  return { vertical: top < MARKER_LABEL_ROOM ? 'below' : 'above', horizontal };
}

/** Where the label fits in the part of the Stage that is scrolled into view, or null. */
function measure(element: HTMLElement): Placement | null {
  const stage = element.closest('.stage');
  if (stage === null) return null;
  const visible = stage.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  return place(box.left + box.width / 2 - visible.left, box.top - visible.top, stage.clientWidth);
}

/**
 * One ghost on the Stage (spec 04 R2.2, R2.5): a button out of the tab order (the Ledger is the
 * keyboard route), with the species glyph, impact as size and border (stage.css, from
 * MARKER_STYLE) and the label as text. The label belongs to the same box as the button, so the
 * pointer can move onto it without closing it.
 */
export function GhostMarker(props: GhostMarkerProps) {
  const { marker, selected } = props;
  const ref = useRef<HTMLDivElement>(null);
  // Measured on hover against the visible part of the Stage; before that, against the canvas.
  const [measured, setMeasured] = useState<Placement | null>(null);
  const placement = measured ?? place(marker.x, marker.y - marker.size / 2, props.stageWidth);
  return (
    <div
      ref={ref}
      className={`ghost-marker ghost-marker--${marker.impact}${selected ? ' ghost-marker--selected' : ''}`}
      style={{ left: marker.x, top: marker.y }}
      data-ghost-id={marker.ghostId}
      onPointerEnter={() => {
        if (ref.current !== null) setMeasured(measure(ref.current));
        props.onPointerEnter();
      }}
      onPointerLeave={props.onPointerLeave}
    >
      <button
        type="button"
        tabIndex={-1}
        className="ghost-marker__button"
        aria-label={marker.label}
        onClick={props.onSelect}
      >
        <Glyph species={marker.species} />
      </button>
      {props.labelShown && (
        <span
          className={`ghost-marker__tip ghost-marker__tip--${placement.vertical} ghost-marker__tip--${placement.horizontal}`}
        >
          <span className="ghost-marker__label">{marker.label}</span>
        </span>
      )}
    </div>
  );
}
