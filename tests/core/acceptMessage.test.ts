import { describe, expect, it } from 'vitest';
import { acceptMessage } from '../../src/core/acceptMessage';
import type { RunnerPayload } from '../../src/core/types';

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
