// Sources of the detailed guides (spec 03, Requirement 4.4): which hosts and URL shapes a source
// may have, and a scanner that finds URLs in free text. Pure: no DOM, no network.

export const SOURCE_KINDS = ['w3c-understanding', 'w3c-technique', 'apg', 'axe', 'mdn'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export interface GuideSource {
  readonly title: string;
  readonly url: string;
  readonly kind: SourceKind;
}

/** The only hosts a guide may link to. */
export const SOURCE_HOSTS: readonly string[] = Object.freeze([
  'www.w3.org',
  'dequeuniversity.com',
  'developer.mozilla.org',
]);

/** The URL shape of each kind; a source must match the pattern of its own kind. */
export const SOURCE_PATTERNS: Readonly<Record<SourceKind, RegExp>> = Object.freeze({
  'w3c-understanding': /^https:\/\/www\.w3\.org\/WAI\/WCAG22\/Understanding\/[a-z0-9-]+\.html$/,
  'w3c-technique':
    /^https:\/\/www\.w3\.org\/WAI\/WCAG22\/Techniques\/(?:html|aria|general|css|failures|client-side-script)\/(?:H|ARIA|G|C|F|SCR)\d+$/,
  apg: /^https:\/\/www\.w3\.org\/WAI\/ARIA\/apg\/(?:patterns|practices)\/[a-z0-9-]+\/$/,
  axe: /^https:\/\/dequeuniversity\.com\/rules\/axe\/\d+\.\d+\/[a-z0-9-]+$/,
  mdn: /^https:\/\/developer\.mozilla\.org\/en-US\/docs\/Web\/[A-Za-z0-9_/-]+$/,
});

/** Why a source is not acceptable, or null when it is (https, allowed host, matching kind). */
export function sourceProblem(source: GuideSource): string | null {
  let parsed: URL;
  try {
    parsed = new URL(source.url);
  } catch {
    return 'not a URL';
  }
  if (parsed.protocol !== 'https:') return 'not https';
  if (!SOURCE_HOSTS.includes(parsed.hostname)) return `host ${parsed.hostname} is not allowed`;
  if (parsed.username !== '' || parsed.password !== '' || parsed.port !== '') {
    return 'carries credentials or a port';
  }
  if (!SOURCE_PATTERNS[source.kind].test(source.url)) return `does not match kind ${source.kind}`;
  return null;
}

/**
 * Everything in free text that looks like a URL or a link target: `scheme://...`, `www.`,
 * protocol-relative `//host.tld`, and the `mailto:`, `tel:`, `data:` and `javascript:` schemes,
 * in any letter case. A match runs to the next space, quote or angle bracket.
 */
const URL_LIKE =
  /(?:\b[a-z][a-z0-9+.-]*:\/\/|\bwww\.|(?<![\w:/])\/\/(?=[a-z0-9-]+\.[a-z])|\b(?:mailto|tel|data|javascript):)[^\s"'<>`]*/gi;

export function urlsIn(text: string): string[] {
  return text.match(URL_LIKE) ?? [];
}
