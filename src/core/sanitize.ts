import {
  ALLOWED_FILE_EXTENSIONS,
  EXTERNAL_RESOURCE_SELECTOR,
  LINK_REL_ALLOWED,
  LINK_REL_REQUIRED_ONE_OF,
  LOCAL_URL_PREFIXES,
  MAX_INPUT_BYTES,
  MAX_SANITIZE_PASSES,
  NEUTRAL_URL,
  REMOVED_ELEMENTS,
  SCRIPT_URL_SCHEMES,
  SMIL_ELEMENTS,
  SMIL_URL_ATTRIBUTE_NAMES,
  URL_ATTRIBUTES,
} from './constants';
import type { Result } from './types';

export interface SanitizeReport {
  removed: {
    script: number;
    iframe: number;
    object: number;
    embed: number;
    base: number;
    noscript: number;
    metaRefresh: number;
    link: number;
    eventHandler: number;
    scriptUrl: number;
    smilHref: number;
  };
  externalResources: number;
}

/**
 * `NO_FIXED_POINT`: after `MAX_SANITIZE_PASSES` rounds the output still parsed to something
 * different (for example `<plaintext>`, which swallows the markup written after it). The page
 * the browser would parse is then not the page that was cleaned, so nothing is returned to audit.
 */
export interface SanitizeError {
  code: 'NO_FIXED_POINT';
  message: string;
}

export const NO_FIXED_POINT_MESSAGE = 'This page cannot be audited safely.';

export interface InputError {
  code: 'EMPTY' | 'TOO_LARGE' | 'NOT_HTML_FILE';
  message: string;
}

/** R1.1 and R1.2. Returns the text unchanged when it may be audited. */
export function validateInput(input: {
  text: string;
  fileName?: string;
}): Result<string, InputError> {
  if (input.fileName !== undefined) {
    const name = input.fileName.toLowerCase();
    if (!ALLOWED_FILE_EXTENSIONS.some((ext) => name.endsWith(ext))) {
      return {
        ok: false,
        error: { code: 'NOT_HTML_FILE', message: 'Upload an .html or .htm file.' },
      };
    }
  }
  if (input.text.trim() === '') {
    return { ok: false, error: { code: 'EMPTY', message: 'Nothing to haunt: the page is empty.' } };
  }
  const bytes = new TextEncoder().encode(input.text).length;
  if (bytes > MAX_INPUT_BYTES) {
    const kb = Math.ceil(bytes / 1024);
    const limitKb = MAX_INPUT_BYTES / 1024;
    return {
      ok: false,
      error: {
        code: 'TOO_LARGE',
        message: `This page is ${String(kb)} KB; the limit is ${String(limitKb)} KB.`,
      },
    };
  }
  return { ok: true, value: input.text };
}

function emptyRemoved(): SanitizeReport['removed'] {
  return {
    script: 0,
    iframe: 0,
    object: 0,
    embed: 0,
    base: 0,
    noscript: 0,
    metaRefresh: 0,
    link: 0,
    eventHandler: 0,
    scriptUrl: 0,
    smilHref: 0,
  };
}

type RemovedElementName = (typeof REMOVED_ELEMENTS)[number];

function isRemovedElementName(name: string): name is RemovedElementName {
  return (REMOVED_ELEMENTS as readonly string[]).includes(name);
}

/** R1.4: drop every character U+0000 to U+0020, lowercase, then look for a script scheme. */
function isScriptUrl(value: string): boolean {
  const normalized = Array.from(value)
    .filter((c) => c.charCodeAt(0) > 0x20)
    .join('')
    .toLowerCase();
  return SCRIPT_URL_SCHEMES.some((scheme) => normalized.startsWith(scheme));
}

/** Case-insensitive attribute lookup: SVG keeps `attributeName`, HTML elements lowercase it. */
function attributeIgnoringCase(el: Element, lowerName: string): string | null {
  for (const attr of Array.from(el.attributes)) {
    if (attr.name.toLowerCase() === lowerName) return attr.value;
  }
  return null;
}

/**
 * R1.9. The value is trimmed because Chromium strips leading and trailing HTML whitespace
 * before it resolves a SMIL attribute name, so `attributeName=" href"` still targets href.
 */
function isSmilHrefAnimation(name: string, el: Element): boolean {
  if (!(SMIL_ELEMENTS as readonly string[]).includes(name)) return false;
  const target = attributeIgnoringCase(el, 'attributename');
  return (
    target !== null &&
    (SMIL_URL_ATTRIBUTE_NAMES as readonly string[]).includes(target.trim().toLowerCase())
  );
}

function isMetaRefresh(name: string, el: Element): boolean {
  return name === 'meta' && attributeIgnoringCase(el, 'http-equiv')?.toLowerCase() === 'refresh';
}

/** True for a `<link>` whose `rel` is not stylesheet or icon (see LINK_REL_ALLOWED). */
function isDisallowedLink(name: string, el: Element): boolean {
  if (name !== 'link') return false;
  const tokens = (attributeIgnoringCase(el, 'rel') ?? '')
    .toLowerCase()
    .split(/[\t\n\f\r ]+/)
    .filter((token) => token !== '');
  const allowed = tokens.every((token) => (LINK_REL_ALLOWED as readonly string[]).includes(token));
  const hasRequired = tokens.some((token) =>
    (LINK_REL_REQUIRED_ONE_OF as readonly string[]).includes(token),
  );
  return !(allowed && hasRequired);
}

function isExternalResource(el: Element): boolean {
  if (!el.matches(EXTERNAL_RESOURCE_SELECTOR)) return false;
  const url = (el.localName === 'link' ? el.getAttribute('href') : el.getAttribute('src')) ?? '';
  const normalized = url.trim().toLowerCase();
  return !LOCAL_URL_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

/** One parse, one top-down clean (a removed element's descendants are not counted again), one serialize. */
function sanitizePass(
  html: string,
  parser: DOMParser,
): { html: string; removed: SanitizeReport['removed']; externalResources: number } {
  const doc = parser.parseFromString(html, 'text/html');
  const removed = emptyRemoved();
  let externalResources = 0;

  const cleanAttributes = (el: Element): void => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttributeNode(attr);
        removed.eventHandler += 1;
      } else if ((URL_ATTRIBUTES as readonly string[]).includes(name) && isScriptUrl(attr.value)) {
        attr.value = NEUTRAL_URL;
        removed.scriptUrl += 1;
      }
    }
  };

  const walk = (parent: ParentNode, insideTemplate: boolean): void => {
    for (const el of Array.from(parent.children)) {
      const name = el.localName.toLowerCase();
      if (isRemovedElementName(name)) {
        removed[name] += 1;
        el.remove();
        continue;
      }
      if (isMetaRefresh(name, el)) {
        removed.metaRefresh += 1;
        el.remove();
        continue;
      }
      if (isDisallowedLink(name, el)) {
        removed.link += 1;
        el.remove();
        continue;
      }
      if (isSmilHrefAnimation(name, el)) {
        removed.smilHref += 1;
        el.remove();
        continue;
      }
      cleanAttributes(el);
      if (!insideTemplate && isExternalResource(el)) externalResources += 1;
      if (name === 'template' && 'content' in el) {
        // A parser with declarative shadow DOM turns this content into a live shadow root.
        walk((el as HTMLTemplateElement).content, true);
      }
      walk(el, insideTemplate);
    }
  };
  walk(doc, false);

  return { html: serializeDocument(doc), removed, externalResources };
}

/**
 * Parses with an inert DOMParser, removes active content and serializes (requirements 1.3 to
 * 1.9). The pass repeats until the output parses back to itself. The serializer does not
 * escape every character the parser rewrites (a carriage return from `&#13;` becomes a line
 * feed on the next parse), so a single pass is not idempotent (R1.6) and the page the browser
 * parses is not necessarily the document that was cleaned. Counts add up over passes, except
 * `externalResources`, which describes the final output.
 *
 * Fails closed: `ok: true` is returned only from the pass that reproduced its own input, so
 * every returned `html` is a fixed point. When `MAX_SANITIZE_PASSES` rounds end without one,
 * the result is `NO_FIXED_POINT` and the caller must not audit or render anything.
 */
export function sanitizeHtml(
  html: string,
  parser: DOMParser,
): Result<{ html: string; report: SanitizeReport }, SanitizeError> {
  const removed = emptyRemoved();
  let current = html;
  for (let pass = 0; pass < MAX_SANITIZE_PASSES; pass += 1) {
    const result = sanitizePass(current, parser);
    for (const key of Object.keys(removed) as Array<keyof SanitizeReport['removed']>) {
      removed[key] += result.removed[key];
    }
    if (result.html === current) {
      return {
        ok: true,
        value: { html: current, report: { removed, externalResources: result.externalResources } },
      };
    }
    current = result.html;
  }
  return { ok: false, error: { code: 'NO_FIXED_POINT', message: NO_FIXED_POINT_MESSAGE } };
}

function quoteDoctypeId(id: string): string {
  return id.includes('"') ? `'${id}'` : `"${id}"`;
}

function serializeDoctype(doctype: DocumentType): string {
  let out = `<!DOCTYPE ${doctype.name}`;
  if (doctype.publicId !== '') {
    out += ` PUBLIC ${quoteDoctypeId(doctype.publicId)}`;
    if (doctype.systemId !== '') out += ` ${quoteDoctypeId(doctype.systemId)}`;
  } else if (doctype.systemId !== '') {
    out += ` SYSTEM ${quoteDoctypeId(doctype.systemId)}`;
  }
  return `${out}>`;
}

/**
 * The one serializer for every document the engine produces: the doctype (only if the parsed
 * document has one, with its public and system ids so the rendering mode survives) followed
 * by `documentElement.outerHTML`.
 */
export function serializeDocument(doc: Document): string {
  const doctype = doc.doctype ? serializeDoctype(doc.doctype) : '';
  return doctype + doc.documentElement.outerHTML;
}
