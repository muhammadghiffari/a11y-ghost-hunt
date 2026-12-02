import { Redo2, RotateCcw, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { HISTORY_MAX } from '../../core/constants';
import { ICON_PROPS } from '../iconProps';

export interface HistoryControlsProps {
  canUndo: boolean;
  canRedo: boolean;
  /** The history is full, so the oldest change after the original is dropped (R5.8). */
  full: boolean;
  busy: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
}

/**
 * Undo last, Redo and Reset to original (R5.4, R5.7). A control with nothing to do, or any
 * control while an audit runs, is aria-disabled: it keeps focus and does nothing.
 */
export function HistoryControls(props: HistoryControlsProps) {
  const button = (label: string, icon: ReactNode, enabled: boolean, run: () => void) => {
    const off = !enabled || props.busy;
    return (
      <button
        type="button"
        className="button"
        aria-disabled={off ? true : undefined}
        onClick={() => {
          if (!off) run();
        }}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  };
  const hasHistory = props.canUndo || props.canRedo;
  return (
    <div className="history">
      <div className="button-row" role="group" aria-label="History">
        {button('Undo last', <Undo2 {...ICON_PROPS} />, props.canUndo, props.onUndo)}
        {button('Redo', <Redo2 {...ICON_PROPS} />, props.canRedo, props.onRedo)}
        {button('Reset to original', <RotateCcw {...ICON_PROPS} />, props.canUndo, props.onReset)}
      </div>
      {props.full && (
        <p className="caption">Only the last {HISTORY_MAX - 1} changes can be undone.</p>
      )}
      {!hasHistory && <p className="caption">Nothing to undo yet.</p>}
    </div>
  );
}
