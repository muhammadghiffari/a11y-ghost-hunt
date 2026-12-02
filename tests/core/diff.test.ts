import { describe, expect, it } from 'vitest';
import { diffGhosts } from '../../src/core/diff';

// Validates: Requirements 6.1, 6.2, 6.3 (spec 01). Example cases; Property 15 (optional) is not
// written yet.
const ids = (...list: string[]): { id: string }[] => list.map((id) => ({ id }));

describe('diffGhosts (R6)', () => {
  it('splits ids into fixed, remaining and new', () => {
    const before = ids('image-alt::img', 'color-contrast::.low', 'label::#name');
    const after = ids('color-contrast::.low', 'label::#name', 'tabindex::#cta');
    expect(diffGhosts(before, after)).toEqual({
      fixed: ['image-alt::img'],
      remaining: ['color-contrast::.low', 'label::#name'],
      new: ['tabindex::#cta'],
    });
  });

  it('returns empty fixed and new lists and every id as remaining for equal input', () => {
    const list = ids('b', 'a', 'c');
    expect(diffGhosts(list, list)).toEqual({ fixed: [], remaining: ['a', 'b', 'c'], new: [] });
  });

  it('handles empty audits on either side', () => {
    expect(diffGhosts([], [])).toEqual({ fixed: [], remaining: [], new: [] });
    expect(diffGhosts(ids('a'), [])).toEqual({ fixed: ['a'], remaining: [], new: [] });
    expect(diffGhosts([], ids('a'))).toEqual({ fixed: [], remaining: [], new: ['a'] });
  });

  it('lists each id once and sorts in code-unit order, not by locale', () => {
    const before = ids('é', 'a', 'B', 'a', 'é');
    const after = ids('B', 'B');
    expect(diffGhosts(before, after)).toEqual({ fixed: ['a', 'é'], remaining: ['B'], new: [] });
  });

  it('does not change its input', () => {
    const before = ids('z', 'y');
    const after = ids('y', 'x');
    diffGhosts(before, after);
    expect(before).toEqual(ids('z', 'y'));
    expect(after).toEqual(ids('y', 'x'));
  });
});
