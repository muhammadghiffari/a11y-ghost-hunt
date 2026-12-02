import type { IMPACTS, LEVEL_BANDS, SPECIES } from './constants';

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
