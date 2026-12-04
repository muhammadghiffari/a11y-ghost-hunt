import type { Result } from '../core/types';
import { RESTRICTED_SCHEMES, RESTRICTED_STORES } from './constants';

/** How the Side panel treats a tab before it injects anything (07 design.md, "Tab and target helpers"). */
export type TabClass = 'auditable' | 'restricted' | 'file' | 'unknown';

/** A parsed URL, or null; `new URL` throws on junk, and nothing here may throw. */
function parseUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

function isRestrictedScheme(protocol: string): boolean {
  return RESTRICTED_SCHEMES.some((scheme) => scheme === protocol);
}

/**
 * Whether the URL is one of the extension stores. A trailing dot on the host and the case of the
 * path are ignored, so the check errs on the side of not injecting (U11).
 */
function isRestrictedStore(url: URL): boolean {
  const host = url.hostname.endsWith('.') ? url.hostname.slice(0, -1) : url.hostname;
  const path = url.pathname.toLowerCase();
  return RESTRICTED_STORES.some(
    (store) => host === store.host && path.startsWith(store.pathPrefix),
  );
}

/**
 * The class of a tab's URL (07-R7.1). `undefined` (the URL is not visible, U34) or a string that
 * does not parse is `unknown`: the panel tries to inject and classifies a failure afterwards.
 * A restricted scheme or a store is `restricted`, `file:` is `file`, other `http:` and `https:`
 * URLs are `auditable`, and every other scheme is `restricted` (fail closed). Never throws.
 */
export function classifyTab(url: string | undefined): TabClass {
  if (url === undefined) return 'unknown';
  const parsed = parseUrl(url);
  if (parsed === null) return 'unknown';
  const { protocol } = parsed;
  if (isRestrictedScheme(protocol)) return 'restricted';
  if (protocol === 'file:') return 'file';
  if (protocol === 'http:' || protocol === 'https:') {
    return isRestrictedStore(parsed) ? 'restricted' : 'auditable';
  }
  return 'restricted';
}

/** Whole CSS px, at least 1 and at most the largest safe integer (the Report schema's bounds). */
function wholeWidth(innerWidth: number): number {
  if (!Number.isFinite(innerWidth)) return 1;
  return Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.round(innerWidth)));
}

/**
 * How a Report names a live page (07-R5.2): origin plus path for every scheme, `file://` plus
 * path for `file:`. Search, fragment, user name and password are never part of it. The width is
 * the tab's viewport width in whole CSS px, at least 1; a width that is not finite gives 1.
 */
export function reportTarget(
  href: string,
  innerWidth: number,
): Result<{ name: string; width: number }, 'INVALID_URL'> {
  const url = parseUrl(href);
  if (url === null) return { ok: false, error: 'INVALID_URL' };
  const name = url.protocol === 'file:' ? `file://${url.pathname}` : url.origin + url.pathname;
  return { ok: true, value: { name, width: wholeWidth(innerWidth) } };
}
