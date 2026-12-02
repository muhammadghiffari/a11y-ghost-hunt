// Spec 05 tasks 2.3 (Property 4) and 2.5, plus unit tests for the rest of the baseline module.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  type Baseline,
  BaselineError,
  baselineEntry,
  checkAxeVersion,
  compareToBaseline,
  parseBaseline,
  ratchet,
  serializeBaseline,
} from '../../cli/baseline';
import { baselineArb, baselineIdArb, baselineTargetName } from '../arbitraries';

const make = (targets: Record<string, string[]>, axeVersion = '4.14.1'): Baseline => ({
  schemaVersion: 1,
  axeVersion,
  targets,
});

/** An own property or undefined; a plain `[]` would find `__proto__` on the prototype. */
function own(table: Readonly<Record<string, readonly string[]>>, name: string) {
  return Object.hasOwn(table, name) ? table[name] : undefined;
}

const sortedUnique = (ids: readonly string[]): string[] => [...new Set(ids)].sort();

describe('ratchet: properties', () => {
  // A baseline, and a current audit that overlaps it: ids taken from the baseline and new ids.
  const ratchetCase = baselineArb.chain((old) => {
    const oldIds = Object.values(old.targets).flat();
    const idArb =
      oldIds.length === 0 ? baselineIdArb : fc.oneof(fc.constantFrom(...oldIds), baselineIdArb);
    const names = Object.keys(old.targets);
    const nameArb =
      names.length === 0
        ? baselineTargetName
        : fc.oneof(fc.constantFrom(...names), baselineTargetName);
    return fc.record({
      old: fc.constant(old),
      current: fc.dictionary(nameArb, fc.array(idArb, { maxLength: 8 }), { maxKeys: 5 }),
      allowGrowth: fc.boolean(),
    });
  });

  it('Property 4: The ratchet never grows', () => {
    // Feature: 05-ci-gate, Property 4
    // Validates: Requirements 3.3
    fc.assert(
      fc.property(ratchetCase, ({ old, current, allowGrowth }) => {
        const result = ratchet(old, current, '4.14.1', allowGrowth);
        const expectedNames = new Set([...Object.keys(old.targets), ...Object.keys(current)]);
        expect(new Set(Object.keys(result.targets))).toEqual(expectedNames);

        for (const name of expectedNames) {
          const got = own(result.targets, name) ?? [];
          const before = own(old.targets, name);
          const now = own(current, name);
          // Sorted and unique, always.
          expect(got).toEqual(sortedUnique(got));
          if (now === undefined) {
            // A target the run did not audit is left alone.
            expect(got).toEqual(sortedUnique(before ?? []));
          } else if (before === undefined || allowGrowth) {
            expect(got).toEqual(sortedUnique(now));
          } else {
            // The ratchet: only ids that were known and are still found.
            expect(got).toEqual(sortedUnique(before.filter((id) => now.includes(id))));
            for (const id of got) {
              expect(before).toContain(id);
              expect(now).toContain(id);
            }
          }
          // Without allowGrowth a target that was already recorded never gains an id.
          if (!allowGrowth && before !== undefined) {
            for (const id of got) expect(before).toContain(id);
          }
        }
        expect(result.schemaVersion).toBe(1);
        expect(result.axeVersion).toBe('4.14.1');
      }),
    );
  });

  it('is idempotent: ratcheting the result with the same audit changes nothing', () => {
    fc.assert(
      fc.property(ratchetCase, ({ old, current, allowGrowth }) => {
        const once = ratchet(old, current, '4.14.1', allowGrowth);
        expect(ratchet(once, current, '4.14.1', allowGrowth)).toEqual(once);
      }),
    );
  });
});

describe('ratchet: examples', () => {
  const old = make({ 'a.html': ['x', 'y', 'z'], 'b.html': ['q'] });

  it('removes a fixed ghost and does not add a new one', () => {
    const next = ratchet(old, { 'a.html': ['x', 'z', 'new'] }, '4.14.1', false);
    expect(next.targets['a.html']).toEqual(['x', 'z']);
  });

  it('adds the new ghost with allowGrowth, so the baseline equals the current ids', () => {
    const next = ratchet(old, { 'a.html': ['x', 'z', 'new'] }, '4.14.1', true);
    expect(next.targets['a.html']).toEqual(['new', 'x', 'z']);
  });

  it('keeps targets the run did not audit', () => {
    expect(ratchet(old, { 'a.html': [] }, '4.14.1', false).targets['b.html']).toEqual(['q']);
  });

  it('adds a target that is not in the file with all its ids', () => {
    const next = ratchet(old, { 'c.html': ['n2', 'n1'] }, '4.14.1', false);
    expect(next.targets['c.html']).toEqual(['n1', 'n2']);
  });

  it('records everything when there is no old baseline', () => {
    expect(ratchet(null, { 'a.html': ['b', 'a', 'a'] }, '4.14.1', false)).toEqual(
      make({ 'a.html': ['a', 'b'] }),
    );
  });

  it('takes the axe version it is given', () => {
    expect(ratchet(old, {}, '5.0.0', false).axeVersion).toBe('5.0.0');
  });

  it('does not touch the old object', () => {
    const copy = structuredClone(old);
    ratchet(old, { 'a.html': ['x'] }, '4.14.1', false);
    expect(old).toEqual(copy);
  });

  it('treats a target called __proto__ as data', () => {
    const next = ratchet(null, { ['__proto__']: ['a'] }, '4.14.1', false);
    expect(Object.hasOwn(next.targets, '__proto__')).toBe(true);
    expect(own(next.targets, '__proto__')).toEqual(['a']);
    expect(({} as Record<string, unknown>)['a']).toBeUndefined();
  });
});

describe('compareToBaseline', () => {
  it('splits current ids into new and known, and lists fixed ones', () => {
    expect(compareToBaseline(['c', 'a', 'b'], ['b', 'z', 'a'])).toEqual({
      newIds: ['c'],
      knownIds: ['a', 'b'],
      fixedIds: ['z'],
    });
  });

  it('calls every current id new when the target has no entry', () => {
    expect(compareToBaseline(['b', 'a'], undefined)).toEqual({
      newIds: ['a', 'b'],
      knownIds: [],
      fixedIds: [],
    });
  });

  it('finds nothing new or fixed when compared with itself', () => {
    expect(compareToBaseline(['a', 'b'], ['b', 'a'])).toEqual({
      newIds: [],
      knownIds: ['a', 'b'],
      fixedIds: [],
    });
  });

  it('keeps ids unique', () => {
    expect(compareToBaseline(['a', 'a'], ['a', 'a', 'b'])).toEqual({
      newIds: [],
      knownIds: ['a'],
      fixedIds: ['b'],
    });
  });
});

describe('baselineEntry', () => {
  it('returns undefined for a missing target, also for names on Object.prototype', () => {
    const baseline = make({ 'a.html': ['x'] });
    expect(baselineEntry(baseline, 'a.html')).toEqual(['x']);
    expect(baselineEntry(baseline, 'b.html')).toBeUndefined();
    expect(baselineEntry(baseline, 'constructor')).toBeUndefined();
    expect(baselineEntry(baseline, '__proto__')).toBeUndefined();
    expect(baselineEntry(null, 'a.html')).toBeUndefined();
  });
});

describe('serializeBaseline and parseBaseline', () => {
  it('writes sorted targets and ids, two-space indent and a trailing newline (R3.1)', () => {
    const text = serializeBaseline(make({ 'b.html': ['z', 'a', 'a'], 'a.html': [] }));
    expect(text).toBe(
      [
        '{',
        '  "schemaVersion": 1,',
        '  "axeVersion": "4.14.1",',
        '  "targets": {',
        '    "a.html": [],',
        '    "b.html": [',
        '      "a",',
        '      "z"',
        '    ]',
        '  }',
        '}',
        '',
      ].join('\n'),
    );
  });

  it('reads back what it wrote, normalized', () => {
    const b = make({ 'b.html': ['z', 'a', 'a'], 'a.html': ['k'] });
    const back = parseBaseline(serializeBaseline(b));
    expect(back).toEqual(make({ 'a.html': ['k'], 'b.html': ['a', 'z'] }));
    expect(serializeBaseline(back)).toBe(serializeBaseline(b));
  });

  it('round-trips for any valid baseline and is idempotent', () => {
    // `__proto__` as a target name is refused when reading (see the test below).
    const readable = baselineArb.filter((b) => !Object.hasOwn(b.targets, '__proto__'));
    fc.assert(
      fc.property(readable, (b) => {
        const text = serializeBaseline(b);
        const back = parseBaseline(text);
        expect(serializeBaseline(back)).toBe(text);
        expect(text.endsWith('\n')).toBe(true);
      }),
    );
  });

  const bad: Array<[string, string, RegExp]> = [
    ['empty text', '', /not valid JSON/],
    ['text that is not JSON', 'nope', /not valid JSON/],
    ['an array', '[]', /does not match schema version 1/],
    ['null', 'null', /does not match schema version 1/],
    [
      'a wrong schemaVersion',
      '{"schemaVersion":2,"axeVersion":"4.14.1","targets":{}}',
      /schemaVersion/,
    ],
    ['a missing axeVersion', '{"schemaVersion":1,"targets":{}}', /axeVersion/],
    ['an empty axeVersion', '{"schemaVersion":1,"axeVersion":"","targets":{}}', /axeVersion/],
    ['missing targets', '{"schemaVersion":1,"axeVersion":"4.14.1"}', /targets/],
    [
      'ids that are not strings',
      '{"schemaVersion":1,"axeVersion":"4.14.1","targets":{"a":[1]}}',
      /targets\.a/,
    ],
    [
      'targets that are not lists',
      '{"schemaVersion":1,"axeVersion":"4.14.1","targets":{"a":"x"}}',
      /targets\.a/,
    ],
    [
      'an unknown key',
      '{"schemaVersion":1,"axeVersion":"4.14.1","targets":{},"extra":1}',
      /does not match/,
    ],
  ];

  it.each(bad)('rejects %s with a BaselineError', (_name, text, message) => {
    expect(() => parseBaseline(text)).toThrow(BaselineError);
    expect(() => parseBaseline(text)).toThrow(message);
  });

  it('throws only BaselineError for any text', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.string(),
          fc.json(),
          fc.jsonValue().map((v) => JSON.stringify(v)),
        ),
        (text) => {
          try {
            parseBaseline(text);
          } catch (error) {
            expect(error).toBeInstanceOf(BaselineError);
          }
        },
      ),
    );
  });

  it('refuses a target called __proto__ instead of dropping it', () => {
    const text = '{"schemaVersion":1,"axeVersion":"4.14.1","targets":{"__proto__":["a"]}}';
    expect(() => parseBaseline(text)).toThrow(BaselineError);
    expect(() => parseBaseline(text)).toThrow(/__proto__/);
  });

  it('serializes a __proto__ target as data when it is handed one', () => {
    const targets = Object.fromEntries([['__proto__', ['a']]]);
    expect(serializeBaseline(make(targets))).toContain('"__proto__"');
  });
});

describe('checkAxeVersion (R3.6)', () => {
  it('passes when the versions match', () => {
    expect(() => {
      checkAxeVersion(make({}, '4.14.1'), '4.14.1');
    }).not.toThrow();
  });

  it('stops with the exact message when they differ', () => {
    const run = () => {
      checkAxeVersion(make({}, '4.10.0'), '4.14.1');
    };
    expect(run).toThrow(BaselineError);
    expect(run).toThrow(
      'Baseline was recorded with axe-core 4.10.0; re-record it with --write-baseline --allow-growth',
    );
  });
});
