import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../src/core/constants';
import { SPECIES_BY_RULE, speciesFor } from '../../src/core/species';
import type { Species } from '../../src/core/types';

// Validates: Requirements 3.3 (spec 01). One row per line of the table in
// .kiro/steering/axe-rules-cheatsheet.md, written out by hand so a typo in either shows up.
const CHEATSHEET: ReadonlyArray<readonly [Species, readonly string[]]> = [
  ['Faded', ['color-contrast', 'link-in-text-block']],
  ['Shackle', ['meta-viewport', 'meta-viewport-large']],
  ['Poltergeist', ['tabindex', 'scrollable-region-focusable']],
  ['Poltergeist', ['nested-interactive', 'focus-order-semantics', 'aria-hidden-focus']],
  ['Babel', ['html-has-lang']],
  ['Babel', ['html-lang-valid', 'html-xml-lang-mismatch', 'valid-lang']],
  ['Nameless', ['document-title', 'image-alt']],
  ['Nameless', ['button-name', 'link-name', 'select-name', 'label']],
  [
    'Nameless',
    ['input-image-alt', 'role-img-alt', 'svg-img-alt', 'object-alt', 'area-alt', 'frame-title'],
  ],
  ['Lost', ['heading-order', 'empty-heading', 'page-has-heading-one']],
  [
    'Lost',
    [
      'landmark-one-main',
      'landmark-unique',
      'landmark-no-duplicate-main',
      'region',
      'bypass',
      'list',
      'listitem',
      'definition-list',
      'dlitem',
    ],
  ],
  ['Imp', ['target-size']],
  ['Doppelganger', ['duplicate-id', 'duplicate-id-active', 'duplicate-id-aria']],
];

const axeRuleIds = axe.getRules().map((rule) => rule.ruleId);

describe('speciesFor (R3.3)', () => {
  for (const [species, ids] of CHEATSHEET) {
    for (const id of ids) {
      it(`${id} is ${species}`, () => {
        expect(speciesFor(id)).toBe(species);
      });
    }
  }

  it('maps every aria-*-name rule of the installed axe-core to Nameless (the cheatsheet row)', () => {
    const nameRules = axeRuleIds.filter((id) => /^aria-.+-name$/.test(id));
    expect(nameRules.length).toBeGreaterThan(0);
    for (const id of nameRules) expect(speciesFor(id), id).toBe('Nameless');
  });

  it('gives any other aria- rule the Hex species', () => {
    for (const id of [
      'aria-allowed-attr',
      'aria-required-attr',
      'aria-roles',
      'aria-valid-attr',
      'aria-valid-attr-value',
      'aria-',
      'aria-made-up-rule',
    ]) {
      expect(speciesFor(id), id).toBe('Hex');
    }
  });

  it('looks up the exact id before the aria- prefix', () => {
    expect(speciesFor('aria-hidden-focus')).toBe('Poltergeist');
    expect(speciesFor('aria-dialog-name')).toBe('Nameless');
  });

  it('gives every other id the Wisp species, including prototype names and odd case', () => {
    for (const id of [
      'autocomplete-valid',
      'video-caption',
      '',
      'constructor',
      '__proto__',
      'toString',
      'hasOwnProperty',
      'Image-Alt',
      'ARIA-roles',
      ' color-contrast',
      'color-contrast ',
    ]) {
      expect(speciesFor(id), JSON.stringify(id)).toBe('Wisp');
    }
  });

  it('only names rules that exist in the installed axe-core (catches typos in the table)', () => {
    const unknown = [...SPECIES_BY_RULE.keys()].filter((id) => !axeRuleIds.includes(id));
    expect(unknown).toEqual([]);
  });

  it('returns a member of SPECIES for every rule of the installed axe-core', () => {
    for (const id of axeRuleIds) expect(SPECIES, id).toContain(speciesFor(id));
  });
});
