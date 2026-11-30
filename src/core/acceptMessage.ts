import { z } from 'zod';
import { IMPACTS, RUNNER_MESSAGE_SOURCE } from './constants';
import type { Result, RunnerPayload } from './types';

const finite = z.number().finite();

const RectSchema = z.object({
  x: finite,
  y: finite,
  width: finite,
  height: finite,
});

const RawCheckSchema = z.object({
  id: z.string(),
  data: z.unknown().optional(),
  message: z.string().optional(),
});

const RawNodeSchema = z.object({
  target: z.array(z.union([z.string(), z.array(z.string())])),
  html: z.string(),
  impact: z.enum(IMPACTS).nullable().optional(),
  failureSummary: z.string().optional(),
  any: z.array(RawCheckSchema),
  all: z.array(RawCheckSchema),
  none: z.array(RawCheckSchema),
  rect: RectSchema.nullable(),
});

const RawRuleSchema = z.object({
  id: z.string(),
  impact: z.enum(IMPACTS).nullable().optional(),
  tags: z.array(z.string()),
  help: z.string(),
  helpUrl: z.string(),
  nodes: z.array(RawNodeSchema),
});

export const RunnerPayloadSchema = z.object({
  axeVersion: z.string(),
  documentHeight: finite.nonnegative(),
  violations: z.array(RawRuleSchema),
  incomplete: z.array(RawRuleSchema),
});

/** What the runner posts to the parent (R2.3). The nonce is checked separately, per run. */
export const RunnerMessageSchema = z.discriminatedUnion('type', [
  z.object({
    source: z.literal(RUNNER_MESSAGE_SOURCE),
    nonce: z.string(),
    type: z.literal('result'),
    payload: RunnerPayloadSchema,
  }),
  z.object({
    source: z.literal(RUNNER_MESSAGE_SOURCE),
    nonce: z.string(),
    type: z.literal('error'),
    message: z.string(),
  }),
]);

/**
 * The trust boundary of the audit (R2.4). A `message` event is accepted only if it came from the
 * audit frame's own window, carries the runner's source tag and this run's nonce, and its body
 * passes the schema. Everything else is ignored without a trace: the page can post to the parent
 * too, but it cannot know the nonce.
 */
export function acceptMessage(
  e: { source: unknown; data: unknown },
  iframeWindow: unknown,
  nonce: string,
): Result<RunnerPayload, 'IGNORED' | 'RUNNER_ERROR'> {
  if (iframeWindow === null || iframeWindow === undefined || e.source !== iframeWindow) {
    return { ok: false, error: 'IGNORED' };
  }
  if (nonce === '') return { ok: false, error: 'IGNORED' };
  const parsed = RunnerMessageSchema.safeParse(e.data);
  if (!parsed.success || parsed.data.nonce !== nonce) return { ok: false, error: 'IGNORED' };
  if (parsed.data.type === 'error') return { ok: false, error: 'RUNNER_ERROR' };
  return { ok: true, value: parsed.data.payload };
}
