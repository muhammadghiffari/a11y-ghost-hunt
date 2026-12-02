import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { IMPACTS } from '../../src/core/constants';
import { hauntingLevel, levelLabel, levelSentence } from '../../src/core/level';
import type { Impact } from '../../src/core/types';
import { ghostArb, ghostList } from '../arbitraries';

// The numbers of R4.1 written out, so a changed constant fails here instead of passing silently.
const WEIGHT: Record<Impact, number> = { critical: 10, serious: 6, moderate: 3, minor: 1 };
const formula = (impacts: readonly Impact[]): number =>
  Math.round(100 * (1 - 0.5 ** (impacts.reduce((w, i) => w + WEIGHT[i], 0) / 20)));
const ghosts = (impacts: readonly Impact[]): { impact: Impact }[] =>
  impacts.map((impact) => ({ impact }));

describe('hauntingLevel (R4.1, R4.2)', () => {
  it('is 0 for no ghosts and follows the formula for a few known weights', () => {
    expect(hauntingLevel([])).toBe(0);
    expect(hauntingLevel(ghosts(['minor']))).toBe(3); // W = 1
    expect(hauntingLevel(ghosts(['critical']))).toBe(29); // W = 10
    expect(hauntingLevel(ghosts(['critical', 'critical']))).toBe(50); // W = 20
    expect(hauntingLevel(ghosts(['critical', 'serious', 'moderate', 'minor']))).toBe(50); // W = 20
    expect(hauntingLevel(ghosts(['serious', 'serious', 'moderate']))).toBe(41); // W = 15
  });

  it('reaches 100 and stays there', () => {
    expect(hauntingLevel(ghosts(Array<Impact>(16).fill('critical')))).toBe(100); // W = 160
    expect(hauntingLevel(ghosts(Array<Impact>(10_000).fill('critical')))).toBe(100);
  });
});

describe('levelLabel and levelSentence (R4.3)', () => {
  const boundaries: ReadonlyArray<readonly [number, string]> = [
    [0, 'Calm'],
    [1, 'Uneasy'],
    [19, 'Uneasy'],
    [20, 'Restless'],
    [49, 'Restless'],
    [50, 'Haunted'],
    [79, 'Haunted'],
    [80, 'Cursed'],
    [100, 'Cursed'],
  ];
  for (const [level, label] of boundaries) {
    it(`labels ${String(level)} as ${label}`, () => {
      expect(levelLabel(level)).toBe(label);
    });
  }

  it('clamps values outside 0 to 100 and rounds fractions', () => {
    expect(levelLabel(-5)).toBe('Calm');
    expect(levelLabel(Number.NaN)).toBe('Calm');
    expect(levelLabel(250)).toBe('Cursed');
    expect(levelLabel(Number.POSITIVE_INFINITY)).toBe('Cursed');
    expect(levelLabel(19.4)).toBe('Uneasy');
    expect(levelLabel(19.5)).toBe('Restless');
  });

  it('puts the number, the label and the sentence together', () => {
    expect(levelSentence(62)).toBe('Haunting level 62 of 100: Haunted');
    expect(levelSentence(0)).toBe('Haunting level 0 of 100: Calm');
    expect(levelSentence(150)).toBe('Haunting level 100 of 100: Cursed');
  });
});

describe('Haunting Level: properties', () => {
  // fast-check keeps most arrays short, so long lists (W up to 4000, where the level sits at
  // 100) come from their own generator. A mutant that lost 1 point above W = 300 got through
  // with ghostList alone.
  const anyList = fc.oneof(
    ghostList,
    fc.array(fc.constantFrom(...IMPACTS), { maxLength: 400, size: 'max' }).map(ghosts),
  );

  it('Property 10: Level bounds', () => {
    // Feature: 01-audit-engine, Property 10
    // Validates: Requirements 4.1, 4.2
    fc.assert(
      fc.property(anyList, (list) => {
        const level = hauntingLevel(list);
        expect(Number.isInteger(level)).toBe(true);
        expect(level).toBeGreaterThanOrEqual(0);
        expect(level).toBeLessThanOrEqual(100);
        expect(level === 0).toBe(list.length === 0);
        expect(level).toBe(formula(list.map((g) => g.impact)));
      }),
    );
  });

  it('Property 11: Level is monotone', () => {
    // Feature: 01-audit-engine, Property 11
    // Validates: Requirements 4.2
    const extra = fc.oneof(
      ghostArb,
      fc.constantFrom(...IMPACTS).map((impact) => ({ impact })),
    );
    fc.assert(
      fc.property(anyList, extra, fc.nat({ max: 400 }), (list, more, at) => {
        const position = Math.min(at, list.length);
        const longer = [...list.slice(0, position), more, ...list.slice(position)];
        expect(hauntingLevel(longer)).toBeGreaterThanOrEqual(hauntingLevel(list));
      }),
    );
  });

  it('is monotone for every count from 0 to 400 of each impact (exhaustive)', () => {
    for (const impact of IMPACTS) {
      let previous = hauntingLevel([]);
      for (let n = 1; n <= 400; n += 1) {
        const level = hauntingLevel(ghosts(Array<Impact>(n).fill(impact)));
        expect(level, `${String(n)} x ${impact}`).toBeGreaterThanOrEqual(previous);
        previous = level;
      }
    }
  });
});
