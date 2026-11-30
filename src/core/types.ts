import type { IMPACTS } from './constants';

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export type Impact = (typeof IMPACTS)[number];

/** Page-relative CSS px. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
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
