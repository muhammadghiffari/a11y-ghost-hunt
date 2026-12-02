import { INJECTED_ATTRIBUTE } from '../core/constants';
import type { Result } from '../core/types';

// Selector resolution (R1.3, R6.4). `doc` is always the audit document from
// `buildAuditDocument`, which has the same structure as the srcdoc axe ran on, so a positional
// selector points at the element axe saw, in <head> as well as in <body>.

const SHADOW_SEPARATOR = ' >>> ';
const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
/** `head` as a type selector somewhere in the selector, for example `head > meta:nth-child(3)`. */
const MENTIONS_HEAD = /(^|[\s>+~,(])head(?![\w-])/i;

/** Every match, or null when the selector cannot be parsed. */
function queryAll(doc: Document, selector: string): Element[] | null {
  try {
    return Array.from(doc.querySelectorAll(selector));
  } catch {
    return null;
  }
}

function isInjected(el: Element): boolean {
  return el.hasAttribute(INJECTED_ATTRIBUTE);
}

function elements(n: number): string {
  return `${String(n)} ${n === 1 ? 'element' : 'elements'}`;
}

/**
 * For a selector whose match lies inside `<head>`: the reason it may not be edited when it
 * matches nothing there, several elements, or a node the audit inserted; otherwise null.
 * Unique positional head selectors are allowed, because the audit document has the srcdoc's
 * head positions.
 */
export function headSelectorProblem(doc: Document, selector: string): string | null {
  const matches = queryAll(doc, selector);
  if (matches === null) return null;
  const inHead = matches.filter((el) => doc.head.contains(el));
  if (inHead.length === 0) {
    return matches.length === 0 && MENTIONS_HEAD.test(selector)
      ? 'The selector matches nothing in <head>, so no automatic edit.'
      : null;
  }
  if (matches.length > 1) {
    return `The selector matches ${elements(matches.length)}, ${String(inHead.length)} of them in <head>, so no automatic edit.`;
  }
  const [only] = inHead;
  if (only !== undefined && isInjected(only)) {
    return 'The selector points at a node the audit added to <head>, not at the page, so no automatic edit.';
  }
  return null;
}

/**
 * The one element a ghost's target names, or the reason there is none: the target must be a
 * single selector string that parses and matches exactly one element of the audit document,
 * that element must not be a node the audit inserted, and a head selector must be unique.
 */
export function resolveTarget(doc: Document, target: readonly string[]): Result<Element, string> {
  const fail = (error: string): Result<Element, string> => ({ ok: false, error });
  if (target.length === 0)
    return fail('axe gave no selector for this element, so no automatic edit.');
  if (target.length > 1) return fail('The element is inside a frame, so no automatic edit.');
  const [selector] = target;
  if (selector === undefined || selector.trim() === '') {
    return fail('axe gave no selector for this element, so no automatic edit.');
  }
  if (selector.includes(SHADOW_SEPARATOR)) {
    return fail('The element is inside a shadow root, so no automatic edit.');
  }
  const matches = queryAll(doc, selector);
  if (matches === null) return fail('The selector could not be read, so no automatic edit.');
  const head = headSelectorProblem(doc, selector);
  if (head !== null) return fail(head);
  if (matches.length !== 1) {
    return fail(
      matches.length === 0
        ? 'The selector matches no element, so no automatic edit.'
        : `The selector matches ${elements(matches.length)}, so no automatic edit.`,
    );
  }
  const [el] = matches;
  if (el === undefined) return fail('The selector matches no element, so no automatic edit.');
  if (isInjected(el)) {
    return fail(
      'The selector points at a node the audit added, not at the page, so no automatic edit.',
    );
  }
  return { ok: true, value: el };
}

/** The element when `resolveTarget` finds exactly one, else null (design.md `resolveSingle`). */
export function resolveSingle(doc: Document, target: readonly string[]): Element | null {
  const out = resolveTarget(doc, target);
  return out.ok ? out.value : null;
}

/**
 * A selector that names `el` by position only (`:root > body:nth-child(2) > ...`). Recipes
 * change attributes, never structure, so this resolves to the same element before and after
 * an edit, even when axe's own selector used the attribute that was changed (for example
 * `meta[content="user-scalable=no"]`). Change records carry it, so a revert is exact.
 */
export function structuralSelector(el: Element): string {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node !== null && node.parentElement !== null) {
    const index = Array.from(node.parentElement.children).indexOf(node) + 1;
    // Only plain HTML names are written out; SVG and MathML names are case-sensitive in
    // selectors and odd parser-made names would need escaping, so they become `*`.
    const name =
      node.namespaceURI === HTML_NAMESPACE && /^[a-z][a-z0-9-]*$/.test(node.localName)
        ? node.localName
        : '*';
    parts.unshift(`${name}:nth-child(${String(index)})`);
    node = node.parentElement;
  }
  return [':root', ...parts].join(' > ');
}
