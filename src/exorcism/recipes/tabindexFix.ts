import { setAttribute, type Recipe } from './recipe';

/** The HTML rules for parsing integers: leading whitespace, a sign, then digits (the rest is ignored). */
export function parseTabindex(value: string): number | null {
  const match = /^[\t\n\f\r ]*([+-]?)(\d+)/.exec(value);
  if (match === null) return null;
  const n = Number(match[2]);
  return match[1] === '-' ? -n : n;
}

/** a[href], area[href], button, input that is not hidden, select, textarea, summary (R2.4). */
export function isNativelyFocusable(el: Element): boolean {
  switch (el.localName) {
    case 'a':
    case 'area':
      return el.hasAttribute('href');
    case 'input':
      return (el.getAttribute('type') ?? '').toLowerCase() !== 'hidden';
    case 'button':
    case 'select':
    case 'textarea':
    case 'summary':
      return true;
    default:
      return false;
  }
}

/**
 * `tabindex`: a positive tabindex is removed from a natively focusable element and set to `0`
 * on any other, so the element stays reachable but in source order. A tabindex that is not
 * positive is left alone.
 */
export const tabindexFix: Recipe = {
  id: 'tabindex-fix',
  apply(el, ctx) {
    const raw = el.getAttribute('tabindex');
    const value = raw === null ? null : parseTabindex(raw);
    if (value === null || value <= 0) return [];
    return setAttribute(el, 'tabindex', isNativelyFocusable(el) ? null : '0', ctx.ghost.id);
  },
};
