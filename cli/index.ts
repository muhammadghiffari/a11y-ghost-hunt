import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { type AuditedTarget, auditFiles, AuditFailure, expandTargets, readTarget } from './audit';
import { type CliOptions, HELP_TEXT, parseCliArgs } from './args';
import {
  type Baseline,
  BaselineError,
  baselineEntry,
  checkAxeVersion,
  compareToBaseline,
  parseBaseline,
  ratchet,
  serializeBaseline,
} from './baseline';
import { formatJson, formatMarkdown, formatRemovalNote, formatText } from './format';
import { evaluateGate, exitCode, type GateResult, type TargetResult } from './gate';
import { appendStepSummary } from './summary';

const PROGRAM = 'ghost-hunt';

const out = (text: string): void => {
  process.stdout.write(text);
};
const err = (text: string): void => {
  process.stderr.write(text);
};

/** Writes a file the user asked for (`--out`, `--write-baseline`), creating its folder. */
async function writeUserFile(path: string, text: string): Promise<void> {
  const full = resolve(process.cwd(), path);
  try {
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, text, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new AuditFailure(`Cannot write ${path}${code === undefined ? '' : ` (${code})`}.`);
  }
}

/**
 * The baseline to compare with, or to ratchet in record mode. `--baseline` names it. In record
 * mode without `--baseline`, an existing `--write-baseline` file counts as the old baseline, so a
 * second recording cannot grow it by accident. A missing file is fine in record mode (R3.5) and
 * an error otherwise; a file that exists but is not a baseline is always an error (R3.4).
 */
async function loadBaseline(options: CliOptions): Promise<Baseline | null> {
  const recording = options.writeBaseline !== null;
  const path = options.baseline ?? options.writeBaseline;
  if (path === null) return null;
  let text: string;
  try {
    text = await readFile(resolve(process.cwd(), path), 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' && recording) return null;
    throw new BaselineError(
      `Cannot read the baseline ${path}${code === undefined ? '' : ` (${code})`}.`,
    );
  }
  return parseBaseline(text);
}

function idsByTarget(audited: readonly AuditedTarget[]): Record<string, string[]> {
  return Object.fromEntries(audited.map((a) => [a.name, a.report.ghosts.map((g) => g.id)]));
}

/** Record mode (R3.3, R3.5): write the ratcheted baseline and do not evaluate the gate. */
async function record(
  options: CliOptions,
  writeTo: string,
  old: Baseline | null,
  audited: readonly AuditedTarget[],
  axeVersion: string,
): Promise<number> {
  const current = idsByTarget(audited);
  const next = ratchet(old, current, axeVersion, options.allowGrowth);
  await writeUserFile(writeTo, serializeBaseline(next));

  // For the message only: what the new file gained and lost compared with the old one.
  let added = 0;
  let removed = 0;
  for (const name of new Set([...Object.keys(old?.targets ?? {}), ...Object.keys(next.targets)])) {
    const change = compareToBaseline(next.targets[name] ?? [], baselineEntry(old, name));
    added += change.newIds.length;
    removed += change.fixedIds.length;
  }
  const recorded = Object.values(next.targets).reduce((sum, ids) => sum + ids.length, 0);
  const count = (n: number, word: string): string => `${String(n)} ${word}${n === 1 ? '' : 's'}`;
  out(
    `Baseline written to ${writeTo}: ${count(Object.keys(next.targets).length, 'target')}, ${count(recorded, 'ghost')} recorded (${String(removed)} fixed removed, ${String(added)} added).\n`,
  );
  return 0;
}

function render(options: CliOptions, gate: GateResult, results: readonly TargetResult[]): string {
  if (options.format === 'json') return formatJson(gate, results);
  if (options.format === 'md') return formatMarkdown(gate, results);
  return formatText(gate, results);
}

async function run(argv: readonly string[]): Promise<number> {
  const parsed = parseCliArgs(argv);
  if ('help' in parsed) {
    out(HELP_TEXT);
    return 0;
  }
  const options = parsed;
  const cwd = process.cwd();

  // Cheap checks first, so a typo costs no browser start.
  const baseline = await loadBaseline(options);
  const names = await expandTargets(options.targets, cwd);
  const files = [];
  for (const name of names) files.push(await readTarget(name, cwd));

  const controller = new AbortController();
  const onInterrupt = (): void => {
    controller.abort();
  };
  process.once('SIGINT', onInterrupt);
  process.once('SIGTERM', onInterrupt);
  let audited: AuditedTarget[];
  let failures: Array<{ name: string; message: string }>;
  try {
    ({ audited, failures } = await auditFiles(files, options.width, controller.signal));
  } finally {
    process.removeListener('SIGINT', onInterrupt);
    process.removeListener('SIGTERM', onInterrupt);
  }

  // R1.6: say what the Sanitizer removed, on stderr so stdout stays a clean report.
  for (const target of audited) {
    const note = formatRemovalNote(target.name, target.sanitize);
    if (note !== null) err(`${PROGRAM}: note: ${note}\n`);
  }

  const results: TargetResult[] = audited.map((a) => ({ name: a.name, report: a.report }));
  const axeVersion = audited[0]?.report.tool.axeVersion;

  if (failures.length > 0 || axeVersion === undefined) {
    // A partial result is not a pass: show what finished, say what did not, exit 2.
    if (options.writeBaseline === null && results.length > 0) {
      out(render(options, evaluateGate(results, baseline, options), results));
    }
    for (const failure of failures) err(`${PROGRAM}: ${failure.name}: ${failure.message}\n`);
    return 2;
  }

  // R3.6. A re-recording with --allow-growth replaces the old ids, so it may start from nothing.
  let old = baseline;
  if (old !== null && old.axeVersion !== axeVersion) {
    if (options.writeBaseline !== null && options.allowGrowth) old = null;
    else checkAxeVersion(old, axeVersion);
  }

  if (options.writeBaseline !== null) {
    return record(options, options.writeBaseline, old, audited, axeVersion);
  }

  const gate = evaluateGate(results, old, options);
  const report = render(options, gate, results);
  out(report);
  if (options.out !== null) await writeUserFile(options.out, report);
  await appendStepSummary(options.format === 'md' ? report : formatMarkdown(gate, results));
  return exitCode({ gate });
}

async function main(argv: readonly string[]): Promise<number> {
  try {
    return await run(argv);
  } catch (error) {
    if (process.env['GHOST_HUNT_DEBUG'] === '1' && error instanceof Error) {
      err(`${error.stack ?? error.message}\n`);
    } else {
      const message = error instanceof Error ? error.message : String(error);
      err(`${PROGRAM}: ${message.split('\n')[0] ?? message}\n`);
    }
    return exitCode({ error });
  }
}

process.exitCode = await main(process.argv.slice(2));
