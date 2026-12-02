import type { Species } from './types';

/**
 * Species by exact axe rule id, copied from `.kiro/steering/axe-rules-cheatsheet.md` (R3.3).
 * The cheatsheet's `aria-*-name` row is written out as the exact ids axe-core 4.14.1 has, so
 * the lookup stays exact; tests/core/species.test.ts fails if a new axe version adds one.
 * A Map, not an object literal, so ids such as `constructor` never hit the prototype.
 */
export const SPECIES_BY_RULE: ReadonlyMap<string, Species> = new Map<string, Species>([
  ['color-contrast', 'Faded'],
  ['link-in-text-block', 'Faded'],
  ['meta-viewport', 'Shackle'],
  ['meta-viewport-large', 'Shackle'],
  ['tabindex', 'Poltergeist'],
  ['scrollable-region-focusable', 'Poltergeist'],
  ['nested-interactive', 'Poltergeist'],
  ['focus-order-semantics', 'Poltergeist'],
  ['aria-hidden-focus', 'Poltergeist'],
  ['html-has-lang', 'Babel'],
  ['html-lang-valid', 'Babel'],
  ['html-xml-lang-mismatch', 'Babel'],
  ['valid-lang', 'Babel'],
  ['document-title', 'Nameless'],
  ['image-alt', 'Nameless'],
  ['button-name', 'Nameless'],
  ['link-name', 'Nameless'],
  ['select-name', 'Nameless'],
  ['label', 'Nameless'],
  ['input-image-alt', 'Nameless'],
  ['role-img-alt', 'Nameless'],
  ['svg-img-alt', 'Nameless'],
  ['object-alt', 'Nameless'],
  ['area-alt', 'Nameless'],
  ['frame-title', 'Nameless'],
  ['aria-command-name', 'Nameless'],
  ['aria-dialog-name', 'Nameless'],
  ['aria-input-field-name', 'Nameless'],
  ['aria-meter-name', 'Nameless'],
  ['aria-progressbar-name', 'Nameless'],
  ['aria-tab-name', 'Nameless'],
  ['aria-toggle-field-name', 'Nameless'],
  ['aria-tooltip-name', 'Nameless'],
  ['aria-treeitem-name', 'Nameless'],
  ['heading-order', 'Lost'],
  ['empty-heading', 'Lost'],
  ['page-has-heading-one', 'Lost'],
  ['landmark-one-main', 'Lost'],
  ['landmark-unique', 'Lost'],
  ['landmark-no-duplicate-main', 'Lost'],
  ['region', 'Lost'],
  ['bypass', 'Lost'],
  ['list', 'Lost'],
  ['listitem', 'Lost'],
  ['definition-list', 'Lost'],
  ['dlitem', 'Lost'],
  ['target-size', 'Imp'],
  ['duplicate-id', 'Doppelganger'],
  ['duplicate-id-active', 'Doppelganger'],
  ['duplicate-id-aria', 'Doppelganger'],
]);

/** Exact rule id first, then any other `aria-` id is Hex, everything else is Wisp (R3.3). */
export function speciesFor(ruleId: string): Species {
  const exact = SPECIES_BY_RULE.get(ruleId);
  if (exact !== undefined) return exact;
  return ruleId.startsWith('aria-') ? 'Hex' : 'Wisp';
}
