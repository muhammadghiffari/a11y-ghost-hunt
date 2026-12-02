import type { Ghost } from '../../core/types';
import { structuralSelector } from '../select';
import type { Change, RecipeId, UserInput } from '../types';

export interface RecipeContext {
  doc: Document;
  ghost: Ghost;
  input?: UserInput;
}

/** A small, deterministic edit for one ghost. An empty array means there is nothing to do. */
export interface Recipe {
  id: RecipeId;
  apply(el: Element, ctx: RecipeContext): Change[];
}

/**
 * Sets (or with `null` removes) one attribute and returns the Change, or nothing when the
 * attribute already has that value. The Change names the element by position, so reverting it
 * finds the same element whatever attributes axe's selector relied on.
 */
export function setAttribute(
  el: Element,
  name: string,
  value: string | null,
  ghostId: string,
): Change[] {
  const before = el.getAttribute(name);
  if (before === value) return [];
  const selector = structuralSelector(el);
  if (value === null) {
    // `before` is not null here, so the attribute exists and has a position to restore.
    const position = Array.from(el.attributes).indexOf(el.getAttributeNode(name) as Attr);
    el.removeAttribute(name);
    return [{ kind: 'attr', ghostId, selector, name, before, after: null, position }];
  }
  el.setAttribute(name, value);
  return [{ kind: 'attr', ghostId, selector, name, before, after: value }];
}
