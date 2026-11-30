// @vitest-environment jsdom
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_INPUT_BYTES, MAX_SANITIZE_PASSES } from '../../src/core/constants';
import { htmlWithInjections } from '../arbitraries';
import { numRuns } from '../numRuns';
import { sanitizedOrNull, sanitizedOrThrow } from '../sanitizeHelpers';
import {
  sanitizeHtml,
  serializeDocument,
  validateInput,
  type SanitizeReport,
} from '../../src/core/sanitize';

describe('validateInput', () => {
  it('accepts ordinary pasted text and returns it unchanged', () => {
    const text = '<p>hello</p>';
    expect(validateInput({ text })).toEqual({ ok: true, value: text });
  });

  it.each(['', ' ', '\n\t  \r\n', '\u00a0\u2003'])(
    'rejects empty or whitespace-only text %j',
    (text) => {
      const result = validateInput({ text });
      expect(result).toMatchObject({ ok: false, error: { code: 'EMPTY' } });
    },
  );

  it('accepts exactly MAX_INPUT_BYTES bytes and rejects one byte more', () => {
    const atLimit = 'a'.repeat(MAX_INPUT_BYTES);
    expect(validateInput({ text: atLimit }).ok).toBe(true);
    const over = validateInput({ text: atLimit + 'a' });
    expect(over).toEqual({
      ok: false,
      error: { code: 'TOO_LARGE', message: 'This page is 513 KB; the limit is 512 KB.' },
    });
  });

  it('measures bytes, not characters', () => {
    // 'é' is 2 bytes in UTF-8, so this is 512 KB + 2 bytes while holding fewer than 512 K characters.
    const text = 'é'.repeat(MAX_INPUT_BYTES / 2 + 1);
    expect(text.length).toBeLessThan(MAX_INPUT_BYTES);
    expect(validateInput({ text })).toMatchObject({ ok: false, error: { code: 'TOO_LARGE' } });
  });

  it.each(['page.html', 'page.htm', 'PAGE.HTML', 'My Page.Htm', 'a.b.html'])(
    'accepts the file name %s',
    (fileName) => {
      expect(validateInput({ text: '<p>x</p>', fileName }).ok).toBe(true);
    },
  );

  it.each(['page.txt', 'page', 'page.html.txt', 'html', 'page.xhtml', ''])(
    'rejects the file name %j',
    (fileName) => {
      expect(validateInput({ text: '<p>x</p>', fileName })).toEqual({
        ok: false,
        error: { code: 'NOT_HTML_FILE', message: 'Upload an .html or .htm file.' },
      });
    },
  );

  it('names the file-type reason before the other reasons', () => {
    expect(validateInput({ text: '', fileName: 'notes.txt' })).toMatchObject({
      ok: false,
      error: { code: 'NOT_HTML_FILE' },
    });
  });

  it('accepts pasted text that has no file name', () => {
    expect(validateInput({ text: '<p>x</p>' }).ok).toBe(true);
  });
});

function run(html: string): { html: string; report: SanitizeReport; doc: Document } {
  const parser = new DOMParser();
  const out = sanitizedOrThrow(html, parser);
  return { ...out, doc: parser.parseFromString(out.html, 'text/html') };
}

function removedCounts(report: SanitizeReport): Partial<SanitizeReport['removed']> {
  return Object.fromEntries(Object.entries(report.removed).filter(([, n]) => n > 0));
}

describe('sanitizeHtml: removed elements (R1.3)', () => {
  it('removes script, object, embed, base, noscript and counts each kind', () => {
    const { doc, report } = run(
      '<head><base href="https://x.test/"><script>1</script></head><body><noscript><p>n</p></noscript><object data="a"></object><embed src="b"><script src="c"></script><p>kept</p></body>',
    );
    expect(doc.querySelector('script, object, embed, base, noscript')).toBeNull();
    expect(doc.body.textContent).toBe('kept');
    expect(removedCounts(report)).toEqual({ script: 2, base: 1, noscript: 1, object: 1, embed: 1 });
  });

  it('removes an iframe and does not keep its text content as markup', () => {
    const { html, report } = run(
      '<p>a</p><iframe src="https://evil.test/x">fallback</iframe><p>b</p>',
    );
    expect(html).not.toContain('iframe');
    expect(report.removed.iframe).toBe(1);
  });

  it('removes svg script elements', () => {
    const { doc, report } = run('<svg><script>alert(1)</script><circle r="1"></circle></svg>');
    expect(doc.querySelector('script')).toBeNull();
    expect(doc.querySelector('circle')).not.toBeNull();
    expect(report.removed.script).toBe(1);
  });

  it('counts an element nested in a removed element once, under the outer one', () => {
    const { report } = run('<object><script>x</script><embed src="e"></object>');
    expect(removedCounts(report)).toEqual({ object: 1 });
  });

  it('removes meta refresh in any case and keeps other meta elements', () => {
    const { doc, report } = run(
      '<head><meta http-equiv="Refresh" content="0;url=https://x.test"><meta HTTP-EQUIV="REFRESH" content="5"><meta http-equiv="content-type" content="text/html"><meta name="viewport" content="width=device-width"></head>',
    );
    expect(doc.querySelectorAll('meta')).toHaveLength(2);
    expect(report.removed.metaRefresh).toBe(2);
  });
});

describe('sanitizeHtml: event handler attributes (R1.3)', () => {
  it('removes every attribute that starts with on, in any case, and nothing else', () => {
    const { doc, report } = run(
      '<p id="a" class="b" onclick="1" ONMOUSEOVER="2" OnFocus="3" data-on="keep" title="onward">x</p><svg onload="4"><g onclick="5"></g></svg>',
    );
    const p = doc.querySelector('p');
    expect(p?.getAttributeNames().sort()).toEqual(['class', 'data-on', 'id', 'title']);
    expect(p?.getAttribute('title')).toBe('onward');
    expect(doc.querySelector('svg')?.hasAttribute('onload')).toBe(false);
    expect(report.removed.eventHandler).toBe(5);
  });
});

describe('sanitizeHtml: script URLs (R1.4)', () => {
  const attacks: Array<[string, string]> = [
    ['plain', 'javascript:alert(1)'],
    ['mixed case', 'JaVaScRiPt:alert(1)'],
    ['leading spaces', '   javascript:alert(1)'],
    ['tab inside the scheme', 'java&#x09;script:alert(1)'],
    ['newline inside the scheme', 'java&#10;script:alert(1)'],
    ['carriage return', 'jav&#13;ascript:alert(1)'],
    ['control characters', '&#1;&#2;javascript:alert(1)'],
    ['numeric entity letter', '&#106;avascript:alert(1)'],
    ['hex entity letter', '&#x6A;avascript:alert(1)'],
    ['named colon entity', 'javascript&colon;alert(1)'],
    ['vbscript', 'vbscript:msgbox(1)'],
    ['mixed case vbscript', 'VbScript:msgbox(1)'],
  ];

  it.each(attacks)('replaces %s with #', (_name, value) => {
    const { doc, report } = run(`<a href="${value}">x</a>`);
    expect(doc.querySelector('a')?.getAttribute('href')).toBe('#');
    expect(report.removed.scriptUrl).toBe(1);
  });

  it('covers every URL attribute, including xlink:href on SVG links', () => {
    const { doc, report } = run(
      '<img src="javascript:1"><form action="javascript:2"><button formaction="javascript:3">b</button></form><video poster="javascript:4"></video><table background="vbscript:5"></table><svg><a xlink:href="javascript:6"><text>t</text></a></svg>',
    );
    expect(doc.querySelector('img')?.getAttribute('src')).toBe('#');
    expect(doc.querySelector('form')?.getAttribute('action')).toBe('#');
    expect(doc.querySelector('button')?.getAttribute('formaction')).toBe('#');
    expect(doc.querySelector('video')?.getAttribute('poster')).toBe('#');
    expect(doc.querySelector('table')?.getAttribute('background')).toBe('#');
    expect(doc.querySelector('svg a')?.getAttribute('xlink:href')).toBe('#');
    expect(report.removed.scriptUrl).toBe(6);
  });

  it('leaves ordinary and look-alike URLs alone', () => {
    const urls = [
      'https://example.com/javascript:x',
      'javascript-notes.html',
      '#javascript:x',
      'data:text/plain,hi',
      'mailto:a@b.test',
      '',
    ];
    for (const url of urls) {
      const { doc, report } = run(`<a href="${url}">x</a>`);
      expect(doc.querySelector('a')?.getAttribute('href')).toBe(url);
      expect(report.removed.scriptUrl).toBe(0);
    }
  });

  it('does not touch a javascript: value in an attribute that is not a URL attribute', () => {
    const { doc } = run('<p title="javascript:alert(1)" data-x="javascript:1">x</p>');
    expect(doc.querySelector('p')?.getAttribute('title')).toBe('javascript:alert(1)');
  });
});

describe('sanitizeHtml: SMIL (R1.9)', () => {
  it.each([
    ['animate href', '<animate attributeName="href" values="javascript:alert(1)"/>'],
    ['set xlink:href', '<set attributeName="xlink:href" to="javascript:alert(1)"/>'],
    ['upper case name', '<animate attributeName="HREF" values="javascript:1"/>'],
    ['padded name', '<animate attributeName=" href\t" values="javascript:1"/>'],
    ['lower case attribute', '<animate attributename="xlink:href" values="javascript:1"/>'],
  ])('removes %s and counts it', (_name, smil) => {
    const { doc, report } = run(`<svg><a href="#x">${smil}<text>t</text></a></svg>`);
    expect(doc.querySelector('animate, set')).toBeNull();
    expect(doc.querySelector('text')).not.toBeNull();
    expect(report.removed.smilHref).toBe(1);
  });

  it('keeps SMIL elements that animate something else', () => {
    const { doc, report } = run(
      '<svg><circle r="1"><animate attributeName="r" values="1;2" dur="1s"/><set attributeName="fill" to="red"/></circle></svg>',
    );
    expect(doc.querySelectorAll('animate, set')).toHaveLength(2);
    expect(report.removed.smilHref).toBe(0);
  });
});

describe('sanitizeHtml: template content', () => {
  it('sanitizes inside <template>, which a parser with declarative shadow DOM would make live', () => {
    const { doc, report } = run(
      '<template shadowrootmode="open"><img src="x" onerror="1"><a href="javascript:1">a</a><script>2</script></template>',
    );
    const content = (doc.querySelector('template') as HTMLTemplateElement).content;
    expect(content.querySelector('script')).toBeNull();
    expect(content.querySelector('img')?.hasAttribute('onerror')).toBe(false);
    expect(content.querySelector('a')?.getAttribute('href')).toBe('#');
    expect(removedCounts(report)).toEqual({ script: 1, eventHandler: 1, scriptUrl: 1 });
  });
});

describe('sanitizeHtml: document shape (R1.7)', () => {
  it('keeps the doctype when there is one and does not add one when there is none', () => {
    expect(run('<!doctype html><p>x</p>').html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(run('<p>x</p>').html.startsWith('<html>')).toBe(true);
  });

  it('keeps the public and system ids so the rendering mode survives', () => {
    const doctype =
      '<!DOCTYPE html PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN" "http://www.w3.org/TR/html4/loose.dtd">';
    expect(run(`${doctype}<p>x</p>`).html.startsWith(doctype)).toBe(true);
  });

  it('keeps text, element order and unrelated attributes', () => {
    const body =
      '<h1 id="t" class="a b">Title | <code>`x`</code></h1><p lang="fr">é 👻 &amp; &lt;b&gt;</p><ul><li>1</li><li>2</li></ul>';
    const { doc } = run(
      `<!doctype html><html lang="en"><head><title>T</title></head><body>${body}</body></html>`,
    );
    expect(doc.body.innerHTML).toBe(body);
    expect(doc.documentElement.getAttribute('lang')).toBe('en');
  });

  it('is idempotent on a hostile page and the second report is all zeros', () => {
    const first = run(
      '<!doctype html><script>1</script><p onclick="2"><a href="javascript:3">a</a></p><svg><animate attributeName="href" values="javascript:4"/></svg>',
    );
    const second = sanitizedOrThrow(first.html, new DOMParser());
    expect(second.html).toBe(first.html);
    expect(removedCounts(second.report)).toEqual({});
  });
});

describe('sanitizeHtml: serializer round trip (R1.6, R1.7)', () => {
  it('documents the parser drift that Property 3 excludes: serializing malformed markup can add an element', () => {
    // Found by Property 3. The first parse has one <p>; the markup written for it parses to two.
    const parser = new DOMParser();
    const input = '<math><table><p><form>';
    const count = (html: string): number =>
      parser.parseFromString(html, 'text/html').querySelectorAll('p').length;
    const firstParse = serializeDocument(parser.parseFromString(input, 'text/html'));
    expect(count(input)).toBe(1);
    expect(count(firstParse)).toBe(2);
    expect(count(sanitizedOrThrow(input, parser).html)).toBe(2);
  });

  it('is idempotent when an entity produced a carriage return, which the parser turns into a line feed', () => {
    // Found by Property 2: serializing writes a raw CR, the next parse reads it as LF.
    const parser = new DOMParser();
    const first = sanitizedOrThrow('<p title="a&#13;b">x</p>', parser);
    expect(sanitizedOrThrow(first.html, parser).html).toBe(first.html);
    expect(first.html).toContain('title="a\nb"');
  });
});

describe('sanitizeHtml: link elements (review F4)', () => {
  it.each([
    'preconnect',
    'dns-prefetch',
    'prefetch',
    'prerender',
    'preload',
    'modulepreload',
    'import',
    'PreConnect',
    'canonical',
    'manifest',
    'stylesheet preload',
    'preload stylesheet',
    'icon preconnect',
    '',
  ])('removes <link rel=%j> and counts it', (rel) => {
    const { doc, report } = run(
      `<head><link rel="${rel}" href="https://x.test/a"><title>t</title></head><body><p>kept</p></body>`,
    );
    expect(doc.querySelector('link')).toBeNull();
    expect(doc.querySelector('title')?.textContent).toBe('t');
    expect(removedCounts(report)).toEqual({ link: 1 });
  });

  it('removes a link that has no rel at all', () => {
    const { doc, report } = run('<head><link href="https://x.test/a"></head>');
    expect(doc.querySelector('link')).toBeNull();
    expect(report.removed.link).toBe(1);
  });

  it.each(['stylesheet', 'icon', 'ICON', 'shortcut icon', 'Stylesheet', '  stylesheet\t'])(
    'keeps <link rel=%j>',
    (rel) => {
      const { doc, report } = run(`<head><link rel="${rel}" href="https://x.test/a"></head>`);
      expect(doc.querySelectorAll('link')).toHaveLength(1);
      expect(report.removed.link).toBe(0);
    },
  );

  it('removes links inside template content and counts each once', () => {
    const { html, report } = run(
      '<template><link rel="preload" href="https://x.test/a" as="script"></template><link rel="prefetch" href="https://x.test/b"><link rel="stylesheet" href="s.css">',
    );
    expect(html).not.toContain('preload');
    expect(html).not.toContain('prefetch');
    expect(report.removed.link).toBe(2);
    expect(report.externalResources).toBe(1); // only the stylesheet is left to count
  });

  it('does not count a removed link as an external resource', () => {
    const { report } = run('<link rel="stylesheet preload" href="https://x.test/a.css">');
    expect(report.removed.link).toBe(1);
    expect(report.externalResources).toBe(0);
  });
});

/** A parser that counts how many passes the sanitizer makes (one parse per pass). */
function countingParser(): { parser: DOMParser; calls: () => number } {
  const real = new DOMParser();
  let calls = 0;
  const parser: DOMParser = {
    parseFromString: (text: string, type: DOMParserSupportedType): Document => {
      calls += 1;
      return real.parseFromString(text, type);
    },
  };
  return { parser, calls: () => calls };
}

describe('sanitizeHtml: no fixed point fails closed (R1.6, review F1)', () => {
  it('rejects the benign <plaintext>hi: every pass writes more markup that the next parse swallows', () => {
    const { parser, calls } = countingParser();
    const out = sanitizeHtml('<plaintext>hi', parser);
    expect(out).toEqual({
      ok: false,
      error: { code: 'NO_FIXED_POINT', message: 'This page cannot be audited safely.' },
    });
    expect(calls()).toBe(MAX_SANITIZE_PASSES);
  });

  it('rejects <plaintext> inside a larger page, and does not return the last pass', () => {
    const out = sanitizeHtml(
      '<main><h1>Title</h1><plaintext>hi <img src="data:,x"></main>',
      new DOMParser(),
    );
    expect(out.ok).toBe(false);
    expect('value' in out).toBe(false);
  });

  it('accepts an input that needs exactly MAX_SANITIZE_PASSES passes', () => {
    // Three passes change the markup and the last one confirms it. Found by the sandbox review.
    const input = '<form><math><mtext></form><form><mglyph><style><mtext></form><form>';
    const { parser, calls } = countingParser();
    const out = sanitizeHtml(input, parser);
    expect(calls()).toBe(MAX_SANITIZE_PASSES);
    expect(out.ok).toBe(true);
    if (out.ok) expect(sanitizeHtml(out.value.html, new DOMParser())).toEqual(out);
  });

  it('accepts inputs that converge in fewer passes', () => {
    const three = countingParser();
    expect(sanitizeHtml('<form><mtext></form><form>', three.parser).ok).toBe(true);
    expect(three.calls()).toBe(3);
    const two = countingParser();
    const plain = sanitizeHtml('<p>hi</p>', two.parser);
    expect(plain.ok).toBe(true);
    expect(two.calls()).toBe(2);
  });

  it('still counts the removals of an input that converges', () => {
    const { report } = run('<p onclick="1">a</p><script>2</script>');
    expect(removedCounts(report)).toEqual({ eventHandler: 1, script: 1 });
  });
});

describe('sanitizeHtml: external resources (R1.8)', () => {
  it('counts what cannot load in the sandbox and ignores data: and fragment URLs', () => {
    const { html, report } = run(
      [
        '<link rel="stylesheet" href="https://x.test/a.css">',
        '<link rel="icon" href="https://x.test/i.png">',
        '<img src="https://x.test/a.png">',
        '<img src="DATA:image/png;base64,AAAA">',
        '<img src="#frag">',
        '<picture><source src="b.webp"></picture>',
        '<video src="c.mp4"><track src="d.vtt"></video>',
        '<audio src="e.mp3"></audio>',
        '<input type="image" src="f.png">',
      ].join(''),
    );
    expect(report.externalResources).toBe(7); // stylesheet, img, source, video, track, audio, input image
    expect(html).toContain('https://x.test/a.png');
  });

  it('does not count a resource that was removed or neutralized', () => {
    const { report } = run(
      '<object><img src="https://x.test/a.png"></object><img src="javascript:1">',
    );
    expect(report.externalResources).toBe(0);
  });
});

/** Every element of a document, including the content of <template> elements. */
function allElements(root: ParentNode): Element[] {
  const out: Element[] = [];
  const visit = (parent: ParentNode): void => {
    for (const el of Array.from(parent.children)) {
      out.push(el);
      if (el.localName === 'template' && 'content' in el)
        visit((el as HTMLTemplateElement).content);
      visit(el);
    }
  };
  visit(root);
  return out;
}

const SCRIPT_ELEMENTS = ['script', 'iframe', 'object', 'embed', 'base', 'noscript'];
const URL_ATTRIBUTE_NAMES = [
  'href',
  'src',
  'action',
  'formaction',
  'xlink:href',
  'poster',
  'background',
];

function stripControlsAndSpace(value: string): string {
  return Array.from(value)
    .filter((c) => c.charCodeAt(0) > 0x20)
    .join('');
}

/** A <link> survives only when its rel is stylesheet or icon (with the legacy `shortcut`). */
function isKeptLink(el: Element): boolean {
  const tokens = (el.getAttribute('rel') ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return (
    tokens.length > 0 &&
    tokens.every((t) => ['stylesheet', 'icon', 'shortcut'].includes(t)) &&
    tokens.some((t) => t === 'stylesheet' || t === 'icon')
  );
}

/** Why `el` is unsafe, or null. Written from the requirement text, not from the sanitizer. */
function unsafeReason(el: Element): string | null {
  const name = el.localName.toLowerCase();
  if (SCRIPT_ELEMENTS.includes(name)) return `<${name}> element`;
  if (name === 'meta' && (el.getAttribute('http-equiv') ?? '').toLowerCase() === 'refresh') {
    return 'meta refresh';
  }
  if (name === 'link' && !isKeptLink(el)) return `link rel="${el.getAttribute('rel') ?? ''}"`;
  if (name === 'animate' || name === 'set') {
    const target = Array.from(el.attributes).find((a) => a.name.toLowerCase() === 'attributename');
    const value = (target?.value ?? '').trim().toLowerCase();
    if (value === 'href' || value === 'xlink:href') return `SMIL ${name} on ${value}`;
  }
  for (const attr of Array.from(el.attributes)) {
    const attrName = attr.name.toLowerCase();
    if (attrName.startsWith('on')) return `attribute ${attr.name}`;
    if (URL_ATTRIBUTE_NAMES.includes(attrName)) {
      const normalized = stripControlsAndSpace(attr.value).toLowerCase();
      if (normalized.startsWith('javascript:') || normalized.startsWith('vbscript:')) {
        return `script URL in ${attr.name}`;
      }
    }
  }
  return null;
}

type Counts = SanitizeReport['removed'];

interface Expectation {
  names: string[];
  text: string;
  counts: Counts;
}

/**
 * What the Sanitizer should keep and count, worked out top-down from the requirement text:
 * a removed element takes its whole subtree (template content included) with it and is the
 * only thing counted for that subtree.
 */
function expectedFor(input: Document): Expectation {
  const counts: Counts = {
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
  const names: string[] = [];
  let text = '';
  const visit = (parent: ParentNode & Node): void => {
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === 3) {
        text += node.nodeValue ?? '';
        continue;
      }
      if (node.nodeType !== 1) continue;
      const el = node as Element;
      const name = el.localName.toLowerCase();
      if (SCRIPT_ELEMENTS.includes(name)) {
        counts[name as 'script'] += 1;
        continue;
      }
      if (unsafeReason(el)?.startsWith('meta refresh')) {
        counts.metaRefresh += 1;
        continue;
      }
      if (unsafeReason(el)?.startsWith('link rel')) {
        counts.link += 1;
        continue;
      }
      if (unsafeReason(el)?.startsWith('SMIL')) {
        counts.smilHref += 1;
        continue;
      }
      for (const attr of Array.from(el.attributes)) {
        const attrName = attr.name.toLowerCase();
        if (attrName.startsWith('on')) counts.eventHandler += 1;
        else if (URL_ATTRIBUTE_NAMES.includes(attrName)) {
          const normalized = stripControlsAndSpace(attr.value).toLowerCase();
          if (normalized.startsWith('javascript:') || normalized.startsWith('vbscript:')) {
            counts.scriptUrl += 1;
          }
        }
      }
      names.push(name);
      if (name === 'template' && 'content' in el) visit((el as HTMLTemplateElement).content);
      visit(el);
    }
  };
  visit(input);
  return { names, text, counts };
}

/**
 * Element names in document order plus the text, with line endings folded: the part of a tree
 * that Property 3 compares.
 */
function signature(doc: Document): string {
  const names = allElements(doc).map((el) => el.localName.toLowerCase());
  return `${names.join(',')}|${foldNewlines(textOf(doc))}`;
}

/**
 * Some malformed markup parses to a tree that the HTML serializer cannot write down: the
 * markup it writes parses to a different tree (a `<p>` inside `<table>` inside `<math>` gains a
 * second `<p>`; foster parenting nests an `<a>` inside an `<a>` that re-parsing hoists out).
 * No serialize-based sanitizer can keep such a tree, so Property 3 only claims "preserves
 * content" for inputs whose first parse survives serialization.
 */
function survivesSerialization(html: string, parser: DOMParser): boolean {
  const first = parser.parseFromString(html, 'text/html');
  const again = parser.parseFromString(serializeDocument(first), 'text/html');
  return signature(first) === signature(again);
}

/** A carriage return that came from "&#13;" is read back as a line feed after serializing. */
function foldNewlines(text: string): string {
  return text.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}

function textOf(root: ParentNode & Node): string {
  let text = '';
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType === 3) text += node.nodeValue ?? '';
    else if (node.nodeType === 1) {
      const el = node as Element;
      if (el.localName === 'template' && 'content' in el)
        text += textOf((el as HTMLTemplateElement).content);
      text += textOf(el);
    }
  }
  return text;
}

// 1000 runs of a jsdom parse take longer than vitest's 5 s default.
const PROPERTY_TIMEOUT_MS = 60_000;

describe('sanitizeHtml: properties', () => {
  it(
    'Property 1: Sanitizer output is safe',
    () => {
      // Feature: 01-audit-engine, Property 1
      // Validates: Requirements 1.3, 1.4, 1.9
      const parser = new DOMParser();
      fc.assert(
        fc.property(htmlWithInjections, (html) => {
          const sanitized = sanitizedOrNull(html, parser);
          fc.pre(sanitized !== null); // no fixed point: nothing is returned, so nothing to check
          if (sanitized === null) return;
          const out = sanitized.html;
          const reparsed = parser.parseFromString(out, 'text/html');
          const problems = allElements(reparsed)
            .map(unsafeReason)
            .filter((reason): reason is string => reason !== null);
          expect(problems).toEqual([]);
        }),
        { numRuns: numRuns(1000) },
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  it(
    'Property 2: Sanitizer is idempotent',
    () => {
      // Feature: 01-audit-engine, Property 2
      // Validates: Requirements 1.6
      const parser = new DOMParser();
      fc.assert(
        fc.property(htmlWithInjections, (html) => {
          const first = sanitizedOrNull(html, parser);
          fc.pre(first !== null); // inputs without a fixed point return NO_FIXED_POINT instead
          if (first === null) return;
          const second = sanitizedOrNull(first.html, parser);
          expect(second).not.toBeNull(); // a fixed point sanitizes again to itself
          expect(second?.html).toBe(first.html);
          expect(Object.values(second?.report.removed ?? {}).every((n) => n === 0)).toBe(true);
        }),
        { numRuns: numRuns(1000) },
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  it(
    'Property 3: Sanitizer preserves content and counts honestly',
    () => {
      // Feature: 01-audit-engine, Property 3
      // Validates: Requirements 1.5, 1.7
      const parser = new DOMParser();
      fc.assert(
        fc.property(htmlWithInjections, (html) => {
          fc.pre(survivesSerialization(html, parser));
          const expected = expectedFor(parser.parseFromString(html, 'text/html'));
          const sanitized = sanitizedOrNull(html, parser);
          fc.pre(sanitized !== null);
          if (sanitized === null) return;
          const { html: out, report } = sanitized;
          const output = parser.parseFromString(out, 'text/html');
          expect(allElements(output).map((el) => el.localName.toLowerCase())).toEqual(
            expected.names,
          );
          expect(foldNewlines(textOf(output))).toBe(foldNewlines(expected.text));
          expect(report.removed).toEqual(expected.counts);
        }),
        { numRuns: numRuns(1000) },
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});
