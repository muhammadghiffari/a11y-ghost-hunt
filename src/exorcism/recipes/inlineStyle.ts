import type { Change } from '../types';
import { setAttribute } from './recipe';

/** One part of a `style` attribute: a declaration, or text that is not one (kept as it was). */
export type StylePart = { property: string; value: string } | { raw: string };

/**
 * Splits a `style` attribute into its declarations in order. Semicolons inside quotes or
 * parentheses (`url("a;b.png")`) do not split; empty parts are dropped.
 */
export function parseInlineStyle(style: string): StylePart[] {
  const chunks: string[] = [];
  let current = '';
  let quote: string | null = null;
  let depth = 0;
  for (let i = 0; i < style.length; i += 1) {
    const ch = style.charAt(i);
    if (ch === '\\' && i + 1 < style.length) {
      current += ch + style.charAt(i + 1);
      i += 1;
      continue;
    }
    if (quote !== null) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1);
    } else if (ch === ';' && depth === 0) {
      chunks.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  chunks.push(current);
  return chunks
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk !== '')
    .map((chunk): StylePart => {
      const colon = chunk.indexOf(':');
      if (colon <= 0) return { raw: chunk };
      return { property: chunk.slice(0, colon).trim(), value: chunk.slice(colon + 1).trim() };
    });
}

/** `a: b; c: d`. */
export function formatInlineStyle(parts: readonly StylePart[]): string {
  return parts.map((p) => ('raw' in p ? p.raw : `${p.property}: ${p.value}`)).join('; ');
}

/** Property names compare ASCII case-insensitively, custom properties (`--x`) exactly. */
function sameProperty(a: string, b: string): boolean {
  return a.startsWith('--') || b.startsWith('--') ? a === b : a.toLowerCase() === b.toLowerCase();
}

/** The value of `prop` in a style attribute, without its importance flag, or null. */
export function inlineDeclarationValue(style: string, prop: string): string | null {
  const part = parseInlineStyle(style).find(
    (p) => 'property' in p && sameProperty(p.property, prop),
  );
  if (part === undefined || !('property' in part)) return null;
  return part.value.replace(/\s*!\s*important\s*$/i, '');
}

/**
 * Replaces `prop` in the element's inline style (at its first position; later duplicates of
 * the same property are dropped) or appends it, and returns the Change with the whole
 * attribute before and after. Other declarations keep their order and values.
 */
export function setInlineDeclaration(
  el: Element,
  prop: string,
  value: string,
  important: boolean,
  ghostId: string,
): Change[] {
  const parts = parseInlineStyle(el.getAttribute('style') ?? '');
  const declaration: StylePart = {
    property: prop,
    value: important ? `${value} !important` : value,
  };
  const first = parts.findIndex((p) => 'property' in p && sameProperty(p.property, prop));
  const next =
    first === -1
      ? [...parts, declaration]
      : parts.flatMap((p, i) => {
          if (i === first) return [declaration];
          return 'property' in p && sameProperty(p.property, prop) ? [] : [p];
        });
  return setAttribute(el, 'style', formatInlineStyle(next), ghostId);
}
