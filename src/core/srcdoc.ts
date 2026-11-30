import {
  AUDIT_TIMEOUT_MS,
  AXE_TAGS,
  CSP_FIXED_DIRECTIVES,
  INJECTED_ATTRIBUTE,
  NONCE_PATTERN,
} from './constants';
import { serializeDocument } from './sanitize';

export interface SrcdocOptions {
  nonce: string;
  axeSource: string;
  runnerSource: string;
}

/** The CSP of the audited page (R2.2). `null` stands for "no script may run". */
export function buildCsp(nonce: string | null): string {
  const scriptSrc = nonce === null ? "script-src 'none'" : `script-src 'nonce-${nonce}'`;
  return ["default-src 'none'", scriptSrc, ...CSP_FIXED_DIRECTIVES].join('; ');
}

/**
 * Makes script text safe to put inside a <script> element. `</script` (any case) would end the
 * element early, and `<!--` would put the HTML parser in its script-data-escaped state, where
 * the real closing tag may be swallowed. The replacements keep a JavaScript string or regular
 * expression literal equal to what it was.
 */
export function escapeScriptText(text: string): string {
  return text.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '<\\!--');
}

/** The runner config as the text of a script. `<` is escaped so no value can close the element. */
export function buildConfigScript(nonce: string): string {
  const config = JSON.stringify({ nonce, tags: AXE_TAGS, timeoutMs: AUDIT_TIMEOUT_MS });
  return `window.__GHOST_HUNT__=${config.replaceAll('<', '\\u003c')};`;
}

/**
 * Inserts the CSP `<meta>` as the first child of `<head>` and the scripts at its end. The body is
 * never touched, so selectors computed in the frame match a parse of the same HTML (design.md,
 * "Selector drift in <head>"). With a `null` nonce the nodes are the same but inert: the CSP says
 * `script-src 'none'` and the scripts carry no nonce.
 */
function insertHeadNodes(
  doc: Document,
  nonce: string | null,
  scriptTexts: readonly string[],
): void {
  const meta = doc.createElement('meta');
  meta.setAttribute('http-equiv', 'Content-Security-Policy');
  meta.setAttribute('content', buildCsp(nonce));
  meta.setAttribute(INJECTED_ATTRIBUTE, '');
  doc.head.insertBefore(meta, doc.head.firstChild);
  for (const text of scriptTexts) {
    const script = doc.createElement('script');
    if (nonce !== null) script.setAttribute('nonce', nonce);
    script.setAttribute(INJECTED_ATTRIBUTE, '');
    script.textContent = escapeScriptText(text);
    doc.head.appendChild(script);
  }
}

/**
 * The document the frame audits, without the script text: the Sanitized HTML plus exactly the
 * nodes `buildSrcdoc` inserts into `<head>` (R2.9). A selector that axe computed in the frame
 * resolves to the same element here. Exorcism edits this document, calls `stripInjected` and
 * serializes with `serializeDocument`.
 */
export function buildAuditDocument(sanitizedHtml: string, parser: DOMParser): Document {
  return buildInjectedDocument(sanitizedHtml, parser, null, ['', '', '']);
}

/** The one place that parses and inserts, shared by `buildSrcdoc` and `buildAuditDocument`. */
function buildInjectedDocument(
  sanitizedHtml: string,
  parser: DOMParser,
  nonce: string | null,
  scriptTexts: readonly string[],
): Document {
  const doc = parser.parseFromString(sanitizedHtml, 'text/html');
  insertHeadNodes(doc, nonce, scriptTexts);
  return doc;
}

/**
 * Removes what `buildAuditDocument` inserted: the CSP meta at the start of `<head>` and the
 * marked scripts in it. Only those positions are touched, so a page that carries the marker
 * attribute on its own elements loses nothing (the Sanitizer has already removed its scripts).
 */
export function stripInjected(doc: Document): void {
  const first = doc.head.firstElementChild;
  if (first?.localName === 'meta' && first.hasAttribute(INJECTED_ATTRIBUTE)) first.remove();
  for (const child of Array.from(doc.head.children)) {
    if (child.localName === 'script' && child.hasAttribute(INJECTED_ATTRIBUTE)) child.remove();
  }
}

/**
 * Builds the document the sandboxed frame loads. Input must already be sanitized.
 * `nonce` must match NONCE_PATTERN: it ends up inside a CSP, so a programmer error that lets
 * `'` or `;` through would weaken the policy. That case throws instead of returning markup.
 */
export function buildSrcdoc(sanitizedHtml: string, opts: SrcdocOptions, parser: DOMParser): string {
  if (!NONCE_PATTERN.test(opts.nonce)) {
    throw new RangeError('buildSrcdoc: nonce must be at least 16 lowercase hex characters');
  }
  return serializeDocument(
    buildInjectedDocument(sanitizedHtml, parser, opts.nonce, [
      opts.axeSource,
      buildConfigScript(opts.nonce),
      opts.runnerSource,
    ]),
  );
}
