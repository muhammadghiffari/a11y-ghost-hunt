import { z } from 'zod';
import {
  DISCLAIMER,
  IMPACTS,
  LEVEL_BANDS,
  REPORT_SCHEMA_VERSION,
  REPORT_TOOL_NAME,
  SNIPPET_MAX,
  SPECIES,
} from './constants';
import { compareGhosts, compareShadows } from './ghosts';
import { hauntingLevel, levelLabel, levelSentence } from './level';
import type {
  ContrastData,
  Ghost,
  Report,
  ReportCounts,
  ReportGhost,
  ReportShadow,
  Result,
  Shadow,
} from './types';

// ---------------------------------------------------------------------------
// Schema (R5.3). Strict objects: an unknown key means the text is not one of our reports.
// Key order in each object is the order serializeReport writes.
// ---------------------------------------------------------------------------

const count = z.number().int().nonnegative();
const criterion = z.string().regex(/^\d\.\d\.\d{1,2}$/);

/** One non-negative integer per key, in the order of `keys`. */
function countsFor<K extends string>(keys: readonly K[]) {
  return z.strictObject(
    Object.fromEntries(keys.map((key) => [key, count])) as Record<K, typeof count>,
  );
}

const ContrastSchema = z.strictObject({
  fgColor: z.string(),
  bgColor: z.string(),
  contrastRatio: z.number(),
  expectedContrastRatio: z.number(),
});

const ReportGhostSchema = z.strictObject({
  id: z.string(),
  ruleId: z.string(),
  impact: z.enum(IMPACTS),
  species: z.enum(SPECIES),
  wcag: z.array(criterion),
  target: z.array(z.string()),
  html: z.string().max(SNIPPET_MAX),
  help: z.string(),
  helpUrl: z.string(),
  summary: z.string(),
  contrast: ContrastSchema.exactOptional(),
});

const ReportShadowSchema = z.strictObject({
  id: z.string(),
  ruleId: z.string(),
  species: z.enum(SPECIES),
  wcag: z.array(criterion),
  target: z.array(z.string()),
  html: z.string().max(SNIPPET_MAX),
  help: z.string(),
  helpUrl: z.string(),
  message: z.string(),
});

export const ReportSchema: z.ZodType<Report> = z.strictObject({
  schemaVersion: z.literal(REPORT_SCHEMA_VERSION),
  tool: z.strictObject({ name: z.literal(REPORT_TOOL_NAME), axeVersion: z.string() }),
  target: z.strictObject({ name: z.string(), width: z.number().int().positive() }),
  level: z.number().int().min(0).max(100),
  label: z.enum(LEVEL_BANDS.map((band) => band.label)),
  counts: z.strictObject({
    total: count,
    byImpact: countsFor(IMPACTS),
    bySpecies: countsFor(SPECIES),
    shadows: count,
  }),
  ghosts: z.array(ReportGhostSchema),
  shadows: z.array(ReportShadowSchema),
  disclaimer: z.literal(DISCLAIMER),
});

// ---------------------------------------------------------------------------
// Canonical form: every object rebuilt in one fixed key order, every array copied.
// ---------------------------------------------------------------------------

/** JSON has no -0; writing it as 0 here keeps parse(serialize(r)) equal to r. */
function noNegativeZero(n: number): number {
  return n === 0 ? 0 : n;
}

function canonicalContrast(c: ContrastData): ContrastData {
  return {
    fgColor: c.fgColor,
    bgColor: c.bgColor,
    contrastRatio: noNegativeZero(c.contrastRatio),
    expectedContrastRatio: noNegativeZero(c.expectedContrastRatio),
  };
}

function canonicalGhost(g: ReportGhost): ReportGhost {
  const ghost: ReportGhost = {
    id: g.id,
    ruleId: g.ruleId,
    impact: g.impact,
    species: g.species,
    wcag: [...g.wcag],
    target: [...g.target],
    html: g.html,
    help: g.help,
    helpUrl: g.helpUrl,
    summary: g.summary,
  };
  if (g.contrast !== undefined) ghost.contrast = canonicalContrast(g.contrast);
  return ghost;
}

function canonicalShadow(s: ReportShadow): ReportShadow {
  return {
    id: s.id,
    ruleId: s.ruleId,
    species: s.species,
    wcag: [...s.wcag],
    target: [...s.target],
    html: s.html,
    help: s.help,
    helpUrl: s.helpUrl,
    message: s.message,
  };
}

function canonicalCounts(c: ReportCounts): ReportCounts {
  const byImpact = Object.fromEntries(IMPACTS.map((i) => [i, c.byImpact[i]]));
  const bySpecies = Object.fromEntries(SPECIES.map((s) => [s, c.bySpecies[s]]));
  return {
    total: c.total,
    byImpact: byImpact as ReportCounts['byImpact'],
    bySpecies: bySpecies as ReportCounts['bySpecies'],
    shadows: c.shadows,
  };
}

function canonicalReport(r: Report): Report {
  return {
    schemaVersion: r.schemaVersion,
    tool: { name: r.tool.name, axeVersion: r.tool.axeVersion },
    target: { name: r.target.name, width: r.target.width },
    level: r.level,
    label: r.label,
    counts: canonicalCounts(r.counts),
    ghosts: r.ghosts.map(canonicalGhost),
    shadows: r.shadows.map(canonicalShadow),
    disclaimer: r.disclaimer,
  };
}

// ---------------------------------------------------------------------------
// Build, serialize, parse
// ---------------------------------------------------------------------------

export interface ReportInput {
  name: string;
  width: number;
  axeVersion: string;
  ghosts: readonly Ghost[];
  shadows: readonly Shadow[];
}

/**
 * The Report of one audit (R5.1). Ghosts and Shadows lose their rect and are sorted, so the
 * same audit always gives the same Report. The level counts ghosts only, never Shadows.
 */
export function buildReport(i: ReportInput): Report {
  // canonicalReport copies the known fields only, which drops `rect`.
  const ghosts = [...i.ghosts].sort(compareGhosts);
  const shadows = [...i.shadows].sort(compareShadows);
  const level = hauntingLevel(ghosts);
  const byImpact = Object.fromEntries(
    IMPACTS.map((impact) => [impact, ghosts.filter((g) => g.impact === impact).length]),
  );
  const bySpecies = Object.fromEntries(
    SPECIES.map((species) => [species, ghosts.filter((g) => g.species === species).length]),
  );
  return canonicalReport({
    schemaVersion: REPORT_SCHEMA_VERSION,
    tool: { name: REPORT_TOOL_NAME, axeVersion: i.axeVersion },
    target: { name: i.name, width: i.width },
    level,
    label: levelLabel(level),
    counts: {
      total: ghosts.length,
      byImpact: byImpact as ReportCounts['byImpact'],
      bySpecies: bySpecies as ReportCounts['bySpecies'],
      shadows: shadows.length,
    },
    ghosts,
    shadows,
    disclaimer: DISCLAIMER,
  });
}

/** Fixed key order, two-space indent, trailing newline (R5.2, R7.1). */
export function serializeReport(r: Report): string {
  return `${JSON.stringify(canonicalReport(r), null, 2)}\n`;
}

/** Reads a Report back (R5.3). Never throws: bad JSON or a wrong shape is an error value. */
export function parseReport(s: string): Result<Report, string> {
  let data: unknown;
  try {
    data = JSON.parse(s);
  } catch (e) {
    return { ok: false, error: `Not valid JSON: ${e instanceof Error ? e.message : String(e)}` };
  }
  const parsed = ReportSchema.safeParse(data);
  if (!parsed.success) {
    return {
      ok: false,
      error: `Not an A11y Ghost Hunt report: ${z.prettifyError(parsed.error)}`,
    };
  }
  return { ok: true, value: canonicalReport(parsed.data) };
}

// ---------------------------------------------------------------------------
// Markdown (R5.2)
// ---------------------------------------------------------------------------

const LINE_BREAKS = /\r\n|[\r\n\u2028\u2029]/g;
const MARKDOWN_PUNCTUATION = /[\\`*_[\]|~]/g;

/**
 * Text from the page made safe for one Markdown table cell: line breaks become spaces, `&`, `<`
 * and `>` become entities (no HTML), and `\ ` * _ [ ] | ~` get a backslash, so a pipe cannot
 * split the cell and no code span, emphasis, link or image can start.
 */
export function mdCell(s: string): string {
  return s
    .replace(LINE_BREAKS, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(MARKDOWN_PUNCTUATION, (c) => `\\${c}`);
}

function row(cells: readonly string[]): string {
  return `| ${cells.map(mdCell).join(' | ')} |`;
}

function table(header: readonly string[], rows: ReadonlyArray<readonly string[]>): string[] {
  return [row(header), `|${header.map(() => ' --- |').join('')}`, ...rows.map(row)];
}

/** A human-readable version of the Report, for a ticket or a CI summary (R5.2). */
export function reportToMarkdown(r: Report): string {
  const impacts = IMPACTS.map((i) => `${i} ${String(r.counts.byImpact[i])}`).join(', ');
  const lines = [
    `# A11y Ghost Hunt report: ${mdCell(r.target.name)}`,
    '',
    levelSentence(r.level),
    '',
    `- Page width: ${String(r.target.width)} px`,
    `- axe-core: ${mdCell(r.tool.axeVersion)}`,
    `- Ghosts: ${String(r.counts.total)} (${impacts})`,
    `- Shadows (needs a human look): ${String(r.counts.shadows)}`,
    '',
    '## Ghosts',
    '',
    ...(r.ghosts.length === 0
      ? [
          "No automated violations found. Automated tools can't find every issue, so check by hand too.",
        ]
      : table(
          ['Impact', 'Species', 'Rule', 'WCAG', 'Element', 'HTML', 'Problem'],
          r.ghosts.map((g) => [
            g.impact,
            g.species,
            g.ruleId,
            g.wcag.join(', '),
            g.target.join(' >> '),
            g.html,
            g.help,
          ]),
        )),
    '',
    '## Shadows (needs a human look)',
    '',
    ...(r.shadows.length === 0
      ? ['None.']
      : table(
          ['Species', 'Rule', 'WCAG', 'Element', 'HTML', 'Why it needs a look'],
          r.shadows.map((s) => [
            s.species,
            s.ruleId,
            s.wcag.join(', '),
            s.target.join(' >> '),
            s.html,
            s.message,
          ]),
        )),
    '',
    `> ${mdCell(r.disclaimer)}`,
  ];
  return `${lines.join('\n')}\n`;
}
