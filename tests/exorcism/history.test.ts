import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HISTORY_MAX } from '../../src/core/constants';
import {
  canRedo,
  canUndo,
  createHistory,
  current,
  isFull,
  push,
  redo,
  reset,
  undo,
  type History,
} from '../../src/exorcism/history';

describe('history (R5.4, R5.7, R5.8)', () => {
  it('undo, redo and reset walk the entries; push after undo drops the redo branch', () => {
    let h = createHistory('a');
    expect(canUndo(h)).toBe(false);
    expect(canRedo(h)).toBe(false);
    h = push(push(h, 'b'), 'c');
    expect(current(h)).toBe('c');
    h = undo(h);
    expect(current(h)).toBe('b');
    expect(canRedo(h)).toBe(true);
    expect(current(redo(h))).toBe('c');
    h = push(h, 'd');
    expect(h.entries).toEqual(['a', 'b', 'd']);
    expect(canRedo(h)).toBe(false);
    h = reset(h);
    expect(current(h)).toBe('a');
    expect(current(redo(redo(h)))).toBe('d');
  });

  it('adds nothing when the new source equals the current one', () => {
    const h = push(createHistory('a'), 'a');
    expect(h.entries).toEqual(['a']);
  });

  it('keeps the original and the last 49 sources once full', () => {
    let h = createHistory('original');
    for (let i = 1; i <= 60; i += 1) h = push(h, `v${String(i)}`);
    expect(h.entries).toHaveLength(HISTORY_MAX);
    expect(h.entries[0]).toBe('original');
    expect(h.entries[1]).toBe('v12');
    expect(current(h)).toBe('v60');
    expect(isFull(h)).toBe(true);
    expect(isFull(createHistory('x'))).toBe(false);
    expect(current(reset(h))).toBe('original');
  });
});

type Op = { kind: 'push'; html: string } | { kind: 'undo' } | { kind: 'redo' } | { kind: 'reset' };

const opArb: fc.Arbitrary<Op> = fc.oneof(
  {
    weight: 6,
    arbitrary: fc.string({ maxLength: 3 }).map((html) => ({ kind: 'push', html }) as const),
  },
  { weight: 3, arbitrary: fc.constant({ kind: 'undo' } as const) },
  { weight: 2, arbitrary: fc.constant({ kind: 'redo' } as const) },
  { weight: 1, arbitrary: fc.constant({ kind: 'reset' } as const) },
);

function step(h: History, op: Op): History {
  switch (op.kind) {
    case 'push':
      return push(h, op.html);
    case 'undo':
      return undo(h);
    case 'redo':
      return redo(h);
    case 'reset':
      return reset(h);
  }
}

describe('history: properties', () => {
  it('Property 16: Undo, redo, undo restores the same source byte for byte', () => {
    // Feature: 03-exorcism, Property 16
    // Validates: Requirements 5.4, 5.7, 5.8
    // Long op lists on purpose, so the HISTORY_MAX cap is crossed, including after undos.
    const ops = fc.oneof(
      fc.array(opArb, { maxLength: 30 }),
      fc.array(opArb, { minLength: 60, maxLength: 160 }),
    );
    fc.assert(
      fc.property(fc.string({ maxLength: 4 }), ops, (original, list) => {
        let h = createHistory(original);
        for (const op of list) {
          const before = h;
          h = step(h, op);
          expect(h.entries.length).toBeLessThanOrEqual(HISTORY_MAX);
          expect(h.entries[0]).toBe(original);
          expect(h.index).toBeGreaterThanOrEqual(0);
          expect(h.index).toBeLessThan(h.entries.length);
          expect(current(undo(redo(undo(h))))).toBe(current(undo(h)));
          if (canUndo(h)) expect(current(redo(undo(h)))).toBe(current(h));
          if (
            op.kind === 'push' &&
            op.html !== current(before) &&
            before.index < before.entries.length - 1
          ) {
            // A fix applied after an undo discards the redo entries.
            expect(canRedo(h)).toBe(false);
          }
          if (op.kind === 'push') expect(current(h)).toBe(op.html);
        }
      }),
    );
  });
});
