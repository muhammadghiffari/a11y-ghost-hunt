import { useCallback, useMemo, useState } from 'react';
import { buildAuditDocument } from '../../core/srcdoc';
import type { Ghost } from '../../core/types';
import { applyPlan, previewItem } from '../../exorcism/apply';
import {
  canRedo,
  canUndo,
  createHistory,
  current,
  isFull,
  push,
  redo,
  reset,
  undo,
  type History,
} from '../../exorcism/history';
import { planExorcism } from '../../exorcism/plan';
import type { ApplyResult, Change, PlanItem, UserInput, UserInputs } from '../../exorcism/types';
import { validateInput } from '../../exorcism/validate';
import {
  appliedText,
  nothingToChangeText,
  summarize,
  type ExorcismSummary,
  type HistoryMove,
} from './exorcismText';
import type { AuditStatus } from './useAudit';

/** What the Exorcism needs from the audit of the current source. */
export interface ExorcismAuditView {
  /** The ghosts of the finished audit of the current source; null while auditing or failed. */
  ghosts: readonly Ghost[] | null;
  status: AuditStatus;
  runId: number;
  width: number;
  /** Audits a new source (a fix, an undo); the hook calls it whenever the source changes. */
  run: (source: string) => void;
}

/** The state before a move, kept until the re-audit after it answers (R5.2). */
interface Snapshot {
  move: HistoryMove;
  ghosts: readonly Ghost[] | null;
  runId: number;
  width: number;
  /** Ghost ids whose recipe made a change in this move. */
  applied: string[];
}

export interface LastExorcism {
  changes: Change[];
  skipped: ApplyResult['skipped'];
  /** The ghosts the changes were made for, so the Change list can name them. */
  ghosts: readonly Ghost[];
}

export interface UseExorcism {
  /** False until a page has been haunted (there is no source to fix). */
  active: boolean;
  original: string;
  source: string;
  /** The plan of the current source, or null while it is being audited (R1.5). */
  plan: PlanItem[] | null;
  ghosts: readonly Ghost[] | null;
  /** True while an audit runs: every apply and history control is off then (R5.6). */
  busy: boolean;
  inputs: UserInputs;
  canUndo: boolean;
  canRedo: boolean;
  /** The history holds HISTORY_MAX sources, so older changes are being dropped (R5.8). */
  full: boolean;
  /** Ids of plan items "Exorcise all ready fixes" would apply: auto, and assisted with valid input. */
  readyIds: ReadonlySet<string>;
  /** The Changes each auto item's "Exorcise" would make, by ghost id (R7.5). */
  autoPreviews: ReadonlyMap<string, Change[]>;
  summary: ExorcismSummary | null;
  /** A message for the live region when there is no summary (for example "Nothing to change"). */
  notice: string | null;
  /** Shown (not announced) between an Exorcism and its re-audit. */
  pending: string | null;
  last: LastExorcism | null;
  start: (original: string) => void;
  stop: () => void;
  setInput: (ghostId: string, input: UserInput | null) => void;
  /** Applies these plan items; returns false when nothing was applied. */
  apply: (ghostIds: readonly string[]) => boolean;
  applyAllAuto: () => boolean;
  applyAllReady: () => boolean;
  undoLast: () => void;
  redoNext: () => void;
  resetToOriginal: () => void;
  /** The Changes applying this item would make now (R7.5); nothing is stored. */
  preview: (item: PlanItem, input?: UserInput | null) => Change[];
}

function isReady(item: PlanItem, inputs: UserInputs): boolean {
  if (item.mode === 'auto') return true;
  if (item.mode !== 'assisted' || item.input === undefined) return false;
  const input = Object.hasOwn(inputs, item.ghostId) ? inputs[item.ghostId] : undefined;
  return input !== undefined && validateInput(item.input, input).ok;
}

/**
 * Exorcism state (spec 03 task 8.1): the history of sources, the user's inputs, the moves
 * waiting for their re-audit, and the plan of the current source. Every change of the source
 * goes through `audit.run`, in the same event as the history update, so the plan is never
 * computed from ghosts of another source.
 */
export function useExorcism(audit: ExorcismAuditView): UseExorcism {
  const [history, setHistory] = useState<History | null>(null);
  const [inputs, setInputs] = useState<UserInputs>({});
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [last, setLast] = useState<LastExorcism | null>(null);
  const { ghosts, status, runId, width, run } = audit;

  const source = history === null ? '' : current(history);
  const ready = history !== null && status === 'done' && ghosts !== null;
  const busy = status === 'auditing';

  const plan = useMemo(
    () =>
      ready && ghosts !== null
        ? planExorcism(ghosts, buildAuditDocument(source, new DOMParser()))
        : null,
    [ready, ghosts, source],
  );

  // Auto items need no input, so their previews depend only on the source and the plan.
  const autoPreviews = useMemo(() => {
    const previews = new Map<string, Change[]>();
    if (plan === null || ghosts === null) return previews;
    const parser = new DOMParser();
    for (const item of plan) {
      if (item.mode === 'auto') {
        previews.set(item.ghostId, previewItem(source, item, {}, ghosts, parser));
      }
    }
    return previews;
  }, [plan, ghosts, source]);

  const readyIds = useMemo(
    () => new Set((plan ?? []).filter((item) => isReady(item, inputs)).map((i) => i.ghostId)),
    [plan, inputs],
  );

  // The summary belongs to the first finished audit after the move, at the same width.
  const answered =
    snapshot !== null && status === 'done' && runId > snapshot.runId && width === snapshot.width;
  const summary = useMemo(
    () =>
      answered && snapshot !== null && ghosts !== null
        ? summarize(snapshot.move, snapshot.ghosts, ghosts, snapshot.applied)
        : null,
    [answered, snapshot, ghosts],
  );
  const pending =
    snapshot !== null && snapshot.move === 'apply' && busy && last !== null
      ? appliedText(last.changes.length, last.skipped.length)
      : null;

  const start = useCallback((original: string): void => {
    setHistory(createHistory(original));
    setInputs({});
    setSnapshot(null);
    setNotice(null);
    setLast(null);
  }, []);

  const stop = useCallback((): void => {
    setHistory(null);
    setInputs({});
    setSnapshot(null);
    setNotice(null);
    setLast(null);
  }, []);

  const setInput = useCallback((ghostId: string, input: UserInput | null): void => {
    setInputs((previous) => {
      const next = { ...previous };
      if (input === null) delete next[ghostId];
      else next[ghostId] = input;
      return next;
    });
  }, []);

  const apply = useCallback(
    (ghostIds: readonly string[]): boolean => {
      if (history === null || plan === null || ghosts === null || busy) return false;
      const wanted = new Set(ghostIds);
      const items = plan.filter((item) => wanted.has(item.ghostId) && item.mode !== 'manual');
      if (items.length === 0) return false;
      const result = applyPlan(source, items, inputs, ghosts, new DOMParser());
      if (result.changes.length === 0) {
        setNotice(nothingToChangeText(result.skipped));
        return false;
      }
      setHistory(push(history, result.html));
      setSnapshot({
        move: 'apply',
        ghosts,
        runId,
        width,
        applied: [...new Set(result.changes.map((c) => c.ghostId))],
      });
      setLast({ changes: result.changes, skipped: result.skipped, ghosts });
      setNotice(null);
      run(result.html);
      return true;
    },
    [history, plan, ghosts, busy, source, inputs, runId, width, run],
  );

  const applyAllAuto = useCallback(
    (): boolean =>
      apply((plan ?? []).filter((item) => item.mode === 'auto').map((item) => item.ghostId)),
    [apply, plan],
  );
  const applyAllReady = useCallback((): boolean => apply([...readyIds]), [apply, readyIds]);

  const move = useCallback(
    (kind: Exclude<HistoryMove, 'apply'>): void => {
      if (history === null || busy) return;
      const next =
        kind === 'undo' ? undo(history) : kind === 'redo' ? redo(history) : reset(history);
      if (next.index === history.index) return;
      setHistory(next);
      setSnapshot({ move: kind, ghosts, runId, width, applied: [] });
      setLast(null);
      setNotice(null);
      run(current(next));
    },
    [history, busy, ghosts, runId, width, run],
  );

  const preview = useCallback(
    (item: PlanItem, input?: UserInput | null): Change[] => {
      if (history === null || ghosts === null) return [];
      const withInput: UserInputs =
        input === undefined
          ? inputs
          : input === null
            ? Object.fromEntries(Object.entries(inputs).filter(([id]) => id !== item.ghostId))
            : { ...inputs, [item.ghostId]: input };
      return previewItem(source, item, withInput, ghosts, new DOMParser());
    },
    [history, ghosts, inputs, source],
  );

  return {
    active: history !== null,
    original: history?.entries[0] ?? '',
    source,
    plan,
    ghosts,
    busy,
    inputs,
    canUndo: history !== null && canUndo(history),
    canRedo: history !== null && canRedo(history),
    full: history !== null && isFull(history),
    readyIds,
    autoPreviews,
    summary,
    notice,
    pending,
    last,
    start,
    stop,
    setInput,
    apply,
    applyAllAuto,
    applyAllReady,
    undoLast: () => {
      move('undo');
    },
    redoNext: () => {
      move('redo');
    },
    resetToOriginal: () => {
      move('reset');
    },
    preview,
  };
}
