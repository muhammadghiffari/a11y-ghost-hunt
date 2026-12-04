import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { RunnerPayload } from '../../src/core/types';
import { EXT_MESSAGE_MAX } from '../../src/extension/constants';
import {
  acceptContentMessage,
  ContentToPanelSchema,
  PanelToContentSchema,
  SHOWN_MARKERS,
} from '../../src/extension/messages';
import { runnerPayload } from '../arbitraries';
import { pageUrl } from '../extensionArbitraries';
import { numRuns } from '../numRuns';

const RUN_ID = '0123456789abcdef0123456789abcdef';
const panelPort = { name: 'the panel port' };
const otherPort = { name: 'another port' };

const payload: RunnerPayload = {
  axeVersion: '4.14.1',
  documentHeight: 1800,
  violations: [
    {
      id: 'image-alt',
      impact: 'critical',
      tags: ['wcag2a', 'wcag111'],
      help: 'Images must have alternative text',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.14/image-alt',
      nodes: [
        {
          target: ['main > img'],
          html: '<img src="a.png">',
          impact: 'critical',
          failureSummary: 'Fix any of the following',
          any: [{ id: 'has-alt' }],
          all: [],
          none: [],
          rect: { x: 8, y: 120, width: 100, height: 40 },
        },
      ],
    },
  ],
  incomplete: [
    {
      id: 'color-contrast',
      impact: null,
      tags: ['wcag2aa', 'wcag143'],
      help: 'Elements must meet minimum color contrast ratio thresholds',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.14/color-contrast',
      nodes: [],
    },
  ],
};

const result = {
  source: 'ghost-hunt-content',
  runId: RUN_ID,
  type: 'result',
  target: { name: 'https://example.com/shop', width: 1366 },
  payload,
};

const accept = (data: unknown, port: unknown = panelPort, runId = RUN_ID) =>
  acceptContentMessage({ port, data }, panelPort, runId);
const IGNORED = { ok: false, error: 'IGNORED' };

describe('acceptContentMessage (07-R2.4)', () => {
  it('accepts a result on the panel port with the current Run id', () => {
    expect(accept(result)).toEqual({ ok: true, value: result });
  });

  it('accepts each other message type', () => {
    const base = { source: 'ghost-hunt-content', runId: RUN_ID };
    for (const data of [
      { ...base, type: 'error', code: 'AXE_FAILED', message: 'axe blew up' },
      { ...base, type: 'error', code: 'BUSY', message: '' },
      { ...base, type: 'error', code: 'NOT_HTML', message: 'x'.repeat(EXT_MESSAGE_MAX) },
      { ...base, type: 'overlay', drawn: 12, hiddenByCap: 0, unpositioned: 3 },
      { ...base, type: 'shown', ghostId: 'image-alt::main > img', ok: false, marker: 'none' },
      { ...base, type: 'shown', ghostId: 'image-alt::#g9', ok: true, marker: 'capped' },
      { ...base, type: 'shown', ghostId: 'image-alt::#g0', ok: true, marker: 'drawn' },
    ]) {
      expect(accept(data)).toEqual({ ok: true, value: data });
    }
  });

  it('ignores a message on another port, or while the panel has no port', () => {
    expect(accept(result, otherPort)).toEqual(IGNORED);
    for (const none of [null, undefined]) {
      expect(acceptContentMessage({ port: none, data: result }, none, RUN_ID)).toEqual(IGNORED);
    }
  });

  it('ignores a stale Run id, and never matches an empty one', () => {
    expect(accept({ ...result, runId: 'f'.repeat(32) })).toEqual(IGNORED);
    expect(accept({ ...result, runId: '' }, panelPort, '')).toEqual(IGNORED);
  });

  it('ignores a result with a help link that is not https:', () => {
    for (const helpUrl of ['javascript:alert(1)', 'http://x.test/', ' https://x', 'HTTPS://x']) {
      const incomplete = [{ ...payload.incomplete[0], helpUrl }];
      expect(accept({ ...result, payload: { ...payload, incomplete } }), helpUrl).toEqual(IGNORED);
    }
  });

  it('ignores an error message longer than EXT_MESSAGE_MAX characters', () => {
    const data = {
      source: 'ghost-hunt-content',
      runId: RUN_ID,
      type: 'error',
      code: 'AXE_FAILED',
      message: 'x'.repeat(EXT_MESSAGE_MAX + 1),
    };
    expect(accept(data)).toEqual(IGNORED);
  });

  it('ignores an extra key on the envelope, and drops extra keys inside the payload', () => {
    expect(accept({ ...result, cookies: 'a=b' })).toEqual(IGNORED);
    const out = accept({ ...result, payload: { ...payload, url: 'https://example.com/?t=1' } });
    expect(out).toEqual({ ok: true, value: result });
  });

  it.each([
    ['null', null],
    ['a string', JSON.stringify(result)],
    ['an array', [result]],
    ['a stretch message type that is not built', { ...result, type: 'live', on: true }],
    ['the web app runner tag', { ...result, source: 'ghost-hunt-runner' }],
    ['a width of zero', { ...result, target: { ...result.target, width: 0 } }],
    ['a fractional width', { ...result, target: { ...result.target, width: 1.5 } }],
    [
      'a payload that fails the runner schema',
      { ...result, payload: { ...payload, axeVersion: 4 } },
    ],
  ])('ignores %s', (_name, data) => {
    expect(accept(data)).toEqual(IGNORED);
  });
});

describe('PanelToContentSchema', () => {
  it.each([
    { type: 'haunt', runId: RUN_ID },
    { type: 'filters', filters: { impact: 'all', species: 'Faded' } },
    { type: 'filters', filters: { impact: 'serious', species: 'all' } },
    { type: 'show', ghostId: 'image-alt::img', reducedMotion: true },
    { type: 'clear' },
  ])('accepts %j', (message) => {
    expect(PanelToContentSchema.safeParse(message).success).toBe(true);
  });

  it.each([
    { type: 'haunt' },
    { type: 'filters', filters: { impact: 'severe', species: 'all' } },
    { type: 'filters', filters: { impact: 'all', species: 'Banshee' } },
    { type: 'show', ghostId: 'x' },
    { type: 'clear', extra: 1 },
    { type: 'live', on: true, runId: RUN_ID },
    { type: 'undoPreview' },
    null,
  ])('rejects %j', (message) => {
    expect(PanelToContentSchema.safeParse(message).success).toBe(false);
  });
});

// --- Property 3 -----------------------------------------------------------------------------

type Obj = Record<string, unknown>;
type Kind = 'result' | 'error' | 'overlay' | 'shown';

const rules = (body: Obj): Obj[] => {
  const p = body['payload'] as Obj;
  return [...(p['violations'] as Obj[]), ...(p['incomplete'] as Obj[])];
};
const firstNode = (body: Obj): Obj => ((rules(body)[0] as Obj)['nodes'] as Obj[])[0] as Obj;
const target = (body: Obj): Obj => body['target'] as Obj;

/** Each corruption breaks exactly one thing the schema promises, for its kind of message. */
const CORRUPTIONS: Record<Kind, Array<(body: Obj) => void>> = {
  result: [
    (b) => delete b['payload'],
    (b) => delete (b['payload'] as Obj)['violations'],
    (b) => ((b['payload'] as Obj)['documentHeight'] = -1),
    (b) => ((rules(b)[0] as Obj)['impact'] = 'severe'),
    (b) => (firstNode(b)['rect'] = { x: Number.NaN, y: 0, width: 1, height: 1 }),
    (b) => delete firstNode(b)['target'],
    (b) => delete target(b)['name'],
    (b) => (target(b)['width'] = 0),
    (b) => (target(b)['width'] = -3),
    (b) => (target(b)['width'] = 1.5),
    (b) => (target(b)['width'] = '1280'),
    (b) => (target(b)['query'] = '?token=1'),
  ],
  error: [
    (b) => (b['code'] = 'TIMEOUT'),
    (b) => delete b['code'],
    (b) => (b['message'] = 'x'.repeat(EXT_MESSAGE_MAX + 1)),
    (b) => delete b['message'],
  ],
  overlay: [
    (b) => (b['drawn'] = -1),
    (b) => (b['hiddenByCap'] = 1.5),
    (b) => (b['unpositioned'] = '3'),
    (b) => delete b['drawn'],
  ],
  shown: [
    (b) => (b['ok'] = 'yes'),
    (b) => (b['ghostId'] = 5),
    (b) => delete b['ok'],
    (b) => delete b['marker'],
    (b) => (b['marker'] = 'hidden'),
    (b) => (b['marker'] = true),
  ],
};

const BAD_HELP_URLS = {
  javascript: 'javascript:alert(1)',
  http: 'http://dequeuniversity.com/rules',
  upper: 'HTTPS://dequeuniversity.com/rules',
  space: ' https://dequeuniversity.com/rules',
  data: 'data:text/html,<b>x</b>',
  empty: '',
  relative: '//dequeuniversity.com/rules',
} as const;

function favouring<T extends string>(good: T, bad: readonly T[]): fc.Arbitrary<T> {
  return fc.oneof(
    { weight: 12, arbitrary: fc.constant(good) },
    { weight: 1, arbitrary: fc.constantFrom(...bad) },
  );
}

/** A runner payload whose help links are all https:, as axe-core writes them. */
const httpsPayload = runnerPayload.map((p) => {
  const fix = (r: RunnerPayload['violations'][number]) => ({
    ...r,
    helpUrl: `https://dequeuniversity.com/rules/axe/4.14/${r.id}`,
  });
  return { ...p, violations: p.violations.map(fix), incomplete: p.incomplete.map(fix) };
});

const bodies: Record<Kind, fc.Arbitrary<Obj>> = {
  result: fc.record({
    type: fc.constant('result'),
    target: fc.record({
      name: fc.oneof(pageUrl, fc.string()),
      width: fc.integer({ min: 1, max: 10_000 }),
    }),
    payload: httpsPayload,
  }),
  error: fc.record({
    type: fc.constant('error'),
    code: fc.constantFrom('BUSY', 'AXE_FAILED', 'NOT_HTML'),
    message: fc.oneof(fc.string({ maxLength: EXT_MESSAGE_MAX }), fc.constant('x'.repeat(300))),
  }),
  overlay: fc.record({
    type: fc.constant('overlay'),
    drawn: fc.nat(),
    hiddenByCap: fc.nat(),
    unpositioned: fc.nat(),
  }),
  shown: fc.record({
    type: fc.constant('shown'),
    ghostId: fc.string(),
    ok: fc.boolean(),
    marker: fc.constantFrom(...SHOWN_MARKERS),
  }),
};

const scenario = fc.constantFrom<Kind>('result', 'error', 'overlay', 'shown').chain((kind) =>
  fc.record({
    kind: fc.constant(kind),
    body: bodies[kind],
    // The good value is weighted heavily so that most runs have one thing wrong, or nothing.
    port: favouring('panel', ['other', 'null', 'undefined']),
    marker: favouring('ok', ['wrong', 'runner', 'missing', 'number']),
    runId: favouring('ok', ['stale', 'prefix', 'empty', 'bothEmpty', 'missing', 'number']),
    helpUrl: favouring<'https' | keyof typeof BAD_HELP_URLS>('https', [
      'javascript',
      'http',
      'upper',
      'space',
      'data',
      'empty',
      'relative',
    ]),
    helpRule: fc.nat(),
    extraKey: favouring('none', ['top']),
    shape: favouring('object', ['null', 'string', 'array', 'number']),
    corruption: fc.option(fc.nat({ max: CORRUPTIONS[kind].length - 1 }), { freq: 2 }),
  }),
);

describe('acceptContentMessage: properties', () => {
  it("Property 3: Only the panel's own port, with the current Run id, is heard", () => {
    // Feature: 07-browser-extension, Property 3
    // Validates: Requirements 2.4, 2.8
    fc.assert(
      fc.property(scenario, (c) => {
        // Port messages are serialized as JSON (as the runner's postMessage data in spec 01).
        const body = JSON.parse(JSON.stringify(c.body)) as Obj;
        const message: Obj = { ...body };
        if (c.marker === 'ok') message['source'] = 'ghost-hunt-content';
        else if (c.marker === 'wrong') message['source'] = 'ghost-hunt-content-x';
        else if (c.marker === 'runner') message['source'] = 'ghost-hunt-runner';
        else if (c.marker === 'number') message['source'] = 1;
        let panelRunId = RUN_ID;
        if (c.runId === 'ok') message['runId'] = RUN_ID;
        else if (c.runId === 'stale') message['runId'] = 'f'.repeat(32);
        else if (c.runId === 'prefix') message['runId'] = RUN_ID.slice(0, 31);
        else if (c.runId === 'empty') message['runId'] = '';
        else if (c.runId === 'bothEmpty') [message['runId'], panelRunId] = ['', ''];
        else if (c.runId === 'number') message['runId'] = 12;
        if (c.extraKey === 'top') message['url'] = 'https://example.com/?session=1';

        const expected = JSON.parse(JSON.stringify(message)) as unknown;
        const badLink = c.kind === 'result' && c.helpUrl !== 'https';
        if (badLink) {
          const all = rules(message);
          const rule = all[c.helpRule % all.length] as Obj;
          rule['helpUrl'] = BAD_HELP_URLS[c.helpUrl as keyof typeof BAD_HELP_URLS];
        }
        if (c.corruption !== null) CORRUPTIONS[c.kind][c.corruption]?.(message);

        const data: unknown =
          c.shape === 'object'
            ? message
            : { null: null, string: JSON.stringify(message), array: [message], number: 5 }[c.shape];
        const port = { panel: panelPort, other: otherPort, null: null, undefined: undefined }[
          c.port
        ];

        const heard =
          c.port === 'panel' &&
          c.marker === 'ok' &&
          c.runId === 'ok' &&
          c.extraKey === 'none' &&
          c.shape === 'object' &&
          c.corruption === null &&
          !badLink;
        const outcome = acceptContentMessage({ port, data }, panelPort, panelRunId);

        if (heard) {
          expect(outcome).toEqual({ ok: true, value: expected });
          expect(ContentToPanelSchema.safeParse(data).success).toBe(true);
        } else {
          expect(outcome).toEqual(IGNORED);
        }
      }),
      { numRuns: numRuns(1000) },
    );
  });
});
