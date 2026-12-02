import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  collapseUnchanged,
  diffTokens,
  tokenizeForDiff,
  type DiffOp,
} from '../../src/exorcism/htmlDiff';
import { htmlWithInjections } from '../arbitraries';

describe('tokenizeForDiff (R7.4)', () => {
  it('splits into comments, tags and text', () => {
    expect(tokenizeForDiff('<p class="a">Hi <b>there</b></p><!-- x > y -->')).toEqual([
      '<p class="a">',
      'Hi ',
      '<b>',
      'there',
      '</b>',
      '</p>',
      '<!-- x > y -->',
    ]);
  });

  it('keeps stray < and unclosed comments', () => {
    expect(tokenizeForDiff('a < b')).toEqual(['a ', '<', ' b']);
    expect(tokenizeForDiff('a < b > c')).toEqual(['a ', '< b >', ' c']);
    expect(tokenizeForDiff('x <')).toEqual(['x ', '<']);
    expect(tokenizeForDiff('<!-- open').join('')).toBe('<!-- open');
    expect(tokenizeForDiff('')).toEqual([]);
  });
});

describe('diffTokens and collapseUnchanged (R7.2)', () => {
  it('marks an attribute edit as one removed and one added tag', () => {
    const before = tokenizeForDiff('<p>a</p><img src="x"><p>b</p>');
    const after = tokenizeForDiff('<p>a</p><img src="x" alt="Loaf"><p>b</p>');
    expect(diffTokens(before, after)).toEqual([
      { op: 'keep', token: '<p>' },
      { op: 'keep', token: 'a' },
      { op: 'keep', token: '</p>' },
      { op: 'remove', token: '<img src="x">' },
      { op: 'add', token: '<img src="x" alt="Loaf">' },
      { op: 'keep', token: '<p>' },
      { op: 'keep', token: 'b' },
      { op: 'keep', token: '</p>' },
    ]);
  });

  it('collapses long unchanged runs into a count and keeps context around changes', () => {
    const keep = (n: number): DiffOp[] =>
      Array.from({ length: n }, (_, i) => ({ op: 'keep', token: `k${String(i)}` }));
    const ops: DiffOp[] = [...keep(10), { op: 'add', token: 'NEW' }, ...keep(10)];
    expect(collapseUnchanged(ops, 2)).toEqual([
      { op: 'skip', count: 8 },
      { op: 'keep', token: 'k8' },
      { op: 'keep', token: 'k9' },
      { op: 'add', token: 'NEW' },
      { op: 'keep', token: 'k0' },
      { op: 'keep', token: 'k1' },
      { op: 'skip', count: 8 },
    ]);
    expect(collapseUnchanged(keep(5), 2)).toEqual([{ op: 'skip', count: 5 }]);
    expect(collapseUnchanged([], 2)).toEqual([]);
  });

  it('keeps a short run between two changes whole', () => {
    const ops: DiffOp[] = [
      { op: 'remove', token: 'a' },
      { op: 'keep', token: 'k' },
      { op: 'keep', token: 'l' },
      { op: 'add', token: 'b' },
    ];
    expect(collapseUnchanged(ops, 2)).toEqual(ops);
  });
});

describe('htmlDiff: properties', () => {
  it('Property 14: Tokenization is lossless', () => {
    // Feature: 03-exorcism, Property 14
    // Validates: Requirements 7.4
    const text = fc.oneof(
      htmlWithInjections,
      fc.string({ unit: 'grapheme' }),
      fc.string({ unit: 'binary' }),
      fc.stringMatching(/^[<>!\-a ]{0,40}$/),
      fc.string({ unit: 'grapheme-ascii', minLength: 2000, maxLength: 4000 }),
    );
    fc.assert(
      fc.property(text, (s) => {
        expect(tokenizeForDiff(s).join('')).toBe(s);
      }),
    );
  });

  it('Property 15: Diff operations reconstruct both sides', () => {
    // Feature: 03-exorcism, Property 15
    // Validates: Requirements 7.2
    const tokens = fc.array(fc.constantFrom('<p>', '</p>', 'a', 'b', '<img alt="x">', ' '), {
      maxLength: 30,
    });
    fc.assert(
      fc.property(tokens, tokens, (before, after) => {
        const ops = diffTokens(before, after);
        expect(ops.filter((o) => o.op !== 'add').map((o) => o.token)).toEqual(before);
        expect(ops.filter((o) => o.op !== 'remove').map((o) => o.token)).toEqual(after);
        expect(diffTokens(before, before).every((o) => o.op === 'keep')).toBe(true);
        // Collapsing hides only unchanged tokens and counts every one it hides.
        const rows = collapseUnchanged(ops, 2);
        const kept = rows.reduce(
          (n, r) => n + (r.op === 'skip' ? r.count : r.op === 'keep' ? 1 : 0),
          0,
        );
        expect(kept).toBe(ops.filter((o) => o.op === 'keep').length);
        expect(rows.filter((r) => r.op === 'add' || r.op === 'remove')).toEqual(
          ops.filter((o) => o.op !== 'keep'),
        );
      }),
    );
  });
});
