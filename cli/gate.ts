import { IMPACTS } from '../src/core/constants';
import type { Impact, LevelLabel, Report } from '../src/core/types';
import type { FailOn } from './args';
import { type Baseline, baselineEntry, compareText, compareToBaseline } from './baseline';

export interface TargetResult {
  name: string;
  report: Report;
}

export interface TargetGate {
  name: string;
  level: number;
  label: LevelLabel;
  newIds: string[];
  knownIds: string[];
  fixedIds: string[];
  /** Plain sentences, empty when the target passed. */
  reasons: string[];
  passed: boolean;
}

export interface GateResult {
  passed: boolean;
  targets: TargetGate[];
}

export interface GateOptions {
  failOn: FailOn;
  maxLevel: number | null;
  exact: boolean;
}

export const EXIT_PASS = 0;
export const EXIT_GATE_FAILED = 1;
export const EXIT_ERROR = 2;

function plural(n: number, one: string, many: string): string {
  return `${String(n)} ${n === 1 ? one : many}`;
}

/** True when `impact` is at or above `threshold` (critical is the highest rank). */
function atOrAbove(impact: Impact, threshold: Impact): boolean {
  return IMPACTS.indexOf(impact) <= IMPACTS.indexOf(threshold);
}

function evaluateTarget(
  { name, report }: TargetResult,
  baseline: Baseline | null,
  opts: GateOptions,
): TargetGate {
  const entry = baselineEntry(baseline, name);
  const { newIds, knownIds, fixedIds } = compareToBaseline(
    report.ghosts.map((g) => g.id),
    entry,
  );
  const reasons: string[] = [];

  // R2.1 and R2.2: only ghosts the baseline does not list count against `--fail-on`.
  if (opts.failOn !== 'none') {
    const threshold = opts.failOn;
    const isNew = new Set(newIds);
    const blocking = report.ghosts.filter((g) => isNew.has(g.id) && atOrAbove(g.impact, threshold));
    // Ids are unique per ghost in a real report; count ids so a repeated id is not counted twice.
    const count = new Set(blocking.map((g) => g.id)).size;
    if (count > 0) {
      const which = entry === undefined ? '' : 'new ';
      reasons.push(`${plural(count, `${which}ghost`, `${which}ghosts`)} at ${threshold} or above`);
    }
  }

  // R2.3: the level counts every ghost, known or not.
  if (opts.maxLevel !== null && report.level > opts.maxLevel) {
    reasons.push(
      `Haunting level ${String(report.level)} is above the limit of ${String(opts.maxLevel)}`,
    );
  }

  // R2.4: the demos must stay exactly as recorded.
  if (opts.exact) {
    if (newIds.length > 0) {
      reasons.push(
        `${plural(newIds.length, 'ghost is', 'ghosts are')} not in the baseline (exact mode)`,
      );
    }
    if (fixedIds.length > 0) {
      reasons.push(
        `${plural(fixedIds.length, 'baseline ghost is', 'baseline ghosts are')} no longer found (exact mode)`,
      );
    }
  }

  return {
    name,
    level: report.level,
    label: report.label,
    newIds,
    knownIds,
    fixedIds,
    reasons,
    passed: reasons.length === 0,
  };
}

/**
 * The gate decision (spec 05, R2). Pure: no clock, no environment, no file access. The overall
 * gate passes if and only if every target passes. Targets come out sorted by name.
 */
export function evaluateGate(
  results: readonly TargetResult[],
  baseline: Baseline | null,
  opts: GateOptions,
): GateResult {
  const targets = results
    .map((result) => evaluateTarget(result, baseline, opts))
    .sort((a, b) => compareText(a.name, b.name));
  return { passed: targets.every((t) => t.passed), targets };
}

/** 0 when the gate passed, 1 when it failed, 2 for any error (R1.4). */
export function exitCode(
  outcome: { gate: GateResult } | { error: unknown },
): typeof EXIT_PASS | typeof EXIT_GATE_FAILED | typeof EXIT_ERROR {
  if ('error' in outcome) return EXIT_ERROR;
  return outcome.gate.passed ? EXIT_PASS : EXIT_GATE_FAILED;
}
