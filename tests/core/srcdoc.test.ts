// @vitest-environment jsdom
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { AXE_TAGS, INJECTED_ATTRIBUTE } from '../../src/core/constants';
import { serializeDocument } from '../../src/core/sanitize';
import { sanitizedOrNull } from '../sanitizeHelpers';
import { htmlWithInjections } from '../arbitraries';
import { numRuns } from '../numRuns';
import {
  buildAuditDocument,
  buildCsp,
  buildSrcdoc,
  escapeScriptText,
  stripInjected,
} from '../../src/core/srcdoc';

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

describe('buildAuditDocument and stripInjected (R2.9)', () => {
  const head =
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="description" content="d"><title>T</title></head>';
  const page = `<!DOCTYPE html><html lang="en">${head}<body><p>hi</p></body></html>`;

  it('resolves a positional head selector to the same element as the frame does', () => {
    const selector = 'head > meta:nth-child(3)';
    const inFrame = parser
      .parseFromString(
        buildSrcdoc(page, { nonce: NONCE, axeSource: '', runnerSource: '' }, parser),
        'text/html',
      )
      .querySelector(selector);
    const inAudit = buildAuditDocument(page, parser).querySelector(selector);
    const inPlainParse = parser.parseFromString(page, 'text/html').querySelector(selector);
    expect(inAudit?.getAttribute('name')).toBe('viewport');
    expect(inFrame?.getAttribute('name')).toBe('viewport');
    // The drift this exists for: a plain parse points the same selector at a different element.
    expect(inPlainParse?.getAttribute('name')).toBe('description');
  });

  it('has the same head tags in the same order as the srcdoc', () => {
    const tags = (doc: Document): string[] =>
      Array.from(doc.head.children).map((el) => el.localName);
    const frame = parser.parseFromString(
      buildSrcdoc(page, { nonce: NONCE, axeSource: 'a', runnerSource: 'b' }, parser),
      'text/html',
    );
    expect(tags(buildAuditDocument(page, parser))).toEqual(tags(frame));
  });

  it('strips back to the input byte for byte', () => {
    const doc = buildAuditDocument(page, parser);
    stripInjected(doc);
    expect(serializeDocument(doc)).toBe(page);
  });

  it('removes only what was inserted, even when the page uses the marker attribute itself', () => {
    const own = `<!DOCTYPE html><html><head><meta ${INJECTED_ATTRIBUTE}="" name="mine"><title>T</title></head><body><div ${INJECTED_ATTRIBUTE}="">keep</div></body></html>`;
    const doc = buildAuditDocument(own, parser);
    stripInjected(doc);
    expect(serializeDocument(doc)).toBe(own);
  });

  it('is a no-op on a document that was never built by buildAuditDocument', () => {
    const doc = parser.parseFromString(page, 'text/html');
    stripInjected(doc);
    expect(serializeDocument(doc)).toBe(page);
  });
});

describe('escapeScriptText', () => {
  it('rewrites </script in any case and <!--, and nothing else', () => {
    expect(escapeScriptText('a</script>b</ScRiPt>c<!--d<e>f')).toBe(
      'a<\\/script>b<\\/ScRiPt>c<\\!--d<e>f',
    );
  });
});

const scriptText = fc.oneof(
  fc.string({ maxLength: 40 }),
  fc
    .array(
      fc.constantFrom(
        '</script>',
        '</SCRIPT',
        '</ScRiPt >',
        '<!--',
        '<script>',
        '<!--<script>',
        '<\\/script>',
        '\n',
        'var a = "x";',
        '`${1}`',
        '日本語 👻',
        '-->',
        '</',
        '<',
      ),
      { maxLength: 8 },
    )
    .map((parts) => parts.join('')),
);

const nonceArb = fc.stringMatching(/^[0-9a-f]{16,40}$/);

describe('buildSrcdoc: properties', () => {
  it('Property 4: srcdoc leaves the body alone and puts scripts last in the head', () => {
    // Feature: 01-audit-engine, Property 4
    // Validates: Requirements 2.1, 2.2
    fc.assert(
      fc.property(
        htmlWithInjections,
        nonceArb,
        scriptText,
        scriptText,
        (html, nonce, axe, runner) => {
          const result = sanitizedOrNull(html, parser);
          fc.pre(result !== null);
          if (result === null) return;
          const sanitized = result.html;
          const original = parser.parseFromString(sanitized, 'text/html');
          const srcdoc = buildSrcdoc(
            sanitized,
            { nonce, axeSource: axe, runnerSource: runner },
            parser,
          );
          const doc = parser.parseFromString(srcdoc, 'text/html');

          // The body is byte for byte what it was.
          expect(doc.body.innerHTML).toBe(original.body.innerHTML);

          // CSP meta first, then every original head child in order, then exactly our three scripts.
          const head = Array.from(doc.head.children);
          const originalHead = Array.from(original.head.children);
          expect(head).toHaveLength(originalHead.length + 4);
          expect(head[0]?.localName).toBe('meta');
          expect(head[0]?.getAttribute('http-equiv')).toBe('Content-Security-Policy');
          expect(head[0]?.getAttribute('content')).toBe(buildCsp(nonce));
          expect(head.slice(1, 1 + originalHead.length).map((el) => el.outerHTML)).toEqual(
            originalHead.map((el) => el.outerHTML),
          );
          const scripts = head.slice(-3);
          expect(scripts.map((el) => el.localName)).toEqual(['script', 'script', 'script']);
          for (const script of scripts) expect(script.getAttribute('nonce')).toBe(nonce);
          // No script anywhere else (the sanitizer removed the page's own).
          expect(doc.querySelectorAll('script')).toHaveLength(3);

          // Script text survives: only </script (any case) and <!-- were rewritten.
          const escape = (t: string): string =>
            t.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '<\\!--');
          expect(scripts[0]?.textContent).toBe(escape(axe));
          expect(scripts[2]?.textContent).toBe(escape(runner));
        },
      ),
      { numRuns: numRuns(1000) },
    );
  }, 60_000);

  it('Property 17: The audited document matches the srcdoc and strips back to the input', () => {
    // Feature: 01-audit-engine, Property 17
    // Validates: Requirements 2.9
    /** Same tag and same position among siblings, all the way down (template content included). */
    const sameShape = (a: Element, b: Element, path: string): string | null => {
      if (a.localName !== b.localName) return `${path}: <${a.localName}> vs <${b.localName}>`;
      const pairs: Array<[ParentNode, ParentNode]> = [[a, b]];
      if (a.localName === 'template' && 'content' in a && 'content' in b) {
        pairs.push([(a as HTMLTemplateElement).content, (b as HTMLTemplateElement).content]);
      }
      for (const [left, right] of pairs) {
        if (left.children.length !== right.children.length) {
          return `${path}: ${String(left.children.length)} vs ${String(right.children.length)} children`;
        }
        for (let i = 0; i < left.children.length; i += 1) {
          const l = left.children[i] as Element;
          const r = right.children[i] as Element;
          const problem = sameShape(l, r, `${path} > ${l.localName}[${String(i)}]`);
          if (problem !== null) return problem;
        }
      }
      return null;
    };

    fc.assert(
      fc.property(htmlWithInjections, nonceArb, (html, nonce) => {
        const result = sanitizedOrNull(html, parser);
        fc.pre(result !== null);
        if (result === null) return;
        const sanitized = result.html;
        const audit = buildAuditDocument(sanitized, parser);
        const frame = parser.parseFromString(
          buildSrcdoc(sanitized, { nonce, axeSource: 'a', runnerSource: 'b' }, parser),
          'text/html',
        );
        expect(sameShape(audit.documentElement, frame.documentElement, 'html')).toBeNull();

        stripInjected(audit);
        expect(serializeDocument(audit)).toBe(sanitized);
      }),
      { numRuns: numRuns(1000) },
    );
  }, 60_000);
});
