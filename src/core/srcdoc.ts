// SPIKE (spec 01 task 6.0): smallest srcdoc builder. Tasks 7.1 and 7.5 replace it.
import { CSP_FIXED_DIRECTIVES, INJECTED_ATTRIBUTE } from './constants';

export interface SrcdocOptions {
  nonce: string;
  axeSource: string;
  runnerSource: string;
}

export function buildSrcdoc(sanitizedHtml: string, opts: SrcdocOptions, parser: DOMParser): string {
  const doc = parser.parseFromString(sanitizedHtml, 'text/html');
  const meta = doc.createElement('meta');
  meta.setAttribute('http-equiv', 'Content-Security-Policy');
  meta.setAttribute(
    'content',
    [`default-src 'none'`, `script-src 'nonce-${opts.nonce}'`, ...CSP_FIXED_DIRECTIVES].join('; '),
  );
  meta.setAttribute(INJECTED_ATTRIBUTE, '');
  doc.head.insertBefore(meta, doc.head.firstChild);
  const config = `window.__GHOST_HUNT__=${JSON.stringify({
    nonce: opts.nonce,
    tags: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
  }).replaceAll('<', '\\u003c')};`;
  for (const text of [opts.axeSource, config, opts.runnerSource]) {
    const script = doc.createElement('script');
    script.setAttribute('nonce', opts.nonce);
    script.setAttribute(INJECTED_ATTRIBUTE, '');
    script.textContent = text.replaceAll('</script', '<\\/script');
    doc.head.appendChild(script);
  }
  return (doc.doctype ? '<!DOCTYPE html>' : '') + doc.documentElement.outerHTML;
}
