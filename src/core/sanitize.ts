// SPIKE (spec 01 task 6.0): the smallest sanitizer that makes the pipeline run end to end.
// Task 6.2 replaces it with the specified one.
import { ALLOWED_FILE_EXTENSIONS, MAX_INPUT_BYTES, REMOVED_ELEMENTS } from './constants';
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
    eventHandler: number;
    scriptUrl: number;
    smilHref: number;
  };
  externalResources: number;
}

function isScriptUrl(value: string): boolean {
  const normalized = Array.from(value)
    .filter((c) => c.charCodeAt(0) > 0x20)
    .join('')
    .toLowerCase();
  return normalized.startsWith('javascript:') || normalized.startsWith('vbscript:');
}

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

export function sanitizeHtml(
  html: string,
  parser: DOMParser,
): { html: string; report: SanitizeReport } {
  const doc = parser.parseFromString(html, 'text/html');
  const removed = {
    script: 0,
    iframe: 0,
    object: 0,
    embed: 0,
    base: 0,
    noscript: 0,
    metaRefresh: 0,
    eventHandler: 0,
    scriptUrl: 0,
    smilHref: 0,
  };
  doc.querySelectorAll(REMOVED_ELEMENTS.join(',')).forEach((el) => {
    el.remove();
  });
  doc.querySelectorAll('meta[http-equiv]').forEach((el) => {
    if (el.getAttribute('http-equiv')?.toLowerCase() === 'refresh') el.remove();
  });
  doc.querySelectorAll('animate, set').forEach((el) => {
    const name = (el.getAttribute('attributeName') ?? '').toLowerCase();
    if (name === 'href' || name === 'xlink:href') el.remove();
  });
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) el.removeAttribute(attr.name);
      else if (isScriptUrl(attr.value)) attr.value = '#';
    }
  });
  const dt = doc.doctype ? '<!DOCTYPE html>' : '';
  return { html: dt + doc.documentElement.outerHTML, report: { removed, externalResources: 0 } };
}
