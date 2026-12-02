import { z } from 'zod';

export const BASELINE_SCHEMA_VERSION = 1;

export interface Baseline {
  schemaVersion: typeof BASELINE_SCHEMA_VERSION;
  axeVersion: string;
  targets: Record<string, string[]>;
}

/** A baseline problem. The CLI prints the message and exits with code 2 (R3.4, R3.6). */
export class BaselineError extends Error {
  override readonly name = 'BaselineError';
}

const BaselineSchema = z.strictObject({
  schemaVersion: z.literal(BASELINE_SCHEMA_VERSION),
  axeVersion: z.string().min(1),
  targets: z.record(z.string(), z.array(z.string())),
});

/** Code-unit order, the same on every machine (R4.4). */
export function compareText(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

/** Sorted and unique. */
function normalizeIds(ids: readonly string[]): string[] {
  return [...new Set(ids)].sort(compareText);
}

/** A target table with sorted keys and normalized ids. `fromEntries` defines own properties, so a key such as `__proto__` stays data. */
function normalizeTargets(
  targets: Readonly<Record<string, readonly string[]>>,
): Record<string, string[]> {
  return Object.fromEntries(
    Object.keys(targets)
      .sort(compareText)
      .map((name) => [name, normalizeIds(targets[name] ?? [])]),
  );
}

/** The ids recorded for a target, or `undefined` when the baseline has no entry for it. */
export function baselineEntry(baseline: Baseline | null, name: string): string[] | undefined {
  if (baseline === null || !Object.hasOwn(baseline.targets, name)) return undefined;
  return baseline.targets[name];
}

function hasProtoTarget(data: unknown): boolean {
  if (typeof data !== 'object' || data === null || !('targets' in data)) return false;
  const { targets } = data;
  return typeof targets === 'object' && targets !== null && Object.hasOwn(targets, '__proto__');
}

/** Reads a baseline file's text (R3.1, R3.4). Throws `BaselineError` and nothing else. */
export function parseBaseline(text: string): Baseline {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new BaselineError(`The baseline is not valid JSON: ${reason}`);
  }
  if (hasProtoTarget(data)) {
    // zod's record type drops this key without a word. Refuse it, so nothing vanishes silently.
    throw new BaselineError('The baseline has a target named "__proto__", which is not allowed.');
  }
  const parsed = BaselineSchema.safeParse(data);
  if (!parsed.success) {
    const problem = parsed.error.issues[0];
    const where =
      problem === undefined || problem.path.length === 0
        ? ''
        : ` at ${problem.path.map(String).join('.')}`;
    throw new BaselineError(
      `The baseline does not match schema version ${String(BASELINE_SCHEMA_VERSION)}${where}: ${problem?.message ?? 'invalid'}`,
    );
  }
  return {
    schemaVersion: BASELINE_SCHEMA_VERSION,
    axeVersion: parsed.data.axeVersion,
    targets: normalizeTargets(parsed.data.targets),
  };
}

/** Stable text: fixed top-level order, sorted target names and ids, two spaces, trailing newline (R3.1). */
export function serializeBaseline(b: Baseline): string {
  const stable: Baseline = {
    schemaVersion: BASELINE_SCHEMA_VERSION,
    axeVersion: b.axeVersion,
    targets: normalizeTargets(b.targets),
  };
  return `${JSON.stringify(stable, null, 2)}\n`;
}

export interface BaselineComparison {
  /** In the current audit, not in the baseline. */
  newIds: string[];
  /** In the current audit and in the baseline. */
  knownIds: string[];
  /** In the baseline, not in the current audit. */
  fixedIds: string[];
}

/**
 * New, known and fixed ids (R3.2). New and known partition the current ids. Without an entry
 * (`undefined`) every current id is new. Each list is sorted and unique.
 */
export function compareToBaseline(
  currentIds: readonly string[],
  baselineIds: readonly string[] | undefined,
): BaselineComparison {
  const current = new Set(currentIds);
  const recorded = new Set(baselineIds ?? []);
  return {
    newIds: normalizeIds([...current].filter((id) => !recorded.has(id))),
    knownIds: normalizeIds([...current].filter((id) => recorded.has(id))),
    fixedIds: normalizeIds([...recorded].filter((id) => !current.has(id))),
  };
}

/**
 * The baseline to write (R3.3). A target already in `old` keeps only the ids that are still
 * present, unless `allowGrowth`, which takes the current ids. A target not in `old` is added with
 * all its current ids. Targets in `old` but not in `current` stay as they are, so a run over
 * some files never erases the others.
 */
export function ratchet(
  old: Baseline | null,
  current: Readonly<Record<string, readonly string[]>>,
  axeVersion: string,
  allowGrowth: boolean,
): Baseline {
  const targets: Record<string, readonly string[]> = Object.fromEntries(
    Object.entries(old?.targets ?? {}),
  );
  for (const name of Object.keys(current)) {
    const now = current[name] ?? [];
    const before = baselineEntry(old, name);
    const kept =
      before === undefined || allowGrowth ? now : before.filter((id) => now.includes(id));
    Object.defineProperty(targets, name, {
      value: kept,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return { schemaVersion: BASELINE_SCHEMA_VERSION, axeVersion, targets: normalizeTargets(targets) };
}

/** R3.6: ids can change between axe-core versions, so a mismatch stops the run instead of guessing. */
export function checkAxeVersion(baseline: Baseline, installed: string): void {
  if (baseline.axeVersion !== installed) {
    throw new BaselineError(
      `Baseline was recorded with axe-core ${baseline.axeVersion}; re-record it with --write-baseline --allow-growth`,
    );
  }
}
