import { isViewportMeta } from '../checks';
import { setAttribute, type Recipe } from './recipe';

const BLOCKING_KEYS = ['user-scalable', 'maximum-scale'];

function declarations(content: string): string[] {
  return content
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter((part) => part !== '');
}

function isBlocking(declaration: string): boolean {
  const key = (declaration.split('=')[0] ?? '').trim().toLowerCase();
  return BLOCKING_KEYS.includes(key);
}

/**
 * The viewport `content` without `user-scalable` and `maximum-scale` (any case), the other
 * declarations in their order, joined with `, ` (R2.3). Unchanged when neither key is there.
 */
export function fixViewportContent(content: string): string {
  const parts = declarations(content);
  if (!parts.some(isBlocking)) return content;
  return parts.filter((part) => !isBlocking(part)).join(', ');
}

/** `meta-viewport`: lets people zoom again. Only touches a `<meta name="viewport">`. */
export const viewportZoom: Recipe = {
  id: 'viewport-zoom',
  apply(el, ctx) {
    const content = el.getAttribute('content');
    if (!isViewportMeta(el) || content === null) return [];
    return setAttribute(el, 'content', fixViewportContent(content), ctx.ghost.id);
  },
};
