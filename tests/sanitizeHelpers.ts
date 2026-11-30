import { sanitizeHtml, type SanitizeReport } from '../src/core/sanitize';

export type Sanitized = { html: string; report: SanitizeReport };

/** The sanitized page, or `null` when the input has no fixed point (NO_FIXED_POINT). */
export function sanitizedOrNull(html: string, parser: DOMParser): Sanitized | null {
  const out = sanitizeHtml(html, parser);
  return out.ok ? out.value : null;
}

/** The sanitized page; throws when there is none, for tests whose input must converge. */
export function sanitizedOrThrow(html: string, parser: DOMParser): Sanitized {
  const out = sanitizeHtml(html, parser);
  if (!out.ok) throw new Error(`${out.error.code} for ${JSON.stringify(html.slice(0, 80))}`);
  return out.value;
}
