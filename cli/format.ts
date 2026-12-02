import { DISCLAIMER, IMPACTS } from '../src/core/constants';
import { levelSentence } from '../src/core/level';
import { mdCell } from '../src/core/report';
import type { SanitizeReport } from '../src/core/sanitize';
import type { Impact, Report, ReportGhost } from '../src/core/types';
import { noticeLines } from '../src/ui/state/noticeText';
import { compareText } from './baseline';
import type { GateResult, TargetGate, TargetResult } from './gate';

export const JSON_SCHEMA_VERSION = 1;
/** Longest text in one Markdown table cell (design.md). */
export const CELL_MAX = 200;
const ELLIPSIS = '\u2026';
// C0 and C1 controls (the escape character among them) and the Unicode line separators.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;
const SPECIES_WIDTH = 12; // "Doppelganger", the longest species name
const IMPACT_WIDTH = 'moderate'.length;

/** Results sorted by target name in code-unit order, so the input order never shows (R4.4). */
function sorted(results: readonly TargetResult[]): TargetResult[] {
  return [...results].sort((a, b) => compareText(a.name, b.name));
}

function gateFor(gate: GateResult, name: string): TargetGate | undefined {
  return gate.targets.find((t) => t.name === name);
}

/** The ghosts of `report` that the gate lists as new, in the Report's own order. */
function newGhosts(report: Report, target: TargetGate | undefined): ReportGhost[] {
  const ids = new Set(target?.newIds ?? report.ghosts.map((g) => g.id));
  return report.ghosts.filter((g) => ids.has(g.id));
}

function impactCounts(report: Report): string {
  return IMPACTS.map((i: Impact) => `${i} ${String(report.counts.byImpact[i])}`).join(', ');
}

function elementOf(ghost: ReportGhost): string {
  return ghost.target.join(' >> ');
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/**
 * Text from the page or from a file name, made safe for a terminal: control characters, the
 * escape character above all, are shown as `\u001b` instead of being sent to the terminal.
 */
export function plainText(text: string): string {
  return text.replace(CONTROL, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function pad(text: string, width: number): string {
  return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

function verdictLine(target: TargetGate | undefined): string[] {
  if (target === undefined || target.passed) return ['  Verdict: PASS'];
  return ['  Verdict: FAIL', ...target.reasons.map((reason) => `    - ${plainText(reason)}`)];
}

/** R4.1: per target the name, level and label, impact counts, the verdict and the new ghosts. */
export function formatText(gate: GateResult, results: readonly TargetResult[]): string {
  const lines: string[] = [];
  for (const { name, report } of sorted(results)) {
    const target = gateFor(gate, name);
    lines.push(plainText(name));
    lines.push(`  ${levelSentence(report.level)}`);
    lines.push(`  ${impactCounts(report)}`);
    if (target !== undefined && (target.knownIds.length > 0 || target.fixedIds.length > 0)) {
      lines.push(
        `  Baseline: ${String(target.newIds.length)} new, ${String(target.knownIds.length)} known, ${String(target.fixedIds.length)} fixed`,
      );
    }
    lines.push(...verdictLine(target));
    const ghosts = newGhosts(report, target);
    if (ghosts.length > 0) {
      lines.push('  New ghosts:');
      for (const g of ghosts) {
        lines.push(
          `    ${pad(g.impact, IMPACT_WIDTH)}  ${pad(g.species, SPECIES_WIDTH)}  ${plainText(g.ruleId)}  ${plainText(elementOf(g))}`,
        );
      }
    }
    lines.push('');
  }
  const failed = gate.targets.filter((t) => !t.passed).length;
  lines.push(
    gate.passed
      ? `Gate: PASS (${String(gate.targets.length)} ${gate.targets.length === 1 ? 'target' : 'targets'})`
      : `Gate: FAIL (${String(failed)} of ${String(gate.targets.length)} ${gate.targets.length === 1 ? 'target' : 'targets'} failed)`,
  );
  return `${lines.join('\n')}\n`;
}

// ---------------------------------------------------------------------------
// JSON
// ---------------------------------------------------------------------------

/** R4.2: `{ schemaVersion: 1, results: [Report, ...], gate }`, two-space indent, trailing newline. */
export function formatJson(gate: GateResult, results: readonly TargetResult[]): string {
  const body = {
    schemaVersion: JSON_SCHEMA_VERSION,
    results: sorted(results).map((r) => r.report),
    gate,
  };
  return `${JSON.stringify(body, null, 2)}\n`;
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

/**
 * Text from the page made safe for one table cell (R4.3): cut to `CELL_MAX` characters, then
 * escaped by the same `mdCell` the app's report uses (line breaks, `&`, `<`, `>`, `\`, backtick,
 * `*`, `_`, brackets, pipe and `~`). Cutting comes first so an escape is never split.
 */
export function escapeCell(text: string): string {
  const characters = Array.from(text);
  const cut =
    characters.length > CELL_MAX
      ? `${characters.slice(0, CELL_MAX - 1).join('')}${ELLIPSIS}`
      : text;
  return mdCell(cut);
}

function row(cells: readonly string[]): string {
  return `| ${cells.map(escapeCell).join(' | ')} |`;
}

function table(header: readonly string[], rows: ReadonlyArray<readonly string[]>): string[] {
  return [row(header), `|${header.map(() => ' --- |').join('')}`, ...rows.map(row)];
}

const verdictWord = (target: TargetGate | undefined): string =>
  target === undefined || target.passed ? 'Pass' : 'Fail';

/** R4.3: a summary table, then one section per target with its new ghosts in a table. */
export function formatMarkdown(gate: GateResult, results: readonly TargetResult[]): string {
  const ordered = sorted(results);
  const lines: string[] = [
    `# A11y Ghost Hunt: gate ${gate.passed ? 'passed' : 'failed'}`,
    '',
    ...table(
      ['Target', 'Level', 'Label', 'Critical', 'Serious', 'Moderate', 'Minor', 'Verdict'],
      ordered.map(({ name, report }) => [
        name,
        String(report.level),
        report.label,
        ...IMPACTS.map((i) => String(report.counts.byImpact[i])),
        verdictWord(gateFor(gate, name)),
      ]),
    ),
  ];
  for (const { name, report } of ordered) {
    const target = gateFor(gate, name);
    const ghosts = newGhosts(report, target);
    lines.push('', `## ${escapeCell(name)}`, '', escapeCell(levelSentence(report.level)), '');
    if (target !== undefined && !target.passed) {
      lines.push(...target.reasons.map((reason) => `- ${escapeCell(reason)}`), '');
    }
    if (ghosts.length === 0) {
      lines.push('No new ghosts.');
    } else {
      lines.push(
        ...table(
          ['Impact', 'Species', 'Rule', 'Element', 'HTML', 'Problem'],
          ghosts.map((g) => [g.impact, g.species, g.ruleId, elementOf(g), g.html, g.help]),
        ),
      );
    }
  }
  lines.push('', `> ${escapeCell(DISCLAIMER)}`);
  return `${lines.join('\n')}\n`;
}

// ---------------------------------------------------------------------------
// Notes about what the Sanitizer removed (R1.6)
// ---------------------------------------------------------------------------

/**
 * What the Sanitizer did to this file, in the app's own words, so nobody reads the result of a
 * file that had its scripts stripped as the result of the original. `null` when it did nothing.
 */
export function formatRemovalNote(name: string, report: SanitizeReport): string | null {
  const touched = Object.values(report.removed).some((n) => n > 0) || report.externalResources > 0;
  if (!touched) return null;
  return `${plainText(name)}: ${noticeLines(report).join(' ')}`;
}
