import fc from 'fast-check';

// ---------------------------------------------------------------------------
// htmlWithInjections (spec 01 task 6.2)
//
// Generates messy HTML with the nasty cases on purpose (testing.md): obfuscated
// javascript: schemes (mixed case, tabs, newlines, entities), on* attributes in odd case,
// every removable element, SVG animate/set targeting href, template content, broken
// nesting, pipes and backticks in text, unicode, very long text, duplicate ids.
// ---------------------------------------------------------------------------

const asciiText = fc.string({ unit: 'grapheme-ascii', maxLength: 24 });
const specialText = fc.constantFrom(
  '',
  'plain text',
  'a | b | c',
  '`code` and ``more``',
  'é ü ñ 日本語 👻',
  '&amp; &lt;b&gt; &copy; &#x1F47B;',
  '\u00a0\u2003',
  '<',
  '< script',
  '&',
  '\\',
);
const longText = fc.string({ unit: 'grapheme-ascii', minLength: 300, maxLength: 600 });
const textArb = fc.oneof(
  { weight: 4, arbitrary: asciiText },
  { weight: 3, arbitrary: specialText },
  {
    weight: 1,
    arbitrary: longText,
  },
);

const caseVariants = (word: string): fc.Arbitrary<string> =>
  fc
    .array(fc.boolean(), { minLength: word.length, maxLength: word.length })
    .map((flags) => Array.from(word, (c, i) => (flags[i] ? c.toUpperCase() : c)).join(''));

/** One character of a scheme, written raw or as a numeric entity. */
const schemeChar = (c: string): fc.Arbitrary<string> =>
  fc.constantFrom(c, c, c, `&#${String(c.charCodeAt(0))};`, `&#x${c.charCodeAt(0).toString(16)};`);

const invisible = fc.constantFrom(
  '',
  '',
  '',
  '\t',
  '\n',
  '\r',
  '&#9;',
  '&#10;',
  '&#13;',
  '&#1;',
  '&#0;',
  ' ',
);

/** "javascript:" or "vbscript:" with case, entities and control characters mixed in. */
export const obfuscatedScriptUrl: fc.Arbitrary<string> = fc
  .tuple(
    fc.constantFrom('javascript', 'vbscript'),
    fc.constantFrom('', ' ', '\t', '\n', '  \r\n'),
    fc.constantFrom(':', '&colon;', '&#58;', '&#x3a;'),
    fc.constantFrom('alert(1)', "parent.name='x'", '', '//%0aalert(1)'),
  )
  .chain(([scheme, lead, colon, payload]) =>
    caseVariants(scheme).chain((cased) =>
      fc
        .tuple(...Array.from(cased, (c) => fc.tuple(invisible, schemeChar(c))))
        .map((parts) => lead + parts.map(([gap, ch]) => gap + ch).join('') + colon + payload),
    ),
  );

const benignUrl = fc.constantFrom(
  'https://example.com/a?b=c',
  '#section',
  'javascript-notes.html',
  'https://example.com/javascript:x',
  'data:text/plain,hi',
  'mailto:a@b.test',
  '',
  'images/a.png',
  'DATA:image/png;base64,AAAA',
);

const urlAttributeName = fc.constantFrom(
  'href',
  'src',
  'action',
  'formaction',
  'xlink:href',
  'poster',
  'background',
  'HREF',
  'Src',
  'xlink:HREF',
  'FormAction',
);

const eventAttributeName = fc.oneof(
  fc.constantFrom('onclick', 'onerror', 'onload', 'ONCLICK', 'OnMouseOver', 'onfocus', 'on', 'oN'),
  fc.stringMatching(/^[oO][nN][a-zA-Z]{1,10}$/),
);

const plainAttributeName = fc.constantFrom(
  'id',
  'id',
  'class',
  'title',
  'lang',
  'data-x',
  'data-on',
  'aria-label',
  'style',
  'alt',
  'rel',
  'type',
  'name',
  'value',
  'content',
  'http-equiv',
  'attributeName',
  'values',
  'to',
);

const attributeValue = fc.oneof(asciiText, specialText, benignUrl, obfuscatedScriptUrl);

function formatAttribute(name: string, value: string, quoting: number): string {
  if (quoting === 0) return `${name}="${value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`;
  if (quoting === 1) return `${name}='${value.replaceAll("'", '&#39;')}'`;
  if (quoting === 2 && /^[A-Za-z0-9._:/#-]+$/.test(value)) return `${name}=${value}`;
  return name;
}

const attributeArb = fc
  .tuple(
    fc.oneof(
      { weight: 3, arbitrary: plainAttributeName },
      { weight: 3, arbitrary: urlAttributeName },
      { weight: 3, arbitrary: eventAttributeName },
    ),
    fc.oneof(
      { weight: 2, arbitrary: obfuscatedScriptUrl },
      { weight: 3, arbitrary: attributeValue },
    ),
    fc.integer({ min: 0, max: 3 }),
  )
  .map(([name, value, quoting]) => formatAttribute(name, value, quoting));

const attributesArb = fc
  .array(attributeArb, { maxLength: 4 })
  .map((a) => (a.length ? ` ${a.join(' ')}` : ''));

const RAW_JUNK = [
  '<',
  '</',
  '<!--',
  '-->',
  '<!-- x -->',
  '<![CDATA[x]]>',
  '<?php echo 1 ?>',
  '<svg>',
  '</svg>',
  '<math>',
  '<template>',
  '</template>',
  '<select>',
  '<table>',
  '<form>',
  '<form>',
  '<p>',
  '</p>',
  '</div>',
  '<textarea>',
  '<title>',
  '<style>',
  '<xmp>',
  '<noscript>',
  '<frameset>',
  '<head>',
  '<body onload="x">',
  '<html onclick="x">',
] as const;

// Elements by role. `removed` ones are what the Sanitizer must delete; `smil` only makes sense in SVG.
const CONTAINERS = [
  'div',
  'span',
  'p',
  'a',
  'ul',
  'li',
  'table',
  'tbody',
  'tr',
  'td',
  'form',
  'button',
  'section',
  'h1',
  'select',
  'option',
  'pre',
  'b',
  'DIV',
  'A',
] as const;
const VOIDS = ['img', 'input', 'br', 'hr', 'link', 'meta', 'source', 'track', 'IMG'] as const;
const REMOVED = [
  'script',
  'iframe',
  'object',
  'embed',
  'base',
  'noscript',
  'SCRIPT',
  'Object',
] as const;
const SVG_CHILDREN = [
  'a',
  'g',
  'text',
  'use',
  'image',
  'script',
  'animate',
  'set',
  'foreignObject',
  'title',
  'animateTransform',
] as const;

const smilAttributeName = fc.constantFrom(
  'href',
  'xlink:href',
  'HREF',
  ' href',
  'xlink:href ',
  'fill',
  'r',
  'opacity',
);

function smilElement(): fc.Arbitrary<string> {
  return fc
    .tuple(
      fc.constantFrom('animate', 'set', 'ANIMATE', 'Set'),
      fc.constantFrom('attributeName', 'attributename', 'ATTRIBUTENAME'),
      smilAttributeName,
      fc.constantFrom('values', 'to', 'from'),
      fc.oneof(obfuscatedScriptUrl, benignUrl),
    )
    .map(
      ([tag, attr, name, valueAttr, value]) =>
        `<${tag} ${attr}="${name}" ${valueAttr}="${value}"/>`,
    );
}

function wrap(tag: string, attrs: string, children: string, closed: boolean): string {
  return `<${tag}${attrs}>${children}${closed ? `</${tag}>` : ''}`;
}

/** Recursive fragment generator; `n` is the remaining depth. */
const fragment: fc.Memo<string> = fc.memo<string>((n): fc.Arbitrary<string> => {
  const leaf = fc.oneof(
    { weight: 4, arbitrary: textArb },
    { weight: 1, arbitrary: fc.constantFrom(...RAW_JUNK) },
    {
      weight: 2,
      arbitrary: fc.tuple(fc.constantFrom(...VOIDS), attributesArb).map(([t, a]) => `<${t}${a}>`),
    },
    { weight: 2, arbitrary: smilElement() },
    {
      weight: 2,
      arbitrary: fc
        .tuple(
          fc.constantFrom('refresh', 'Refresh', 'REFRESH', 'content-type', 'x-ua-compatible'),
          asciiText,
        )
        .map(([v, c]) => `<meta http-equiv="${v}" content="0;url=${c}">`),
    },
  );
  if (n <= 1) return leaf;
  const child: fc.Arbitrary<string> = fragment(n - 1);
  const children: fc.Arbitrary<string> = fc
    .array(child, { maxLength: 4 })
    .map((parts) => parts.join(''));
  const closed = fc.boolean();
  return fc.oneof(
    { weight: 4, arbitrary: leaf },
    {
      weight: 4,
      arbitrary: fc
        .tuple(fc.constantFrom(...CONTAINERS), attributesArb, children, closed)
        .map(([t, a, c, cl]) => wrap(t, a, c, cl)),
    },
    {
      weight: 3,
      arbitrary: fc
        .tuple(fc.constantFrom(...REMOVED), attributesArb, fc.oneof(textArb, children), closed)
        .map(([t, a, c, cl]) => wrap(t, a, c, cl)),
    },
    {
      weight: 2,
      arbitrary: fc
        .tuple(
          attributesArb,
          fc.array(
            fc.oneof(
              smilElement(),
              child,
              fc
                .tuple(fc.constantFrom(...SVG_CHILDREN), attributesArb, smilElement(), closed)
                .map(([t, a, c, cl]) => wrap(t, a, c, cl)),
            ),
            { maxLength: 4 },
          ),
          closed,
        )
        .map(([a, kids, cl]) => wrap('svg', a, kids.join(''), cl)),
    },
    {
      weight: 2,
      arbitrary: fc
        .tuple(fc.constantFrom('template', 'TEMPLATE'), attributesArb, children, closed)
        .map(([t, a, c, cl]) => wrap(t, a, c, cl)),
    },
    {
      weight: 1,
      arbitrary: fc
        .tuple(attributesArb, children, closed)
        .map(([a, c, cl]) => wrap('math', a, c, cl)),
    },
  );
});

const doctypeArb = fc.constantFrom(
  '',
  '',
  '<!DOCTYPE html>',
  '<!doctype html>',
  '<!DOCTYPE html PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN" "http://www.w3.org/TR/html4/loose.dtd">',
  '<!DOCTYPE html SYSTEM "about:legacy-compat">',
  '<!DOCTYPE svg>',
);

export const htmlWithInjections: fc.Arbitrary<string> = fc
  .tuple(
    doctypeArb,
    fc.constantFrom('', '', '<html>', '<html lang="en" onclick="x">'),
    fc.array(fragment(4), { maxLength: 4 }).map((a) => a.join('')),
    fc.array(fragment(4), { maxLength: 6 }).map((a) => a.join('')),
  )
  .map(([doctype, html, head, body]) => {
    if (html === '') return `${doctype}${body}`;
    return `${doctype}${html}<head>${head}</head><body>${body}</body></html>`;
  });
