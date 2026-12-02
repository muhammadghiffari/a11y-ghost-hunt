import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SNIPPET_MAX } from '../../src/core/constants';
import {
  compareGhosts,
  flattenTarget,
  ghostId,
  mapResults,
  truncateSnippet,
} from '../../src/core/ghosts';
import type { RawNode, RawRule, RunnerPayload } from '../../src/core/types';
import { axeResults, cssSelector, ruleIdArb } from '../arbitraries';

/**
 * A real runner payload: the `source` page audited at 1280 px in Chromium with axe-core 4.14.1
 * through the e2e harness (tests/e2e/harness). It holds one low-contrast paragraph, one image
 * without alt and one paragraph on a gradient, which axe cannot decide (a Shadow).
 */
const sample = JSON.parse(
  readFileSync(new URL('../fixtures/axe-mapper-sample.json', import.meta.url), 'utf8'),
) as { source: string; width: number; payload: RunnerPayload };

function node(overrides: Partial<RawNode> = {}): RawNode {
  return { target: ['p'], html: '<p>', any: [], all: [], none: [], rect: null, ...overrides };
}

function rule(overrides: Partial<RawRule> = {}): RawRule {
  return {
    id: 'image-alt',
    tags: ['wcag2a', 'wcag111'],
    help: 'Images must have alternative text',
    helpUrl: 'https://dequeuniversity.com/rules/axe/4.14/image-alt',
    nodes: [node()],
    ...overrides,
  };
}

function payload(violations: RawRule[], incomplete: RawRule[] = []): RunnerPayload {
  return { axeVersion: '4.14.1', documentHeight: 100, violations, incomplete };
}

function nodeCount(rules: RawRule[]): number {
  return rules.reduce((sum, r) => sum + r.nodes.length, 0);
}

describe('mapResults on a real axe payload (R3.1, R3.3 to R3.6)', () => {
  const { ghosts, shadows } = mapResults(sample.payload);

  it('makes one ghost per violation node, most severe first', () => {
    expect(ghosts.map((g) => [g.id, g.impact, g.species, g.wcag])).toEqual([
      ['image-alt::img', 'critical', 'Nameless', ['1.1.1']],
      ['color-contrast::.low', 'serious', 'Faded', ['1.4.3']],
    ]);
  });

  it('keeps target, snippet, rect, help and the failure summary', () => {
    const contrast = ghosts[1];
    expect(contrast?.target).toEqual(['.low']);
    expect(contrast?.html).toBe('<p class="low">Low contrast text</p>');
    expect(contrast?.rect).toEqual({ x: 8, y: 85.875, width: 1264, height: 22 });
    expect(contrast?.help).toBe('Elements must meet minimum color contrast ratio thresholds');
    expect(contrast?.helpUrl).toMatch(/^https:\/\/dequeuniversity\.com\/rules\/axe\//);
    expect(contrast?.summary).toMatch(/^Fix any of the following:\n {2}Element has insufficient/);
  });

  it('reads the contrast data and parses "4.5:1" as 4.5', () => {
    expect(ghosts[1]?.contrast).toEqual({
      fgColor: '#999999',
      bgColor: '#ffffff',
      contrastRatio: 2.84,
      expectedContrastRatio: 4.5,
    });
    expect(ghosts[0]).not.toHaveProperty('contrast');
  });

  it('makes a Shadow, without impact, for the node axe could not decide', () => {
    expect(shadows).toEqual([
      {
        id: 'color-contrast::.grad',
        ruleId: 'color-contrast',
        species: 'Faded',
        wcag: ['1.4.3'],
        target: ['.grad'],
        html: '<p class="grad">Text on a gradient</p>',
        rect: { x: 8, y: 123.875, width: 1264, height: 22 },
        help: 'Elements must meet minimum color contrast ratio thresholds',
        helpUrl: shadows[0]?.helpUrl,
        message: "Element's background color could not be determined due to a background gradient",
      },
    ]);
  });
});

describe('mapResults examples', () => {
  it('treats a missing impact as minor, and prefers the node impact over the rule impact', () => {
    const { ghosts } = mapResults(
      payload([
        rule({ id: 'a-rule', impact: null, nodes: [node({ impact: null })] }),
        rule({ id: 'b-rule', impact: 'serious', nodes: [node({ target: ['b'] })] }),
        rule({ id: 'c-rule', impact: 'serious', nodes: [node({ impact: 'moderate' })] }),
      ]),
    );
    expect(ghosts.map((g) => [g.ruleId, g.impact])).toEqual([
      ['b-rule', 'serious'],
      ['c-rule', 'moderate'],
      ['a-rule', 'minor'],
    ]);
  });

  it('orders by impact, then rule id, then id, in code-unit order', () => {
    const { ghosts } = mapResults(
      payload([
        rule({ id: 'zeta', impact: 'minor', nodes: [node({ target: ['b'] })] }),
        rule({ id: 'Zeta', impact: 'minor', nodes: [node({ target: ['a'] })] }),
        rule({
          id: 'alpha',
          impact: 'critical',
          nodes: [node({ target: ['é'] }), node({ target: ['e'] })],
        }),
      ]),
    );
    expect(ghosts.map((g) => g.id)).toEqual(['alpha::e', 'alpha::é', 'Zeta::a', 'zeta::b']);
    expect([...ghosts].sort(compareGhosts)).toEqual(ghosts);
  });

  it('flattens a shadow DOM path with " >>> " and joins frames with " >> "', () => {
    expect(flattenTarget(['#frame', ['my-widget', 'button']])).toEqual([
      '#frame',
      'my-widget >>> button',
    ]);
    expect(ghostId('button-name', ['#frame', 'my-widget >>> button'])).toBe(
      'button-name::#frame >> my-widget >>> button',
    );
  });

  it('ignores contrast data that is missing a field or not a number', () => {
    const check = (data: unknown): RawNode =>
      node({ any: [{ id: 'color-contrast', data }], target: [JSON.stringify(data)] });
    const { ghosts } = mapResults(
      payload([
        rule({
          id: 'color-contrast',
          nodes: [
            check({ fgColor: '#777', contrastRatio: 2, expectedContrastRatio: '4.5:1' }),
            check({
              fgColor: '#777',
              bgColor: '#fff',
              contrastRatio: '2',
              expectedContrastRatio: 3,
            }),
            check({
              fgColor: '#777',
              bgColor: '#fff',
              contrastRatio: 2,
              expectedContrastRatio: 'x',
            }),
            check(null),
            check([1, 2]),
            check({ fgColor: '#777', bgColor: '#fff', contrastRatio: 2, expectedContrastRatio: 3 }),
          ],
        }),
      ]),
    );
    expect(ghosts.filter((g) => g.contrast !== undefined).map((g) => g.contrast)).toEqual([
      { fgColor: '#777', bgColor: '#fff', contrastRatio: 2, expectedContrastRatio: 3 },
    ]);
  });

  it('attaches contrast data only to color-contrast ghosts', () => {
    const data = { fgColor: '#777', bgColor: '#fff', contrastRatio: 2, expectedContrastRatio: 3 };
    const { ghosts } = mapResults(
      payload([
        rule({
          id: 'link-in-text-block',
          nodes: [node({ any: [{ id: 'color-contrast', data }] })],
        }),
      ]),
    );
    expect(ghosts[0]).not.toHaveProperty('contrast');
  });

  it('uses the failure summary as the Shadow message when no check has a message', () => {
    const { shadows } = mapResults(
      payload([], [rule({ nodes: [node({ failureSummary: 'Review this', any: [{ id: 'x' }] })] })]),
    );
    expect(shadows[0]?.message).toBe('Review this');
  });

  it('cuts the snippet at SNIPPET_MAX without splitting a surrogate pair', () => {
    expect(truncateSnippet('a'.repeat(SNIPPET_MAX))).toHaveLength(SNIPPET_MAX);
    expect(truncateSnippet('a'.repeat(SNIPPET_MAX + 5))).toHaveLength(SNIPPET_MAX);
    const ghostAtEdge = `${'a'.repeat(SNIPPET_MAX - 1)}👻!`;
    expect(truncateSnippet(ghostAtEdge)).toBe('a'.repeat(SNIPPET_MAX - 1));
  });

  it('returns empty lists for an empty payload', () => {
    expect(mapResults(payload([], []))).toEqual({ ghosts: [], shadows: [] });
  });
});

describe('ghost mapping: properties', () => {
  it('Property 5: One node, one ghost, bounded snippet', () => {
    // Feature: 01-audit-engine, Property 5
    // Validates: Requirements 3.1, 3.6
    fc.assert(
      fc.property(axeResults, (p) => {
        const { ghosts, shadows } = mapResults(p);
        expect(ghosts).toHaveLength(nodeCount(p.violations));
        expect(shadows).toHaveLength(nodeCount(p.incomplete));

        // Each node gives exactly its own ghost: the multisets of ids match.
        const idsOf = (rules: RawRule[]): string[] =>
          rules.flatMap((r) => r.nodes.map((n) => ghostId(r.id, flattenTarget(n.target)))).sort();
        expect(ghosts.map((g) => g.id).sort()).toEqual(idsOf(p.violations));
        expect(shadows.map((s) => s.id).sort()).toEqual(idsOf(p.incomplete));

        for (const item of [...ghosts, ...shadows]) {
          expect(item.html.length).toBeLessThanOrEqual(SNIPPET_MAX);
        }
        for (const shadow of shadows) expect(shadow).not.toHaveProperty('impact');
      }),
    );
  });

  it('Property 6: Ghost ids are deterministic and unique per (rule, target)', () => {
    // Feature: 01-audit-engine, Property 6
    // Validates: Requirements 3.2
    //
    // Precondition, recorded on purpose: the property holds for targets shaped like axe's
    // (at least one selector, none containing `>>`) and rule ids without `:`. design.md only
    // names "rule ids contain no ::"; the two pinned collisions below show why the target
    // condition is needed too. axe-core never writes such selectors or rule ids.
    const target = fc.array(cssSelector, { minLength: 1, maxLength: 3 });
    const pair = fc.tuple(ruleIdArb, target);
    const pairs = pair.chain(([r, t]) =>
      fc.tuple(
        fc.constant<[string, string[]]>([r, t]),
        fc.oneof(
          pair,
          fc.constant<[string, string[]]>([r, [...t]]),
          cssSelector.map((s): [string, string[]] => [r, [...t, s]]),
          cssSelector.map((s): [string, string[]] => [r, [s, ...t.slice(1)]]),
          // Frames merged into one selector, or one selector split at its combinators: a
          // frame separator that clashes with selector syntax collides here.
          fc.constantFrom('', ' ', ' > ').map((c): [string, string[]] => [r, [t.join(c)]]),
          fc.constant<[string, string[]]>([r, t.flatMap((s) => s.split(' > '))]),
          fc.constant<[string, string[]]>([r, t.flatMap((s) => s.split(' '))]),
          ruleIdArb.map((other): [string, string[]] => [other, t]),
          fc.constant<[string, string[]]>([`${r}-x`, t]),
        ),
      ),
    );
    fc.assert(
      fc.property(pairs, ([[r1, t1], [r2, t2]]) => {
        expect(ghostId(r1, t1)).toBe(ghostId(r1, [...t1]));
        const samePair = r1 === r2 && t1.length === t2.length && t1.every((s, i) => s === t2[i]);
        expect(ghostId(r1, t1) === ghostId(r2, t2)).toBe(samePair);
      }),
    );
    // Same payload, same ids, every time; and each id is built from its own rule and target.
    fc.assert(
      fc.property(axeResults, (p) => {
        const first = mapResults(p);
        const second = mapResults(structuredClone(p));
        expect(second.ghosts.map((g) => g.id)).toEqual(first.ghosts.map((g) => g.id));
        expect(second.shadows.map((s) => s.id)).toEqual(first.shadows.map((s) => s.id));
        for (const g of first.ghosts) expect(g.id).toBe(ghostId(g.ruleId, g.target));
      }),
    );
  });

  it('documents the Property 6 precondition: these inputs collide, and axe never writes them', () => {
    expect(ghostId('r', ['a >> b'])).toBe(ghostId('r', ['a', 'b']));
    expect(ghostId('a:', [':b'])).toBe(ghostId('a', ['::b']));
  });
});
