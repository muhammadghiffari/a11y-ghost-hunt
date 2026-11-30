// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { AXE_TAGS, INJECTED_ATTRIBUTE } from '../../src/core/constants';
import { buildCsp, buildSrcdoc, escapeScriptText } from '../../src/core/srcdoc';

const NONCE = '0123456789abcdef0123456789abcdef';
const parser = new DOMParser();

function build(html: string, axeSource = 'AXE', runnerSource = 'RUNNER'): Document {
  return parser.parseFromString(
    buildSrcdoc(html, { nonce: NONCE, axeSource, runnerSource }, parser),
    'text/html',
  );
}

describe('buildCsp (R2.2)', () => {
  it('is the specified policy with the nonce in script-src', () => {
    expect(buildCsp(NONCE)).toBe(
      `default-src 'none'; script-src 'nonce-${NONCE}'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'`,
    );
  });
});

describe('buildSrcdoc', () => {
  const page =
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>T</title></head><body><p>hi</p></body></html>';

  it('puts the CSP meta first in head and three nonce-carrying scripts last', () => {
    const doc = build(page);
    const head = Array.from(doc.head.children);
    expect(head.map((el) => el.localName)).toEqual([
      'meta',
      'meta',
      'title',
      'script',
      'script',
      'script',
    ]);
    expect(head[0]?.getAttribute('http-equiv')).toBe('Content-Security-Policy');
    expect(head[0]?.getAttribute('content')).toBe(buildCsp(NONCE));
    for (const script of head.slice(3)) {
      expect(script.getAttribute('nonce')).toBe(NONCE);
      expect(script.hasAttribute(INJECTED_ATTRIBUTE)).toBe(true);
    }
  });

  it('leaves the body and the doctype exactly as they were', () => {
    const out = buildSrcdoc(page, { nonce: NONCE, axeSource: 'a', runnerSource: 'b' }, parser);
    expect(out.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(out).toContain('<body><p>hi</p></body>');
  });

  it('does not add a doctype when the page has none', () => {
    const out = buildSrcdoc(
      '<p>x</p>',
      { nonce: NONCE, axeSource: 'a', runnerSource: 'b' },
      parser,
    );
    expect(out.startsWith('<html>')).toBe(true);
  });

  it('writes the config script with the nonce, the axe tags and the timeout', () => {
    const scripts = Array.from(build(page).head.querySelectorAll('script'));
    expect(scripts[0]?.textContent).toBe('AXE');
    expect(scripts[2]?.textContent).toBe('RUNNER');
    const config = scripts[1]?.textContent ?? '';
    expect(config.startsWith('window.__GHOST_HUNT__=')).toBe(true);
    const json = JSON.parse(config.slice('window.__GHOST_HUNT__='.length, -1)) as Record<
      string,
      unknown
    >;
    expect(json).toEqual({ nonce: NONCE, tags: [...AXE_TAGS], timeoutMs: 10_000 });
  });

  it('keeps a script text that contains a closing script tag inside its script element', () => {
    const doc = build(
      page,
      'var a="</script><img src=x onerror=1>"; var b=/<\\/script/;',
      'x</SCRIPT >y<!--<script>',
    );
    expect(doc.head.querySelectorAll('script')).toHaveLength(3);
    expect(doc.body.querySelectorAll('img')).toHaveLength(0);
    const [axe, , runner] = Array.from(doc.head.querySelectorAll('script'));
    expect(axe?.textContent).toBe('var a="<\\/script><img src=x onerror=1>"; var b=/<\\/script/;');
    expect(runner?.textContent).toBe('x<\\/SCRIPT >y<\\!--<script>');
  });

  it('rejects a nonce that could change the policy', () => {
    for (const nonce of ["abc'; script-src *", 'short', 'ABCDEF0123456789abcdef', '']) {
      expect(() => buildSrcdoc(page, { nonce, axeSource: '', runnerSource: '' }, parser)).toThrow(
        RangeError,
      );
    }
  });
});

describe('escapeScriptText', () => {
  it('rewrites </script in any case and <!--, and nothing else', () => {
    expect(escapeScriptText('a</script>b</ScRiPt>c<!--d<e>f')).toBe(
      'a<\\/script>b<\\/ScRiPt>c<\\!--d<e>f',
    );
  });
});
