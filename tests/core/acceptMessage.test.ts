import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { acceptMessage } from '../../src/core/acceptMessage';
import type { RunnerPayload } from '../../src/core/types';
import { runnerPayload } from '../arbitraries';
import { numRuns } from '../numRuns';

const NONCE = 'abcdef0123456789abcdef0123456789';
const frameWindow = { name: 'the audit frame' };

const payload: RunnerPayload = {
  axeVersion: '4.14.1',
  documentHeight: 640,
  violations: [
    {
      id: 'image-alt',
      impact: 'critical',
      tags: ['wcag2a', 'wcag111'],
      help: 'Images must have alternative text',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.14/image-alt',
      nodes: [
        {
          target: ['img'],
          html: '<img src="a.png">',
          impact: 'critical',
          failureSummary: 'Fix any of the following',
          any: [{ id: 'has-alt', data: null, message: 'Element has no alt attribute' }],
          all: [],
          none: [],
          rect: { x: 8, y: 120, width: 100, height: 40 },
        },
      ],
    },
  ],
  incomplete: [],
};

const result = { source: 'ghost-hunt-runner', nonce: NONCE, type: 'result', payload };

describe('acceptMessage (R2.4)', () => {
  it('accepts a result from the frame with the right nonce', () => {
    expect(acceptMessage({ source: frameWindow, data: result }, frameWindow, NONCE)).toEqual({
      ok: true,
      value: payload,
    });
  });

  it('accepts a payload with null rects, null impacts and nested shadow-dom targets', () => {
    const data = {
      ...result,
      payload: {
        ...payload,
        violations: [
          {
            ...payload.violations[0],
            impact: null,
            nodes: [
              {
                ...payload.violations[0]?.nodes[0],
                impact: null,
                rect: null,
                target: [['host', 'p']],
              },
            ],
          },
        ],
      },
    };
    expect(acceptMessage({ source: frameWindow, data }, frameWindow, NONCE).ok).toBe(true);
  });

  it('accepts a check that has no data key, which is what JSON leaves of an undefined value', () => {
    // Found by Property 16: z.unknown() alone makes the key required in zod 4.
    const noData = {
      ...payload,
      violations: [
        {
          ...payload.violations[0],
          nodes: [{ ...payload.violations[0]?.nodes[0], any: [{ id: 'color-contrast' }] }],
        },
      ],
    };
    const data = { ...result, payload: noData };
    expect(acceptMessage({ source: frameWindow, data }, frameWindow, NONCE).ok).toBe(true);
  });

  it('reports a runner error that is authentic', () => {
    const data = {
      source: 'ghost-hunt-runner',
      nonce: NONCE,
      type: 'error',
      message: 'axe blew up',
    };
    expect(acceptMessage({ source: frameWindow, data }, frameWindow, NONCE)).toEqual({
      ok: false,
      error: 'RUNNER_ERROR',
    });
  });

  it('ignores a message from another window, even with the right nonce', () => {
    const forged = acceptMessage(
      { source: { name: 'the app itself' }, data: result },
      frameWindow,
      NONCE,
    );
    expect(forged).toEqual({ ok: false, error: 'IGNORED' });
  });

  it('ignores a message from the frame with the wrong nonce', () => {
    const data = { ...result, nonce: 'f'.repeat(32) };
    expect(acceptMessage({ source: frameWindow, data }, frameWindow, NONCE)).toEqual({
      ok: false,
      error: 'IGNORED',
    });
  });

  it('ignores a runner error that has the wrong nonce', () => {
    const data = { source: 'ghost-hunt-runner', nonce: 'nope', type: 'error', message: 'x' };
    expect(acceptMessage({ source: frameWindow, data }, frameWindow, NONCE).ok).toBe(false);
    expect(acceptMessage({ source: frameWindow, data }, frameWindow, NONCE)).toEqual({
      ok: false,
      error: 'IGNORED',
    });
  });

  it('ignores everything while there is no frame window, including a message with no source', () => {
    for (const none of [null, undefined]) {
      expect(acceptMessage({ source: none, data: result }, none, NONCE)).toEqual({
        ok: false,
        error: 'IGNORED',
      });
      expect(acceptMessage({ source: frameWindow, data: result }, none, NONCE).ok).toBe(false);
    }
  });

  it('never matches an empty nonce, even when both sides are empty', () => {
    const data = { ...result, nonce: '' };
    expect(acceptMessage({ source: frameWindow, data }, frameWindow, '')).toEqual({
      ok: false,
      error: 'IGNORED',
    });
  });

  it('ignores a wrong source tag', () => {
    const data = { ...result, source: 'someone-else' };
    expect(acceptMessage({ source: frameWindow, data }, frameWindow, NONCE).ok).toBe(false);
  });

  it.each([
    ['null', null],
    ['a string', 'ghost-hunt-runner'],
    ['an array', [result]],
    ['an unknown type', { ...result, type: 'ping' }],
    ['a missing payload', { source: 'ghost-hunt-runner', nonce: NONCE, type: 'result' }],
    ['a payload that is not an object', { ...result, payload: 'x' }],
    ['violations that are not a list', { ...result, payload: { ...payload, violations: {} } }],
    [
      'an impact outside the scale',
      {
        ...result,
        payload: { ...payload, violations: [{ ...payload.violations[0], impact: 'severe' }] },
      },
    ],
    ['a negative document height', { ...result, payload: { ...payload, documentHeight: -1 } }],
    [
      'a document height that is not finite',
      { ...result, payload: { ...payload, documentHeight: Infinity } },
    ],
    [
      'a rect with NaN',
      {
        ...result,
        payload: {
          ...payload,
          violations: [
            {
              ...payload.violations[0],
              nodes: [
                { ...payload.violations[0]?.nodes[0], rect: { x: NaN, y: 0, width: 1, height: 1 } },
              ],
            },
          ],
        },
      },
    ],
    [
      'a node without a target',
      {
        ...result,
        payload: {
          ...payload,
          violations: [
            {
              ...payload.violations[0],
              nodes: [{ ...payload.violations[0]?.nodes[0], target: undefined }],
            },
          ],
        },
      },
    ],
    [
      'a runner error without a message',
      { source: 'ghost-hunt-runner', nonce: NONCE, type: 'error' },
    ],
  ])('ignores %s', (_name, data) => {
    expect(acceptMessage({ source: frameWindow, data }, frameWindow, NONCE)).toEqual({
      ok: false,
      error: 'IGNORED',
    });
  });

  it('does not let extra fields from the page into the accepted payload', () => {
    const data = { ...result, payload: { ...payload, evil: '<script>' } };
    const out = acceptMessage({ source: frameWindow, data }, frameWindow, NONCE);
    expect(out).toEqual({ ok: true, value: payload });
  });
});

// Each corruption breaks exactly one thing that the schema promises. They take a deep copy.
type Obj = Record<string, unknown>;
const rule0 = (p: Obj): Obj => (p['violations'] as Obj[])[0] as Obj;
const node0 = (p: Obj): Obj => (rule0(p)['nodes'] as Obj[])[0] as Obj;
const PAYLOAD_CORRUPTIONS: Array<(p: Obj) => void> = [
  (p) => delete p['violations'],
  (p) => (p['incomplete'] = 'none'),
  (p) => (p['axeVersion'] = 4),
  (p) => (p['documentHeight'] = -1),
  (p) => (p['documentHeight'] = '640'),
  (p) => (rule0(p)['id'] = 7),
  (p) => (rule0(p)['impact'] = 'severe'),
  (p) => (rule0(p)['tags'] = [1]),
  (p) => (rule0(p)['nodes'] = {}),
  (p) => delete node0(p)['target'],
  (p) => (node0(p)['html'] = null),
  (p) => (node0(p)['any'] = [{ data: 1 }]),
  (p) => delete node0(p)['rect'],
  (p) => (node0(p)['rect'] = { x: 1, y: 2, width: 'wide', height: 4 }),
  (p) => (node0(p)['rect'] = { x: Number.NaN, y: 2, width: 3, height: 4 }),
];

function favouring<T extends string>(good: T, bad: readonly T[]): fc.Arbitrary<T> {
  return fc.oneof(
    { weight: 12, arbitrary: fc.constant(good) },
    { weight: 1, arbitrary: fc.constantFrom(...bad) },
  );
}

describe('acceptMessage: properties', () => {
  it('Property 16: Only authentic messages are accepted', () => {
    // Feature: 01-audit-engine, Property 16
    // Validates: Requirements 2.4
    const NONCE_A = 'abcdef0123456789abcdef0123456789';
    const frame = { name: 'frame' };
    const other = { name: 'other' };

    fc.assert(
      fc.property(
        fc.record({
          // The good value is weighted heavily so that most runs have only one thing wrong
          // (or nothing), which is what makes each single flaw get tested.
          source: favouring('frame', ['other', 'null', 'undefined']),
          marker: favouring('ok', ['wrong', 'missing', 'number']),
          nonce: favouring('ok', ['different', 'prefix', 'empty', 'missing', 'number']),
          kind: fc.constantFrom('result', 'error'),
          shape: favouring('object', ['null', 'string', 'array', 'number']),
          corruption: fc.option(fc.integer({ min: 0, max: PAYLOAD_CORRUPTIONS.length - 1 }), {
            freq: 2,
          }),
          payload: runnerPayload,
        }),
        (c) => {
          // Round-trip through JSON like postMessage data from the page (turns -0 into 0).
          const body = JSON.parse(JSON.stringify(c.payload)) as Obj;
          const expectedPayload = JSON.parse(JSON.stringify(c.payload)) as unknown;
          let message: Obj =
            c.kind === 'result'
              ? { type: 'result', payload: body }
              : { type: 'error', message: 'axe failed' };
          if (c.corruption !== null) {
            if (c.kind === 'result') PAYLOAD_CORRUPTIONS[c.corruption]?.(body);
            else delete message['message'];
          }
          message = { ...message };
          if (c.marker === 'ok') message['source'] = 'ghost-hunt-runner';
          else if (c.marker === 'wrong') message['source'] = 'ghost-hunt-runner-x';
          else if (c.marker === 'number') message['source'] = 1;
          if (c.nonce === 'ok') message['nonce'] = NONCE_A;
          else if (c.nonce === 'different') message['nonce'] = 'f'.repeat(32);
          else if (c.nonce === 'prefix') message['nonce'] = NONCE_A.slice(0, 31);
          else if (c.nonce === 'empty') message['nonce'] = '';
          else if (c.nonce === 'number') message['nonce'] = 12;

          const data: unknown =
            c.shape === 'object'
              ? message
              : { null: null, string: JSON.stringify(message), array: [message], number: 5 }[
                  c.shape
                ];
          const source = { frame, other, null: null, undefined: undefined }[c.source];

          const authentic =
            c.source === 'frame' &&
            c.marker === 'ok' &&
            c.nonce === 'ok' &&
            c.shape === 'object' &&
            c.corruption === null;
          const outcome = acceptMessage({ source, data }, frame, NONCE_A);

          if (!authentic) {
            expect(outcome).toEqual({ ok: false, error: 'IGNORED' });
          } else if (c.kind === 'result') {
            expect(outcome).toEqual({ ok: true, value: expectedPayload });
          } else {
            expect(outcome).toEqual({ ok: false, error: 'RUNNER_ERROR' });
          }
        },
      ),
      { numRuns: numRuns(1000) },
    );
  });
});
