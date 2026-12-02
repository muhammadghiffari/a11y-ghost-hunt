import type { IMPACTS, LEVEL_BANDS, REPORT_SCHEMA_VERSION, SPECIES } from './constants';

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export type Impact = (typeof IMPACTS)[number];
export type Species = (typeof SPECIES)[number];
/** Calm, Uneasy, Restless, Haunted or Cursed (R4.3). */
export type LevelLabel = (typeof LEVEL_BANDS)[number]['label'];

/** Page-relative CSS px. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What axe reports for a `color-contrast` node (R3.1). `expectedContrastRatio` is 4.5 for "4.5:1". */
export interface ContrastData {
  fgColor: string;
  bgColor: string;
  contrastRatio: number;
  expectedContrastRatio: number;
}

/** One axe violation node (R3.1). */
export interface Ghost {
  id: string;
  ruleId: string;
  impact: Impact;
  species: Species;
  wcag: string[];
  target: string[];
  html: string;
  rect: Rect | null;
  help: string;
  helpUrl: string;
  summary: string;
  contrast?: ContrastData;
}

/** One axe incomplete ("needs review") node (R3.6). It has no impact and never counts. */
export interface Shadow {
  id: string;
  ruleId: string;
  species: Species;
  wcag: string[];
  target: string[];
  html: string;
  rect: Rect | null;
  help: string;
  helpUrl: string;
  message: string;
}

/** A ghost as the Report stores it: without the layout-dependent rect (R5.1). */
export type ReportGhost = Omit<Ghost, 'rect'>;
/** A Shadow as the Report stores it, also without its rect. */
export type ReportShadow = Omit<Shadow, 'rect'>;

export interface ReportCounts {
  total: number;
  byImpact: Record<Impact, number>;
  /** Every species, in SPECIES order, zeros included. */
  bySpecies: Record<Species, number>;
  shadows: number;
}

/** The exported audit (R5.1). No timestamps, so the same audit gives the same bytes (R7.1). */
export interface Report {
  schemaVersion: typeof REPORT_SCHEMA_VERSION;
  tool: { name: string; axeVersion: string };
  target: { name: string; width: number };
  level: number;
  label: LevelLabel;
  counts: ReportCounts;
  ghosts: ReportGhost[];
  shadows: ReportShadow[];
  disclaimer: string;
}

// Raw axe subset: what the runner posts. Optional fields also allow `undefined`
// because `exactOptionalPropertyTypes` is on and the zod schema infers that shape.
export interface RawCheck {
  id: string;
  data?: unknown;
  message?: string | undefined;
}
export interface RawNode {
  target: Array<string | string[]>;
  html: string;
  impact?: Impact | null | undefined;
  failureSummary?: string | undefined;
  any: RawCheck[];
  all: RawCheck[];
  none: RawCheck[];
  rect: Rect | null;
}
export interface RawRule {
  id: string;
  impact?: Impact | null | undefined;
  tags: string[];
  help: string;
  helpUrl: string;
  nodes: RawNode[];
}
export interface RunnerPayload {
  axeVersion: string;
  documentHeight: number;
  violations: RawRule[];
  incomplete: RawRule[];
}
