import { useEffect, useState } from 'react';
import type { Marker } from '../state/markers';
import { GhostMarker } from './GhostMarker';

export interface GhostOverlayProps {
  markers: readonly Marker[];
  stageWidth: number;
  selectedId: string | null;
  onSelect: (ghostId: string) => void;
}

function without(set: ReadonlySet<string>, id: string): ReadonlySet<string> {
  if (!set.has(id)) return set;
  const next = new Set(set);
  next.delete(id);
  return next;
}

/**
 * The marker layer above the frame (spec 04 R2.1, R2.5). It is `aria-hidden` (the Ledger holds
 * the same facts) and lets the pointer through everywhere except on the markers. A label shows
 * while its marker is hovered or selected; Escape hides every shown label without moving focus
 * or the pointer (WCAG 1.4.13), until the pointer comes back or the selection changes.
 */
export function GhostOverlay(props: GhostOverlayProps) {
  const { markers, selectedId, onSelect } = props;
  const [hovered, setHovered] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());

  // A new selection (a click here, or "Show on page" in the Ledger) shows its label again.
  useEffect(() => {
    if (selectedId !== null) setDismissed((previous) => without(previous, selectedId));
  }, [selectedId]);

  const shown = [hovered, selectedId].filter(
    (id): id is string => id !== null && !dismissed.has(id),
  );
  const anyShown = shown.length > 0;
  const shownKey = shown.join('\n');

  useEffect(() => {
    if (!anyShown) return;
    const ids = shownKey.split('\n');
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setDismissed((previous) => new Set([...previous, ...ids]));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [anyShown, shownKey]);

  return (
    <div className="ghost-overlay" aria-hidden="true">
      {markers.map((marker, index) => {
        const id = marker.ghostId;
        const isSelected = id === selectedId;
        return (
          <GhostMarker
            key={`${String(index)}:${id}`}
            marker={marker}
            stageWidth={props.stageWidth}
            selected={isSelected}
            labelShown={(id === hovered || isSelected) && !dismissed.has(id)}
            onSelect={() => {
              setDismissed((previous) => without(previous, id));
              onSelect(id);
            }}
            onPointerEnter={() => {
              setHovered(id);
              setDismissed((previous) => without(previous, id));
            }}
            onPointerLeave={() => {
              setHovered((current) => (current === id ? null : current));
            }}
          />
        );
      })}
    </div>
  );
}
