import { z } from 'zod';
import { RunnerPayloadSchema } from '../core/acceptMessage';
import { IMPACTS, SPECIES } from '../core/constants';
import type { Result, RunnerPayload } from '../core/types';
import type { Filters } from '../ui/state/filters';
import { CONTENT_MESSAGE_SOURCE, EXT_MESSAGE_MAX } from './constants';

// The messages between the Side panel and the Content script (07 design.md, "Messages"). Pure:
// no chrome.*, no DOM. Only the [MVP] messages are here; live mode and the preview (STRETCH,
// tasks 9 and 10) add theirs when they are built, so this boundary accepts nothing that no code
// handles yet.

/** Side panel -> Content script. */
export type PanelToContent =
  | { type: 'haunt'; runId: string }
  | { type: 'filters'; filters: Filters }
  | { type: 'show'; ghostId: string; reducedMotion: boolean }
  | { type: 'clear' };

export type ContentErrorCode = 'BUSY' | 'AXE_FAILED' | 'NOT_HTML';

/**
 * What "Show on page" drew for the ghost (07-R4.5, R3.8): `drawn`, its marker and label chip;
 * `capped`, no marker because it passes the filters and has a position but MAX_MARKERS ghosts
 * before it have the markers; `none`, no marker for another reason (it has no position on the
 * page now, or the filters hide it). Always `none` with `ok: false`.
 */
export type ShownMarker = 'drawn' | 'capped' | 'none';

/** The values of ShownMarker, for the schema. */
export const SHOWN_MARKERS = ['drawn', 'capped', 'none'] as const satisfies readonly ShownMarker[];

interface FromContent {
  source: typeof CONTENT_MESSAGE_SOURCE;
  runId: string;
}

/** Content script -> Side panel. */
export type ContentToPanel =
  | (FromContent & {
      type: 'result';
      target: { name: string; width: number };
      payload: RunnerPayload;
    })
  | (FromContent & { type: 'error'; code: ContentErrorCode; message: string })
  | (FromContent & { type: 'overlay'; drawn: number; hiddenByCap: number; unpositioned: number })
  | (FromContent & { type: 'shown'; ghostId: string; ok: boolean; marker: ShownMarker });

const FiltersSchema = z.strictObject({
  impact: z.enum(['all', ...IMPACTS]),
  species: z.enum(['all', ...SPECIES]),
});

/** What the Content script accepts from its port; anything else is ignored. Strict objects. */
export const PanelToContentSchema: z.ZodType<PanelToContent> = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('haunt'), runId: z.string() }),
  z.strictObject({ type: z.literal('filters'), filters: FiltersSchema }),
  z.strictObject({ type: z.literal('show'), ghostId: z.string(), reducedMotion: z.boolean() }),
  z.strictObject({ type: z.literal('clear') }),
]);

const count = z.number().int().nonnegative();
const fromContent = { source: z.literal(CONTENT_MESSAGE_SOURCE), runId: z.string() };

/**
 * What the Side panel accepts (07-R2.3, R2.4). A result carries spec 01's RunnerPayload and the
 * Report target with a positive whole width; an error message has at most EXT_MESSAGE_MAX
 * characters. The envelopes are strict, so a message with a key we never send is not ours.
 */
export const ContentToPanelSchema: z.ZodType<ContentToPanel> = z.discriminatedUnion('type', [
  z.strictObject({
    ...fromContent,
    type: z.literal('result'),
    target: z.strictObject({ name: z.string(), width: z.number().int().positive() }),
    payload: RunnerPayloadSchema,
  }),
  z.strictObject({
    ...fromContent,
    type: z.literal('error'),
    code: z.enum(['BUSY', 'AXE_FAILED', 'NOT_HTML']),
    message: z.string().max(EXT_MESSAGE_MAX),
  }),
  z.strictObject({
    ...fromContent,
    type: z.literal('overlay'),
    drawn: count,
    hiddenByCap: count,
    unpositioned: count,
  }),
  z.strictObject({
    ...fromContent,
    type: z.literal('shown'),
    ghostId: z.string(),
    ok: z.boolean(),
    marker: z.enum(SHOWN_MARKERS),
  }),
]);

const HTTPS = 'https:';

function helpUrlsAreHttps(payload: RunnerPayload): boolean {
  return [...payload.violations, ...payload.incomplete].every((rule) =>
    rule.helpUrl.startsWith(HTTPS),
  );
}

/**
 * The Side panel's trust boundary (07-R2.4, Property 3), mirrored from spec 01's acceptMessage.
 * A port message is accepted only if it came on the port the panel opened, the panel has a
 * current Run id and the message carries it, the body passes ContentToPanelSchema, and every
 * `helpUrl` of a result starts with `https:`. Everything else is ignored without a trace. The
 * accepted value is the parsed copy, so a key outside the schema never reaches the panel.
 */
export function acceptContentMessage(
  e: { port: unknown; data: unknown },
  panelPort: unknown,
  runId: string,
): Result<ContentToPanel, 'IGNORED'> {
  if (panelPort === null || panelPort === undefined || e.port !== panelPort) {
    return { ok: false, error: 'IGNORED' };
  }
  if (runId === '') return { ok: false, error: 'IGNORED' };
  const parsed = ContentToPanelSchema.safeParse(e.data);
  if (!parsed.success || parsed.data.runId !== runId) return { ok: false, error: 'IGNORED' };
  if (parsed.data.type === 'result' && !helpUrlsAreHttps(parsed.data.payload)) {
    return { ok: false, error: 'IGNORED' };
  }
  return { ok: true, value: parsed.data };
}
