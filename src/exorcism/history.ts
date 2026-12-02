import { HISTORY_MAX } from '../core/constants';

/**
 * The sources of one Exorcism session as whole strings (R5.4, R5.7, R5.8). `entries[0]` is the
 * original and is never dropped; `index` points at the current source. Pure: every function
 * returns a new History.
 */
export interface History {
  entries: readonly string[];
  index: number;
}

export function createHistory(original: string): History {
  return { entries: [original], index: 0 };
}

export function current(h: History): string {
  return h.entries[h.index] ?? h.entries[0] ?? '';
}

/**
 * Adds a new current source. The redo branch (entries after `index`) is dropped; when the
 * history would exceed HISTORY_MAX, the oldest entry after the original goes. A source equal
 * to the current one adds nothing.
 */
export function push(h: History, html: string): History {
  if (html === current(h)) return h;
  const kept = [...h.entries.slice(0, h.index + 1), html];
  const entries = kept.length > HISTORY_MAX ? [kept[0] ?? html, ...kept.slice(2)] : kept;
  return { entries, index: entries.length - 1 };
}

export function undo(h: History): History {
  return { entries: h.entries, index: Math.max(0, h.index - 1) };
}

export function redo(h: History): History {
  return { entries: h.entries, index: Math.min(h.entries.length - 1, h.index + 1) };
}

/** Back to the original, like undoing everything: the entries stay, so Redo steps forward. */
export function reset(h: History): History {
  return { entries: h.entries, index: 0 };
}

export function canUndo(h: History): boolean {
  return h.index > 0;
}

export function canRedo(h: History): boolean {
  return h.index < h.entries.length - 1;
}

/** True once the history is full, so older changes are being dropped (R5.8). */
export function isFull(h: History): boolean {
  return h.entries.length >= HISTORY_MAX;
}
