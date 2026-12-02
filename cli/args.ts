import { parseArgs } from 'node:util';
import { DEFAULT_WIDTH, IMPACTS, WIDTHS } from '../src/core/constants';
import type { Impact } from '../src/core/types';

export const FAIL_ON_VALUES = [...IMPACTS, 'none'] as const;
export const FORMATS = ['text', 'json', 'md'] as const;
export const DEFAULT_FAIL_ON: Impact = 'serious';
export const COMMAND = 'audit';
export const MAX_LEVEL_LIMIT = 100;

export type FailOn = Impact | 'none';
export type Format = (typeof FORMATS)[number];
export type Width = (typeof WIDTHS)[number];

export interface CliOptions {
  targets: string[];
  failOn: FailOn;
  maxLevel: number | null;
  baseline: string | null;
  writeBaseline: string | null;
  allowGrowth: boolean;
  exact: boolean;
  format: Format;
  out: string | null;
  width: Width;
}

/** A wrong command line. The CLI prints the message and exits with code 2 (R1.4). */
export class UsageError extends Error {
  override readonly name = 'UsageError';
}

export const HELP_TEXT = `Usage: ghost-hunt audit <target...> [options]

Audit local .html or .htm files and fail the build when new accessibility problems appear.
A target is a path or a glob (quote globs so your shell does not expand them).

Options:
  --fail-on <minor|moderate|serious|critical|none>
                         fail on a new ghost at this impact or worse (default: serious)
  --max-level <0-100>    fail when a page's Haunting Level is above this value
  --baseline <file>      ghosts listed in the file are known and do not fail the gate
  --write-baseline <file>
                         record mode: write the baseline and exit 0 without checking the gate;
                         known ghosts that were fixed are removed, new ghosts are not added
  --allow-growth         with --write-baseline: also add the new ghosts
  --exact                with --baseline: fail on any new ghost and on any fixed one
  --format <text|json|md>
                         report format on stdout (default: text)
  --out <file>           also write the report to this file
  --width <375|768|1280> page width in CSS px (default: ${String(DEFAULT_WIDTH)})
  --help                 show this help

Exit codes: 0 the gate passed, 1 the gate failed, 2 usage or runtime error.
`;

const OPTIONS = {
  'fail-on': { type: 'string' },
  'max-level': { type: 'string' },
  baseline: { type: 'string' },
  'write-baseline': { type: 'string' },
  'allow-growth': { type: 'boolean' },
  exact: { type: 'boolean' },
  format: { type: 'string' },
  out: { type: 'string' },
  width: { type: 'string' },
  help: { type: 'boolean' },
} as const;

const INTEGER = /^\d+$/;

function oneOf<T extends string>(flag: string, value: string, allowed: readonly T[]): T {
  const found = allowed.find((a) => a === value);
  if (found === undefined) {
    throw new UsageError(`${flag} must be one of ${allowed.join(', ')}, got "${value}".`);
  }
  return found;
}

function parseMaxLevel(value: string): number {
  const n = Number(value);
  if (!INTEGER.test(value) || !Number.isSafeInteger(n) || n > MAX_LEVEL_LIMIT) {
    throw new UsageError(
      `--max-level must be a whole number from 0 to ${String(MAX_LEVEL_LIMIT)}, got "${value}".`,
    );
  }
  return n;
}

function parseWidth(value: string): Width {
  const n = Number(value);
  const found = WIDTHS.find((w) => w === n);
  if (!INTEGER.test(value) || found === undefined) {
    throw new UsageError(`--width must be one of ${WIDTHS.join(', ')}, got "${value}".`);
  }
  return found;
}

function nonEmpty(flag: string, value: string | undefined): string | null {
  if (value === undefined) return null;
  if (value === '') throw new UsageError(`${flag} needs a file name.`);
  return value;
}

function readArgv(argv: readonly string[]) {
  try {
    return parseArgs({ args: [...argv], options: OPTIONS, strict: true, allowPositionals: true });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}

/**
 * Reads the command line without the node and script entries (R1.2). Strict `util.parseArgs`
 * plus the cross-option checks of design.md. Throws `UsageError` and nothing else.
 */
export function parseCliArgs(argv: readonly string[]): CliOptions | { help: true } {
  const { values, positionals } = readArgv(argv);
  if (values.help === true) return { help: true };

  const [command, ...targets] = positionals;
  if (command === undefined) {
    throw new UsageError(`Missing command. Try: ghost-hunt ${COMMAND} <target...>`);
  }
  if (command !== COMMAND) {
    throw new UsageError(`Unknown command "${command}". The only command is "${COMMAND}".`);
  }
  if (targets.length === 0) {
    throw new UsageError('No target given. Pass at least one .html file or glob.');
  }
  if (targets.some((t) => t === '')) throw new UsageError('A target cannot be empty.');

  const baseline = nonEmpty('--baseline', values.baseline);
  const writeBaseline = nonEmpty('--write-baseline', values['write-baseline']);
  const allowGrowth = values['allow-growth'] === true;
  const exact = values.exact === true;
  if (allowGrowth && writeBaseline === null) {
    throw new UsageError('--allow-growth only works together with --write-baseline.');
  }
  if (exact && baseline === null) {
    throw new UsageError('--exact needs --baseline, there is nothing to compare with.');
  }

  return {
    targets,
    failOn:
      values['fail-on'] === undefined
        ? DEFAULT_FAIL_ON
        : oneOf('--fail-on', values['fail-on'], FAIL_ON_VALUES),
    maxLevel: values['max-level'] === undefined ? null : parseMaxLevel(values['max-level']),
    baseline,
    writeBaseline,
    allowGrowth,
    exact,
    format: values.format === undefined ? 'text' : oneOf('--format', values.format, FORMATS),
    out: nonEmpty('--out', values.out),
    width: values.width === undefined ? DEFAULT_WIDTH : parseWidth(values.width),
  };
}
