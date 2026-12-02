import { readFileSync } from 'node:fs';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { GUIDANCE, guidanceFor } from '../../src/exorcism/guidance';

// Validates: Requirements 4.1, 4.2. Reads the rule column of the cheatsheet itself, so a rule
// added there without guidance fails here.
const CHEATSHEET = readFileSync(
  new URL('../../.kiro/steering/axe-rules-cheatsheet.md', import.meta.url),
  'utf8',
);

/** The first cell of every table row below the header, split into rule ids. */
function cheatsheetRuleCells(): string[] {
  return CHEATSHEET.split('\n')
    .filter((line) => line.startsWith('| ') && !line.startsWith('| axe rule id'))
    .filter((line) => !/^\|\s*-/.test(line))
    .map((line) => line.split('|')[1]?.trim() ?? '');
}

/** `aria-* (allowed-attr, required-attr, ...)` becomes aria-allowed-attr, aria-required-attr. */
function expand(cell: string): string[] {
  const prefixed = /^aria-\* \((.*)\)$/.exec(cell);
  if (prefixed?.[1] !== undefined) {
    return prefixed[1]
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part !== '...')
      .map((part) => `aria-${part}`);
  }
  return cell.split(',').map((part) => part.trim());
}

const cells = cheatsheetRuleCells();
const ids = cells.flatMap(expand);
const exactIds = ids.filter((id) => !id.includes('*') && id !== 'anything else');
const axeRuleIds = axe.getRules().map((rule) => rule.ruleId);

describe('guidance (R4.1, R4.2)', () => {
  it('reads the cheatsheet table', () => {
    expect(cells.length).toBeGreaterThanOrEqual(20);
    expect(exactIds).toContain('color-contrast');
    expect(exactIds).toContain('aria-roles');
    expect(ids).toContain('aria-*-name');
    expect(ids).toContain('anything else');
  });

  it('has an entry for every exact rule id in the cheatsheet', () => {
    expect(exactIds.filter((id) => !Object.hasOwn(GUIDANCE, id))).toEqual([]);
  });

  it('covers the aria-*-name row for every such rule of the installed axe-core', () => {
    const nameRules = axeRuleIds.filter((id) => /^aria-.+-name$/.test(id));
    expect(nameRules.length).toBeGreaterThan(0);
    expect(nameRules.filter((id) => !Object.hasOwn(GUIDANCE, id))).toEqual([]);
  });

  it('only names rules that exist in the installed axe-core (catches typos)', () => {
    expect(Object.keys(GUIDANCE).filter((id) => !axeRuleIds.includes(id))).toEqual([]);
  });

  it('every entry says why and how in full sentences', () => {
    for (const [id, entry] of Object.entries(GUIDANCE)) {
      expect(entry.why, id).toMatch(/^[A-Z].*\.$/);
      expect(entry.how, id).toMatch(/^[A-Z].*\.$/);
    }
  });

  it('returns the entry with axe help and link for a known rule', () => {
    const view = guidanceFor('image-alt', 'Images must have alternative text', 'https://x.test/r');
    expect(view.known).toBe(true);
    expect(view.why).toBe(GUIDANCE['image-alt']?.why);
    expect(view.help).toBe('Images must have alternative text');
    expect(view.helpUrl).toBe('https://x.test/r');
  });

  it('gives any other aria- rule the shared ARIA guidance (Hex in the cheatsheet)', () => {
    const view = guidanceFor('aria-made-up-rule', 'help', 'url');
    expect(view.known).toBe(true);
    expect(view.why).toBe(GUIDANCE['aria-roles']?.why);
  });

  it.each(['video-caption', 'constructor', '__proto__', 'toString', ''])(
    'falls back to axe help and helpUrl for %j',
    (id) => {
      const view = guidanceFor(id, 'Axe says this', 'https://x.test/rule');
      expect(view).toEqual({
        why: 'Axe says this',
        how: 'Open the rule page for the full explanation and how to fix it.',
        help: 'Axe says this',
        helpUrl: 'https://x.test/rule',
        known: false,
      });
    },
  );
});
