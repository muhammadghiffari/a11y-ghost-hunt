import fc from 'fast-check';
import { IMPACTS, SNIPPET_MAX, SPECIES } from '../src/core/constants';
import type { Baseline } from '../cli/baseline';
import type { TargetResult } from '../cli/gate';
import { ghostId } from '../src/core/ghosts';
import { buildReport } from '../src/core/report';
import { SPECIES_BY_RULE } from '../src/core/species';
import type {
  ContrastData,
  Ghost,
  RawCheck,
  RawNode,
  RawRule,
  Rect,
  RunnerPayload,
  Shadow,
} from '../src/core/types';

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

/** A <link> with a rel that is a hint, a keeper, a mix of both, or missing. */
const linkElement: fc.Arbitrary<string> = fc
  .tuple(
    fc.constantFrom(
      'stylesheet',
      'icon',
      'shortcut icon',
      'preconnect',
      'dns-prefetch',
      'prefetch',
      'prerender',
      'preload',
      'modulepreload',
      'import',
      'PRELOAD',
      'stylesheet preload',
      'canonical',
      '',
    ),
    fc.constantFrom('https://x.test/a', '#frag', 'a.css', 'data:text/css,p{}'),
    fc.boolean(),
  )
  .map(([rel, href, withRel]) => `<link${withRel ? ` rel="${rel}"` : ''} href="${href}">`);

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
    { weight: 2, arbitrary: linkElement },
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

// ---------------------------------------------------------------------------
// runnerPayload (spec 01 task 7.4): what the runner posts, valid by construction.
// Every list has at least one element so a test can corrupt a nested field.
// ---------------------------------------------------------------------------

const coordinate = fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e6, max: 1e6 });
const rectArb: fc.Arbitrary<Rect> = fc.record({
  x: coordinate,
  y: coordinate,
  width: coordinate,
  height: coordinate,
});
const jsonValue = fc.jsonValue();
const rawCheckArb: fc.Arbitrary<RawCheck> = fc.record(
  { id: asciiText, data: jsonValue, message: asciiText },
  { requiredKeys: ['id'] },
);
const impactArb = fc.constantFrom(...IMPACTS);
const rawNodeArb: fc.Arbitrary<RawNode> = fc.record(
  {
    target: fc.array(fc.oneof(asciiText, fc.array(asciiText, { maxLength: 3 })), {
      minLength: 1,
      maxLength: 3,
    }),
    html: fc.oneof(asciiText, specialText),
    impact: fc.option(impactArb),
    failureSummary: asciiText,
    any: fc.array(rawCheckArb, { maxLength: 2 }),
    all: fc.array(rawCheckArb, { maxLength: 2 }),
    none: fc.array(rawCheckArb, { maxLength: 2 }),
    rect: fc.option(rectArb),
  },
  { requiredKeys: ['target', 'html', 'any', 'all', 'none', 'rect'] },
);
const rawRuleArb: fc.Arbitrary<RawRule> = fc.record(
  {
    id: fc.stringMatching(/^[a-z][a-z-]{2,20}$/),
    impact: fc.option(impactArb),
    tags: fc.array(fc.constantFrom('wcag2a', 'wcag143', 'wcag2aa', 'best-practice'), {
      maxLength: 4,
    }),
    help: asciiText,
    helpUrl: asciiText,
    nodes: fc.array(rawNodeArb, { minLength: 1, maxLength: 3 }),
  },
  { requiredKeys: ['id', 'tags', 'help', 'helpUrl', 'nodes'] },
);

export const runnerPayload: fc.Arbitrary<RunnerPayload> = fc.record({
  axeVersion: fc.constantFrom('4.14.1', '4.10.0'),
  documentHeight: fc.double({ noNaN: true, noDefaultInfinity: true, min: 0, max: 1e6 }),
  violations: fc.array(rawRuleArb, { minLength: 1, maxLength: 3 }),
  incomplete: fc.array(rawRuleArb, { maxLength: 2 }),
});

// ---------------------------------------------------------------------------
// cssSelector, axeNode, axeResults (spec 01 task 3.1) and ghostList, shadowList.
// ---------------------------------------------------------------------------

/** Selectors shaped like the ones axe writes: compound parts joined by ` > ` or a space. */
const compoundSelector = fc
  .tuple(
    fc.constantFrom('a', 'p', 'img', 'div', 'li', 'ul', 'button', 'input', 'h2', 'span', 'html'),
    fc.constantFrom(
      '',
      '',
      '#hero',
      '#nav-2',
      '.price',
      '.low.contrast',
      ':nth-child(2)',
      ':nth-child(10)',
      ':first-child',
      '[alt=""]',
      '[href$="menu.html"]',
      '[data-x="a|b`c"]',
      '.\\31 23',
      '.été',
    ),
  )
  .map(([tag, suffix]) => tag + suffix);

/** Never contains `>>`, never starts or ends with a space (what axe produces). */
export const cssSelector: fc.Arbitrary<string> = fc
  .tuple(
    compoundSelector,
    fc.array(fc.tuple(fc.constantFrom(' > ', ' '), compoundSelector), { maxLength: 3 }),
  )
  .map(([first, rest]) => first + rest.map(([combinator, part]) => combinator + part).join(''));

/** Rule ids as axe writes them: lowercase words joined by `-`. Never contains `:`. */
export const ruleIdArb: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom(...SPECIES_BY_RULE.keys()),
  fc.constantFrom('aria-allowed-attr', 'aria-roles', 'autocomplete-valid', 'video-caption'),
  fc.stringMatching(/^[a-z][a-z0-9-]{0,20}$/),
);

const nastyText = fc.oneof(asciiText, specialText);
const longSnippet = fc.oneof(
  longText,
  fc.string({ unit: 'grapheme', minLength: 280, maxLength: 340 }),
  // A surrogate pair right on the SNIPPET_MAX boundary.
  fc.constantFrom(`${'x'.repeat(SNIPPET_MAX - 1)}👻 tail`, `${'y'.repeat(SNIPPET_MAX)}👻`),
);

const rawTarget: fc.Arbitrary<Array<string | string[]>> = fc.array(
  fc.oneof(
    { weight: 4, arbitrary: cssSelector },
    { weight: 1, arbitrary: fc.array(cssSelector, { minLength: 2, maxLength: 3 }) },
    { weight: 1, arbitrary: nastyText },
  ),
  { minLength: 1, maxLength: 3 },
);

const contrastCheckData = fc.record(
  {
    fgColor: fc.constantFrom('#999999', '#777', 'rgb(1, 2, 3)', ''),
    bgColor: fc.constantFrom('#ffffff', '#f4ece4', 'transparent'),
    contrastRatio: fc.oneof(fc.double({ min: 1, max: 21, noNaN: true }), fc.constant(0)),
    expectedContrastRatio: fc.constantFrom('4.5:1', '3:1', '7:1', 4.5, 3, 'n/a', null),
    fontSize: fc.constant('12.0pt (16px)'),
    fontWeight: fc.constant('normal'),
    messageKey: fc.constantFrom(null, 'bgGradient'),
  },
  { requiredKeys: ['contrastRatio', 'expectedContrastRatio'] },
);

const axeCheck: fc.Arbitrary<RawCheck> = fc.record(
  {
    id: fc.oneof(fc.constantFrom('color-contrast', 'has-alt', 'aria-label'), asciiText),
    data: fc.oneof(contrastCheckData, jsonValue),
    message: nastyText,
  },
  { requiredKeys: ['id'] },
);

export const axeNode: fc.Arbitrary<RawNode> = fc.record(
  {
    target: rawTarget,
    html: fc.oneof(nastyText, longSnippet),
    impact: fc.option(impactArb),
    failureSummary: nastyText,
    any: fc.array(axeCheck, { maxLength: 2 }),
    all: fc.array(axeCheck, { maxLength: 2 }),
    none: fc.array(axeCheck, { maxLength: 2 }),
    rect: fc.option(rectArb),
  },
  { requiredKeys: ['target', 'html', 'any', 'all', 'none', 'rect'] },
);

const axeRule: fc.Arbitrary<RawRule> = fc.record(
  {
    id: ruleIdArb,
    impact: fc.option(impactArb),
    tags: fc.array(
      fc.constantFrom(
        'wcag2a',
        'wcag2aa',
        'wcag21aa',
        'wcag22aa',
        'best-practice',
        'wcag111',
        'wcag143',
        'wcag1410',
        'wcag2411',
        'wcag412',
        'cat.color',
        'EN-9.1.4.3',
      ),
      { maxLength: 5 },
    ),
    help: nastyText,
    helpUrl: nastyText,
    nodes: fc.array(axeNode, { maxLength: 4 }),
  },
  { requiredKeys: ['id', 'tags', 'help', 'helpUrl', 'nodes'] },
);

/** A runner payload that may be empty, with real and made-up rules (task 3.1). */
export const axeResults: fc.Arbitrary<RunnerPayload> = fc.record({
  axeVersion: fc.constantFrom('4.14.1', '4.10.0'),
  documentHeight: fc.double({ noNaN: true, noDefaultInfinity: true, min: 0, max: 1e6 }),
  violations: fc.array(axeRule, { maxLength: 5 }),
  incomplete: fc.array(axeRule, { maxLength: 3 }),
});

// Already in numeric order; fc.subarray keeps the order, as extractWcag would.
const wcagList = fc.subarray(['1.1.1', '1.3.1', '1.4.3', '1.4.10', '2.4.4', '2.5.8', '4.1.2'], {
  maxLength: 3,
});

const ghostTarget = fc.array(fc.oneof(cssSelector, nastyText), { minLength: 1, maxLength: 3 });
const snippet = fc.oneof(
  nastyText,
  fc.string({ unit: 'grapheme-ascii', minLength: 250, maxLength: SNIPPET_MAX }),
);
/** Any finite number, -0 and extremes included. */
const anyFinite = fc.double({ noNaN: true, noDefaultInfinity: true });
const contrastData: fc.Arbitrary<ContrastData> = fc.record({
  fgColor: nastyText,
  bgColor: nastyText,
  contrastRatio: anyFinite,
  expectedContrastRatio: anyFinite,
});
/** Rects as spec 04 needs them: null, zero-size, negative or very large. */
const ghostRect: fc.Arbitrary<Rect | null> = fc.option(
  fc.oneof(
    rectArb,
    fc.constant({ x: 0, y: 0, width: 0, height: 0 }),
    fc.constant({ x: -50, y: -50, width: 10, height: 10 }),
    fc.constant({ x: 1e6, y: 1e6, width: 1e6, height: 1e6 }),
  ),
);

export const ghostArb: fc.Arbitrary<Ghost> = fc
  .record(
    {
      ruleId: ruleIdArb,
      impact: impactArb,
      species: fc.constantFrom(...SPECIES),
      wcag: wcagList,
      target: ghostTarget,
      html: snippet,
      rect: ghostRect,
      help: nastyText,
      helpUrl: nastyText,
      summary: nastyText,
      contrast: contrastData,
    },
    {
      requiredKeys: [
        'ruleId',
        'impact',
        'species',
        'wcag',
        'target',
        'html',
        'rect',
        'help',
        'helpUrl',
        'summary',
      ],
    },
  )
  .map((rest) => ({ id: ghostId(rest.ruleId, rest.target), ...rest }));

/** 0 to 120 ghosts (spec 01 Properties 10, 11, 13; spec 04 reuses it). */
export const ghostList: fc.Arbitrary<Ghost[]> = fc.array(ghostArb, { maxLength: 120 });

export const shadowArb: fc.Arbitrary<Shadow> = fc
  .record({
    ruleId: ruleIdArb,
    species: fc.constantFrom(...SPECIES),
    wcag: wcagList,
    target: ghostTarget,
    html: snippet,
    rect: ghostRect,
    help: nastyText,
    helpUrl: nastyText,
    message: nastyText,
  })
  .map((rest) => ({ id: ghostId(rest.ruleId, rest.target), ...rest }));

export const shadowList: fc.Arbitrary<Shadow[]> = fc.array(shadowArb, { maxLength: 20 });

// ---------------------------------------------------------------------------
// Spec 05 (CI gate): baselines
// ---------------------------------------------------------------------------

/** Ghost ids as the mapper writes them, plus odd ones: unicode, pipes, `::`, empty. */
export const baselineIdArb: fc.Arbitrary<string> = fc.oneof(
  {
    weight: 4,
    arbitrary: fc.constantFrom(
      'color-contrast::.hero > h2',
      'image-alt::img:nth-child(2)',
      'list::ul',
      'label::#email',
    ),
  },
  {
    weight: 2,
    arbitrary: fc.tuple(ruleIdArb, cssSelector).map(([rule, sel]) => ghostId(rule, [sel])),
  },
  { weight: 1, arbitrary: nastyText },
);

/** Target keys as the CLI writes them (relative, forward slashes), plus names that attack plain objects. */
export const baselineTargetName: fc.Arbitrary<string> = fc.oneof(
  {
    weight: 4,
    arbitrary: fc.constantFrom(
      'src/demo/a.html',
      'src/demo/b.html',
      'index.htm',
      'dir with space/é.html',
    ),
  },
  {
    weight: 1,
    arbitrary: fc.constantFrom('__proto__', 'constructor', 'toString', 'hasOwnProperty'),
  },
  { weight: 1, arbitrary: asciiText },
);

/** Valid baselines. Ids may repeat and be unsorted, as in a hand-edited file. */
export const baselineArb: fc.Arbitrary<Baseline> = fc.record({
  schemaVersion: fc.constant(1 as const),
  axeVersion: fc.constantFrom('4.14.1', '4.10.0'),
  targets: fc.dictionary(baselineTargetName, fc.array(baselineIdArb, { maxLength: 8 }), {
    maxKeys: 5,
  }),
});

// ---------------------------------------------------------------------------
// Spec 05 (CI gate): audit results
// ---------------------------------------------------------------------------

/** A target as the CLI names it: relative, forward slashes. */
const targetPath = fc.oneof(
  {
    weight: 4,
    arbitrary: fc.constantFrom('src/demo/a.html', 'src/demo/b.html', 'index.htm', 'pages/é ü.html'),
  },
  { weight: 1, arbitrary: asciiText.map((name) => `${name}.html`) },
);

/** One audited target: the Report of up to 25 ghosts (a mix of impacts) under a path name. */
export const targetResult: fc.Arbitrary<TargetResult> = fc
  .record({ name: targetPath, ghosts: fc.array(ghostArb, { maxLength: 25 }) })
  .map(({ name, ghosts }) => ({
    name,
    report: buildReport({ name, width: 1280, axeVersion: '4.14.1', ghosts, shadows: [] }),
  }));
