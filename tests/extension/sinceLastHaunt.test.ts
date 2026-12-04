// Spec 07 task 15: "Since the last Haunt" (Requirement 17, Property 19).
// Validates: Requirements 17.2, 17.3
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { diffGhosts } from '../../src/core/diff';
import type { Ghost } from '../../src/core/types';
import {
  hauntMemory,
  sinceLastHaunt,
  sinceLastHauntText,
} from '../../src/extension/sinceLastHaunt';
import { targetText } from '../../src/ui/state/ledgerText';
import { ghostList, scenarioGhost } from '../arbitraries';
import { numRuns } from '../numRuns';

const PAGE = 'http://127.0.0.1:41731/page.html';
const g = (rule: string, target: string[]): Ghost => scenarioGhost(rule, target);

describe('sinceLastHaunt (07-R17)', () => {
  const a = g('image-alt', ['#a']);
  const b = g('image-alt', ['#b']);
  const c = g('color-contrast', ['iframe', '#c']);

  it('is null for the first Haunt and after a Haunt of another page', () => {
    expect(sinceLastHaunt(null, hauntMemory(PAGE, [a]))).toBeNull();
    expect(
      sinceLastHaunt(hauntMemory(PAGE, [a]), hauntMemory(`${PAGE.slice(0, -5)}2.html`, [a])),
    ).toBeNull();
  });

  it('counts the exorcised, new and remaining ghosts and lists the exorcised by rule and selector', () => {
    const since = sinceLastHaunt(
      hauntMemory(PAGE, [a, b, c]),
      hauntMemory(PAGE, [b, g('list', ['#l'])]),
    );
    expect(since).toEqual({
      exorcised: [
        { id: c.id, ruleId: 'color-contrast', selector: 'iframe >> #c' },
        { id: a.id, ruleId: 'image-alt', selector: '#a' },
      ],
      newCount: 1,
      stillCount: 1,
    });
    if (since === null) throw new Error('no since');
    expect(sinceLastHauntText(since)).toBe(
      'Since the last Haunt: 2 exorcised, 1 new, 1 still here',
    );
  });

  it('says nothing changed for the same ghosts', () => {
    const since = sinceLastHaunt(hauntMemory(PAGE, [a, b]), hauntMemory(PAGE, [b, a]));
    expect(since).toEqual({ exorcised: [], newCount: 0, stillCount: 2 });
  });

  it('remembers only ids, rules and selectors, as copies', () => {
    const target = ['#a'];
    const memory = hauntMemory(PAGE, [{ ...a, target }]);
    target.push('changed');
    expect(memory).toEqual({
      target: PAGE,
      ghosts: [{ id: a.id, ruleId: a.ruleId, target: ['#a'] }],
    });
  });
});

describe('sinceLastHaunt: properties', () => {
  it('Property 19: Since the last Haunt matches the diff of the same page', () => {
    // Feature: 07-browser-extension, Property 19
    // Validates: Requirements 17.2, 17.3
    const targets = fc.constantFrom(PAGE, `${PAGE}x`, 'file:///a.html');
    // Two lists that often share ghosts: the second takes some of the first and adds others.
    const lists = ghostList.chain((before) =>
      fc.record({
        before: fc.constant(before),
        after: fc
          .tuple(fc.subarray(before), ghostList)
          .map(([kept, added]) => [...kept, ...added.slice(0, 20)]),
      }),
    );
    fc.assert(
      fc.property(
        fc.option(targets, { nil: null }),
        targets,
        lists,
        (was, now, { before, after }) => {
          const previous = was === null ? null : hauntMemory(was, before);
          const since = sinceLastHaunt(previous, hauntMemory(now, after));
          if (previous === null || was !== now) {
            expect(since).toBeNull();
            return;
          }
          if (since === null) throw new Error('expected a comparison');
          const diff = diffGhosts(before, after);
          expect(since.exorcised.map((e) => e.id)).toEqual(diff.fixed);
          expect(since.newCount).toBe(diff.new.length);
          expect(since.stillCount).toBe(diff.remaining.length);
          // Every ghost id is counted once: before = exorcised + still, after = new + still.
          expect(since.exorcised.length + since.stillCount).toBe(
            new Set(before.map((x) => x.id)).size,
          );
          expect(since.newCount + since.stillCount).toBe(new Set(after.map((x) => x.id)).size);
          // Each exorcised ghost carries the rule and selector of a ghost the last Haunt had.
          for (const e of since.exorcised) {
            const from = before.find((x) => x.id === e.id);
            expect(from).toBeDefined();
            expect(e.ruleId).toBe(from?.ruleId);
            expect(e.selector).toBe(targetText(from?.target ?? []));
          }
          expect(sinceLastHauntText(since)).toBe(
            `Since the last Haunt: ${String(diff.fixed.length)} exorcised, ${String(diff.new.length)} new, ${String(diff.remaining.length)} still here`,
          );
        },
      ),
      { numRuns: numRuns(200) },
    );
  }, 60_000);
});
