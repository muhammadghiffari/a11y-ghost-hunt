import { z } from 'zod';
import { ReportSchema } from '../core/report';
import type { Rect, Report, Result } from '../core/types';
import type { Change } from '../exorcism/types';
import type { DiffRow } from '../exorcism/htmlDiff';

/**
 * The landing page's recorded data (spec 06 design.md, "Snapshot"): a real audit of the Cursed
 * Bakery demo at 1280 px, the rects the Report drops, a full-page screenshot, the auto Exorcism
 * and the re-audit. Written by tests/e2e/landing-snapshot.spec.ts, committed, and never computed
 * on the visitor's machine. No timestamp, so the same axe-core version gives the same file.
 *
 * This module is for tests and the recorder: it pulls in zod. The landing page itself reads the
 * committed file through `recorded.ts`, which has no validator, because the freshness unit test
 * (tests/landing/snapshot.test.ts) parses the committed file in CI.
 */
export interface LandingSnapshot {
  schemaVersion: 1;
  recorded: { demo: 'cursed-bakery.html'; width: 1280; axeVersion: string; command: string };
  before: Report;
  rects: Record<string, Rect>;
  screenshot: { file: 'cursed-bakery.jpg'; width: number; height: number };
  exorcism: {
    changes: Change[];
    diff: DiffRow[];
    summary: { fixed: number; remaining: number; new: number };
  };
  after: Report;
}

const count = z.number().int().nonnegative();

const RectSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

const ChangeSchema = z.union([
  z.strictObject({
    kind: z.literal('attr'),
    ghostId: z.string(),
    selector: z.string(),
    name: z.string(),
    before: z.string().nullable(),
    after: z.string().nullable(),
    position: z.number().int().nonnegative().exactOptional(),
  }),
  z.strictObject({
    kind: z.literal('title'),
    ghostId: z.string(),
    before: z.string().nullable(),
    after: z.string(),
  }),
]);

const DiffRowSchema = z.union([
  z.strictObject({ op: z.enum(['keep', 'add', 'remove']), token: z.string() }),
  z.strictObject({ op: z.literal('skip'), count }),
]);

export const LandingSnapshotSchema: z.ZodType<LandingSnapshot> = z.strictObject({
  schemaVersion: z.literal(1),
  recorded: z.strictObject({
    demo: z.literal('cursed-bakery.html'),
    width: z.literal(1280),
    axeVersion: z.string().min(1),
    command: z.string().min(1),
  }),
  before: ReportSchema,
  rects: z.record(z.string(), RectSchema),
  screenshot: z.strictObject({
    file: z.literal('cursed-bakery.jpg'),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  exorcism: z.strictObject({
    changes: z.array(ChangeSchema),
    diff: z.array(DiffRowSchema),
    summary: z.strictObject({ fixed: count, remaining: count, new: count }),
  }),
  after: ReportSchema,
});

/** Validates a parsed JSON value. The error is zod's message, for the developer who recorded it. */
export function parseSnapshot(json: unknown): Result<LandingSnapshot, string> {
  const parsed = LandingSnapshotSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: z.prettifyError(parsed.error) };
  return { ok: true, value: parsed.data };
}
