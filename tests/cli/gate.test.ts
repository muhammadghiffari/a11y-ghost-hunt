// Spec 05 tasks 3.2 (Property 1), 3.3 (Property 2) and 3.5 (unit tests for --exact and a
// target that is missing from the baseline). Property 8 (3.4) is optional and not written here.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { FailOn } from '../../cli/args';
import type { Baseline } from '../../cli/baseline';
import { evaluateGate, exitCode, type GateOptions, type TargetResult } from '../../cli/gate';
import { ghostId } from '../../src/core/ghosts';
import { buildReport } from '../../src/core/report';
import type { Ghost, Impact } from '../../src/core/types';
import { targetResult } from '../arbitraries';

const OPEN: GateOptions = { failOn: 'serious', maxLevel: null, exact: false };

/** Strictest first: a gate that passes at one of these also passes at every later one. */
const STRICT_TO_LOOSE: readonly FailOn[] = ['minor', 'moderate', 'serious', 'critical', 'none'];

/** Targets with distinct names, so a baseline can refer to each one. */
const resultList = fc
  .array(targetResult, { maxLength: 4 })
  .map((list) => list.map((r, i) => ({ ...r, name: `${String(i)}/${r.name}` })));

/**
 * No baseline, or one that lists some of each target's ghosts, a few ids that are no longer
 * found, and skips some targets entirely.
 */
function baselineFor(results: readonly TargetResult[]): fc.Arbitrary<Baseline | null> {
  const entries = results.map((r) =>
    fc.option(
      fc
        .tuple(
          fc.subarray(r.report.ghosts.map((g) => g.id)),
          fc.array(fc.constantFrom('gone::a', 'gone::b'), { maxLength: 2 }),
        )
        .map(([kept, gone]) => [...kept, ...gone]),
    ),
  );
  return fc.option(fc.tuple(...entries), { nil: null }).map((lists) => {
    if (lists === null) return null;
    const targets: Record<string, string[]> = {};
    results.forEach((r, i) => {
      const list = lists[i];
      if (list !== null && list !== undefined) targets[r.name] = list;
    });
    return { schemaVersion: 1, axeVersion: '4.14.1', targets };
  });
}

const gateCase = resultList.chain((results) =>
  fc.record({ results: fc.constant(results), baseline: baselineFor(results) }),
);

describe('evaluateGate: properties', () => {
  it('Property 1: The impact gate is monotone', () => {
    // Feature: 05-ci-gate, Property 1
    // Validates: Requirements 2.2
    fc.assert(
      fc.property(gateCase, ({ results, baseline }) => {
        const gates = STRICT_TO_LOOSE.map((failOn) =>
          evaluateGate(results, baseline, { failOn, maxLevel: null, exact: false }),
        );
        for (let i = 0; i + 1 < gates.length; i += 1) {
          const strict = gates[i];
          const loose = gates[i + 1];
          if (strict === undefined || loose === undefined) throw new Error('unreachable');
          if (strict.passed) expect(loose.passed).toBe(true);
          // The same holds target by target, which is the stronger statement.
          strict.targets.forEach((t, k) => {
            if (t.passed) expect(loose.targets[k]?.passed).toBe(true);
          });
        }
        // With `none` the impact condition never fails.
        expect(gates[gates.length - 1]?.passed).toBe(true);
      }),
    );
  });

  it('Property 2: The level gate is exact and monotone', () => {
    // Feature: 05-ci-gate, Property 2
    // Validates: Requirements 2.3
    const levelOnly = (maxLevel: number): GateOptions => ({
      failOn: 'none',
      maxLevel,
      exact: false,
    });
    fc.assert(
      fc.property(
        gateCase,
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 100 }),
        ({ results, baseline }, a, b) => {
          const [low, high] = a <= b ? [a, b] : [b, a];
          const atLow = evaluateGate(results, baseline, levelOnly(low));
          const atHigh = evaluateGate(results, baseline, levelOnly(high));
          // Exact: a target passes the level condition if and only if level <= maxLevel.
          for (const t of atLow.targets) expect(t.passed).toBe(t.level <= low);
          // Monotone: raising the limit never turns a pass into a fail.
          atLow.targets.forEach((t, k) => {
            if (t.passed) expect(atHigh.targets[k]?.passed).toBe(true);
          });
          // 100 always passes, and the baseline plays no part in the level condition.
          expect(evaluateGate(results, baseline, levelOnly(100)).passed).toBe(true);
          expect(atLow.targets.map((t) => t.passed)).toEqual(
            evaluateGate(results, null, levelOnly(low)).targets.map((t) => t.passed),
          );
        },
      ),
    );
  });
});

describe('evaluateGate: examples', () => {
  const ghost = (ruleId: string, selector: string, impact: Impact): Ghost => ({
    id: ghostId(ruleId, [selector]),
    ruleId,
    impact,
    species: 'Faded',
    wcag: [],
    target: [selector],
    html: `<p class="${selector}">`,
    rect: null,
    help: 'help',
    helpUrl: 'https://example.test',
    summary: 'summary',
  });
  const result = (name: string, ghosts: Ghost[]): TargetResult => ({
    name,
    report: buildReport({ name, width: 1280, axeVersion: '4.14.1', ghosts, shadows: [] }),
  });
  const baselineOf = (targets: Record<string, string[]>): Baseline => ({
    schemaVersion: 1,
    axeVersion: '4.14.1',
    targets,
  });

  const serious = ghost('color-contrast', '.a', 'serious');
  const minor = ghost('region', '.b', 'minor');
  const critical = ghost('image-alt', '.c', 'critical');

  it('passes a page with no ghosts, with and without a baseline', () => {
    expect(evaluateGate([result('a.html', [])], null, OPEN).passed).toBe(true);
    expect(evaluateGate([result('a.html', [])], baselineOf({ 'a.html': [] }), OPEN).passed).toBe(
      true,
    );
  });

  it('fails a target at or above the threshold and explains why', () => {
    const gate = evaluateGate([result('a.html', [serious, critical, minor])], null, OPEN);
    expect(gate.passed).toBe(false);
    expect(gate.targets[0]?.reasons).toEqual(['2 ghosts at serious or above']);
  });

  it('does not fail on ghosts below the threshold', () => {
    expect(evaluateGate([result('a.html', [minor])], null, OPEN).passed).toBe(true);
    expect(
      evaluateGate([result('a.html', [minor])], null, { ...OPEN, failOn: 'minor' }).passed,
    ).toBe(false);
  });

  it('ignores known ghosts and fails on a new one (the baseline comparison)', () => {
    const baseline = baselineOf({ 'a.html': [serious.id] });
    expect(evaluateGate([result('a.html', [serious])], baseline, OPEN).passed).toBe(true);
    const gate = evaluateGate([result('a.html', [serious, critical])], baseline, OPEN);
    expect(gate.passed).toBe(false);
    expect(gate.targets[0]).toMatchObject({
      newIds: [critical.id],
      knownIds: [serious.id],
      fixedIds: [],
      reasons: ['1 new ghost at serious or above'],
    });
  });

  it('fails on the level of all ghosts, known ones included (R2.3)', () => {
    const many = [serious, critical];
    const baseline = baselineOf({ 'a.html': many.map((g) => g.id) });
    const target = result('a.html', many);
    const gate = evaluateGate([target], baseline, { ...OPEN, maxLevel: 10 });
    expect(gate.passed).toBe(false);
    expect(gate.targets[0]?.reasons).toEqual([
      `Haunting level ${String(target.report.level)} is above the limit of 10`,
    ]);
  });

  it('lists the reasons of every failing target and passes only when all pass (R2.5)', () => {
    const gate = evaluateGate([result('b.html', [critical]), result('a.html', [])], null, OPEN);
    expect(gate.passed).toBe(false);
    expect(gate.targets.map((t) => [t.name, t.passed])).toEqual([
      ['a.html', true],
      ['b.html', false],
    ]);
  });

  describe('--exact (R2.4)', () => {
    const exact: GateOptions = { failOn: 'none', maxLevel: null, exact: true };
    const baseline = baselineOf({ 'a.html': [serious.id, minor.id] });

    it('passes when the ghosts are identical to the baseline', () => {
      expect(evaluateGate([result('a.html', [minor, serious])], baseline, exact).passed).toBe(true);
    });

    it('fails on a new ghost, whatever its impact', () => {
      const newMinor = ghost('region', '.new', 'minor');
      const gate = evaluateGate([result('a.html', [serious, minor, newMinor])], baseline, exact);
      expect(gate.passed).toBe(false);
      expect(gate.targets[0]?.reasons).toEqual(['1 ghost is not in the baseline (exact mode)']);
    });

    it('fails on a fixed ghost', () => {
      const gate = evaluateGate([result('a.html', [serious])], baseline, exact);
      expect(gate.passed).toBe(false);
      expect(gate.targets[0]?.reasons).toEqual([
        '1 baseline ghost is no longer found (exact mode)',
      ]);
    });

    it('reports both when one ghost is swapped for another', () => {
      const other = ghost('list', '.other', 'moderate');
      const gate = evaluateGate([result('a.html', [serious, other])], baseline, exact);
      expect(gate.targets[0]?.reasons).toHaveLength(2);
    });
  });

  describe('a target missing from the baseline (R2.1)', () => {
    const baseline = baselineOf({ 'other.html': [serious.id] });

    it('treats every ghost as considered, so a serious one fails', () => {
      const gate = evaluateGate([result('a.html', [serious])], baseline, OPEN);
      expect(gate.passed).toBe(false);
      expect(gate.targets[0]).toMatchObject({ newIds: [serious.id], knownIds: [], fixedIds: [] });
    });

    it('passes when it has no ghosts', () => {
      expect(evaluateGate([result('a.html', [])], baseline, OPEN).passed).toBe(true);
    });

    it('fails under --exact when it has any ghost', () => {
      const exact: GateOptions = { failOn: 'none', maxLevel: null, exact: true };
      expect(evaluateGate([result('a.html', [minor])], baseline, exact).passed).toBe(false);
    });

    it('does not mistake a name on Object.prototype for an entry', () => {
      expect(evaluateGate([result('constructor', [serious])], baselineOf({}), OPEN).passed).toBe(
        false,
      );
    });
  });

  it('exitCode: 0 pass, 1 gate failed, 2 error (R1.4)', () => {
    const pass = evaluateGate([result('a.html', [])], null, OPEN);
    const fail = evaluateGate([result('a.html', [critical])], null, OPEN);
    expect(exitCode({ gate: pass })).toBe(0);
    expect(exitCode({ gate: fail })).toBe(1);
    expect(exitCode({ error: new Error('boom') })).toBe(2);
    expect(exitCode({ error: 'text' })).toBe(2);
  });
});
