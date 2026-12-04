import fc from 'fast-check';
import { toHex, type Rgb } from '../src/core/color';
import { IMPACTS, SNIPPET_MAX, SPECIES } from '../src/core/constants';
import type { Baseline } from '../cli/baseline';
import type { TargetResult } from '../cli/gate';
import { ghostId } from '../src/core/ghosts';
import { buildReport } from '../src/core/report';
import { SPECIES_BY_RULE, speciesFor } from '../src/core/species';
import { GUIDE_DETAILS } from '../src/exorcism/guidanceDetail';
import type { Change, UserInput, UserInputs } from '../src/exorcism/types';
import type { DiffRow } from '../src/exorcism/htmlDiff';
import type { LandingSnapshot } from '../src/landing/snapshot';
import type {
  ContrastData,
  Ghost,
  Impact,
  RawCheck,
  RawNode,
  RawRule,
  Rect,
  RunnerPayload,
  Shadow,
  Species,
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
/**
 * Rects as spec 04 needs them: null, zero-size (what the runner reports for elements in
 * `<head>`), zero width or zero height only, negative or very large.
 */
const ghostRect: fc.Arbitrary<Rect | null> = fc.option(
  fc.oneof(
    rectArb,
    fc.constant({ x: 0, y: 0, width: 0, height: 0 }),
    fc.constant({ x: 40, y: 120, width: 0, height: 18 }),
    fc.constant({ x: 40, y: 120, width: 300, height: 0 }),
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
// rgb and hexColor (spec 02 task 1.1)
// ---------------------------------------------------------------------------

const channelArb = fc.integer({ min: 0, max: 255 });

/** Any 8-bit color, with the corners (black, white, pure primaries) weighted in. */
export const rgb: fc.Arbitrary<Rgb> = fc.oneof(
  { weight: 6, arbitrary: fc.record({ r: channelArb, g: channelArb, b: channelArb }) },
  {
    weight: 1,
    arbitrary: fc.constantFrom<Rgb>(
      { r: 0, g: 0, b: 0 },
      { r: 255, g: 255, b: 255 },
      { r: 255, g: 0, b: 0 },
      { r: 0, g: 255, b: 0 },
      { r: 0, g: 0, b: 255 },
      { r: 118, g: 118, b: 118 },
      { r: 119, g: 119, b: 119 },
    ),
  },
);

const hexDigit = fc.constantFrom(...'0123456789abcdefABCDEF');
const hexDigits = (n: number): fc.Arbitrary<string> =>
  fc.array(hexDigit, { minLength: n, maxLength: n }).map((d) => d.join(''));

/**
 * Color strings as axe and pages write them: valid `#rgb` and `#rrggbb` in any case, and on
 * purpose also invalid ones (wrong length, non-hex digits, names, out-of-range rgb(), blanks).
 */
export const hexColor: fc.Arbitrary<string> = fc.oneof(
  { weight: 3, arbitrary: hexDigits(6).map((d) => `#${d}`) },
  { weight: 2, arbitrary: hexDigits(3).map((d) => `#${d}`) },
  {
    weight: 2,
    arbitrary: fc.oneof(
      fc.integer({ min: 0, max: 8 }).chain((n) => hexDigits(n).map((d) => `#${d}`)),
      hexDigits(6),
      fc.constantFrom(
        '',
        ' ',
        '#',
        '#ggg',
        '#12345g',
        '#1234',
        '#12345678',
        'red',
        'transparent',
        'rgb(256, 0, 0)',
        'rgb(1, 2)',
        'rgb(-1, 0, 0)',
        'rgb(1.5, 2, 3)',
        'rgba(0, 0, 0, 0.5)',
        'hsl(0, 0%, 0%)',
        '＃ffffff',
      ),
      fc.string({ maxLength: 12 }),
    ),
  },
);

// ---------------------------------------------------------------------------
// viewportContent and exorcismScenario (spec 03 tasks 3.1 and 4.2)
// ---------------------------------------------------------------------------

const viewportDeclaration = fc.oneof(
  {
    weight: 3,
    arbitrary: fc.constantFrom(
      'width=device-width',
      'initial-scale=1',
      'minimum-scale=1',
      'viewport-fit=cover',
      'shrink-to-fit=no',
      'height=device-height',
      'interactive-widget=resizes-content',
      'width = 600',
    ),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(
        fc.constantFrom('user-scalable', 'maximum-scale'),
        fc.constantFrom('=no', '=0', '=1', '=1.0', ' = no', '=yes', '=5', ''),
      )
      .chain(([key, value]) => caseVariants(key).map((cased) => cased + value)),
  },
  { weight: 1, arbitrary: fc.constantFrom('', ' ', 'junk', 'a=b=c', '=1') },
);

/** The `content` of a viewport meta: declarations joined by commas and semicolons. */
export const viewportContent: fc.Arbitrary<string> = fc
  .tuple(
    fc.array(fc.tuple(viewportDeclaration, fc.constantFrom(',', ', ', ';', ' ; ', ',,', ' ,\t')), {
      maxLength: 6,
    }),
    fc.constantFrom('', ' ', '\n'),
  )
  .map(([parts, pad]) => pad + parts.map(([d, sep]) => d + sep).join('') + pad);

/** Text for element content and attribute values, made safe to put into markup. */
const markupText = fc
  .oneof(asciiText, specialText)
  .map((t) => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;'));
const attributeText = (value: string): string =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

const tabindexAttr = fc.option(
  fc.constantFrom('1', '2', '5', '32767', '0', '-1', ' 3', '+4', '2abc', 'x', ''),
  { nil: undefined },
);
const inlineStyle = fc.option(
  fc.constantFrom(
    '',
    'color: #999',
    'margin:0;color:red',
    'COLOR: blue !important; padding: 2px',
    'background: url("a;b.png"); color: #777',
    'font-weight: bold;',
    ';;',
    'color',
    '--Color: red; color: rgb(1, 2, 3)',
  ),
  { nil: undefined },
);

function attr(name: string, value: string | undefined): string {
  return value === undefined ? '' : ` ${name}="${attributeText(value)}"`;
}

/** One element of the grammar, and the rules a ghost on it would plausibly have. */
interface Template {
  make: (id: string) => string;
  suited: readonly string[];
}

const template = (suited: readonly string[], make: (id: string) => string): Template => ({
  make,
  suited,
});

/** The element grammar of the design's `exorcismScenario`; every element gets a unique id. */
const elementTemplate: fc.Arbitrary<Template> = fc.oneof(
  {
    // Images are weighted up so the assisted alt-text recipe runs often.
    weight: 3,
    arbitrary: fc
      .tuple(fc.option(fc.constantFrom('', 'A loaf', ' '), { nil: undefined }), inlineStyle)
      .map(([alt, style]) =>
        template(
          ['image-alt', 'color-contrast'],
          (id) => `<img id="${id}" src="data:,"${attr('alt', alt)}${attr('style', style)}>`,
        ),
      ),
  },
  fc
    .tuple(fc.boolean(), tabindexAttr, inlineStyle, markupText)
    .map(([href, tab, style, text]) =>
      template(
        ['tabindex', 'color-contrast', 'link-name'],
        (id) =>
          `<a id="${id}"${href ? ' href="#t"' : ''}${attr('tabindex', tab)}${attr('style', style)}>${text}</a>`,
      ),
    ),
  fc
    .tuple(tabindexAttr, inlineStyle, markupText)
    .map(([tab, style, text]) =>
      template(
        ['tabindex', 'color-contrast'],
        (id) =>
          `<button id="${id}"${attr('tabindex', tab)}${attr('style', style)}>${text}</button>`,
      ),
    ),
  fc
    .tuple(tabindexAttr, markupText)
    .map(([tab, text]) =>
      template(
        ['tabindex', 'select-name'],
        (id) => `<select id="${id}"${attr('tabindex', tab)}><option>${text}</option></select>`,
      ),
    ),
  fc
    .tuple(fc.constantFrom('text', 'hidden', 'HIDDEN', 'checkbox', ' hidden '), tabindexAttr)
    .map(([type, tab]) =>
      template(
        ['tabindex', 'label'],
        (id) => `<input id="${id}" type="${type}"${attr('tabindex', tab)}>`,
      ),
    ),
  fc
    .tuple(tabindexAttr, markupText)
    .map(([tab, text]) =>
      template(['tabindex'], (id) => `<div id="${id}"${attr('tabindex', tab)}>${text}</div>`),
    ),
  fc
    .tuple(markupText, markupText)
    .map(([a, b]) =>
      template(
        ['scrollable-region-focusable', 'color-contrast'],
        (id) => `<div id="${id}" style="overflow: auto; height: 40px">${a}<p>${b}</p></div>`,
      ),
    ),
  fc
    .tuple(inlineStyle, markupText, markupText)
    .map(([style, a, b]) =>
      template(
        ['color-contrast'],
        (id) => `<p id="${id}"${attr('style', style)}>${a} <b>${b}</b></p>`,
      ),
    ),
  fc
    .tuple(tabindexAttr, markupText)
    .map(([tab, text]) =>
      template(
        ['tabindex'],
        (id) =>
          `<details><summary id="${id}"${attr('tabindex', tab)}>${text}</summary>${text}</details>`,
      ),
    ),
);

/** Rules the scenario ghosts use: every table rule, and two manual ones. */
export const SCENARIO_RULES = [
  'color-contrast',
  'link-in-text-block',
  'meta-viewport',
  'tabindex',
  'scrollable-region-focusable',
  'html-has-lang',
  'document-title',
  'image-alt',
  'button-name',
  'link-name',
  'select-name',
  'label',
  'list',
  'heading-order',
] as const;

const scenarioColor = fc.oneof(
  { weight: 6, arbitrary: rgb.map(toHex) },
  { weight: 1, arbitrary: fc.constantFrom('', 'transparent', '#12', 'rgb(1, 2, 3)') },
);
const scenarioContrast: fc.Arbitrary<ContrastData> = fc.record({
  fgColor: scenarioColor,
  bgColor: scenarioColor,
  contrastRatio: fc.double({ min: 1, max: 21, noNaN: true }),
  expectedContrastRatio: fc.constantFrom(3, 4.5),
});

const scenarioInput: fc.Arbitrary<UserInput> = fc.oneof(
  { weight: 1, arbitrary: fc.constant<UserInput>({ decorative: true }) },
  {
    weight: 4,
    arbitrary: fc
      .oneof(
        fc.string({ unit: 'grapheme', maxLength: 30 }),
        fc.constantFrom('', '  ', 'A loaf', ' en ', 'pt-BR', 'x'.repeat(201), '"quoted" & <b>'),
      )
      .map((text) => ({ text })),
  },
);

/** A ghost as mapResults would build it, for a rule and a target. */
export function scenarioGhost(ruleId: string, target: string[], contrast?: ContrastData): Ghost {
  const ghost: Ghost = {
    id: ghostId(ruleId, target),
    ruleId,
    impact: 'serious',
    species: speciesFor(ruleId),
    wcag: [],
    target,
    html: '<x>',
    rect: null,
    help: `help for ${ruleId}`,
    helpUrl: `https://example.test/${ruleId}`,
    summary: '',
  };
  return contrast === undefined ? ghost : { ...ghost, contrast };
}

export interface ExorcismScenario {
  html: string;
  ghosts: Ghost[];
  inputs: UserInputs;
}

/**
 * Small pages from the element grammar, with ghosts whose target is `#<id>` (or, for the
 * viewport meta, sometimes its position in the audit document's head) for a random supported
 * rule, contrast data on color-contrast ghosts, and random user inputs for assisted ones.
 * The head always holds several metas, and the body two elements that share a class.
 */
export const exorcismScenario: fc.Arbitrary<ExorcismScenario> = fc
  .record({
    description: fc.boolean(),
    viewport: fc.option(viewportContent, { nil: undefined }),
    title: fc.boolean(),
    doctype: fc.boolean(),
    body: fc.array(elementTemplate, { minLength: 1, maxLength: 8 }),
    picks: fc.array(
      fc.record({
        element: fc.nat(),
        rule: fc.constantFrom(...SCENARIO_RULES),
        /** Most ghosts get a rule that fits their element, so recipes really run. */
        suited: fc.boolean(),
        which: fc.nat(),
        positional: fc.boolean(),
        contrast: scenarioContrast,
        input: fc.option(scenarioInput, { nil: undefined }),
      }),
      { maxLength: 10 },
    ),
  })
  .map((s) => {
    const head = ['<meta charset="utf-8">'];
    if (s.description) head.push('<meta name="description" content="A test page">');
    // Position of the viewport meta in the audit document: the CSP meta is child 1.
    const viewportIndex = head.length + 2;
    if (s.viewport !== undefined) {
      head.push(`<meta id="vp" name="viewport" content="${attributeText(s.viewport)}">`);
    }
    if (s.title) head.push('<title>Scenario</title>');
    const ids = s.body.map((_, i) => `e${String(i)}`);
    const body = s.body.map((t, i) => t.make(ids[i] ?? `e${String(i)}`)).join('');
    const html = `${s.doctype ? '<!DOCTYPE html>' : ''}<html><head>${head.join('')}</head><body>${body}<span class="dup">a</span><span class="dup">b</span></body></html>`;

    const targets: Array<{ target: string[]; suited: readonly string[] }> = ids.map((id, i) => ({
      target: [`#${id}`],
      suited: s.body[i]?.suited ?? [],
    }));
    if (s.viewport !== undefined) targets.push({ target: ['#vp'], suited: ['meta-viewport'] });
    const ghosts: Ghost[] = [];
    const inputs: UserInputs = {};
    const seen = new Set<string>();
    for (const pick of s.picks) {
      const chosen = targets[pick.element % targets.length] ?? { target: ['#e0'], suited: [] };
      let target = chosen.target;
      if (target[0] === '#vp' && pick.positional) {
        target = [`head > meta:nth-child(${String(viewportIndex)})`];
      }
      const suitedRule = chosen.suited[pick.which % Math.max(1, chosen.suited.length)];
      const rule = pick.suited && suitedRule !== undefined ? suitedRule : pick.rule;
      const ghost = scenarioGhost(
        rule,
        target,
        rule === 'color-contrast' ? pick.contrast : undefined,
      );
      if (seen.has(ghost.id)) continue;
      seen.add(ghost.id);
      ghosts.push(ghost);
      if (pick.input !== undefined) inputs[ghost.id] = pick.input;
    }
    return { html, ghosts, inputs };
  });

/** Targets that must never be edited (spec 03 Property 2), for any exorcismScenario page. */
export const badTarget: fc.Arbitrary<string[]> = fc.constantFrom(
  [],
  [''],
  ['#nope'],
  ['.dup'],
  ['span'],
  ['iframe', '#e0'],
  ['x-host >>> #e0'],
  ['head > meta:nth-child(1)'],
  ['head > script'],
  ['meta'],
  ['head > meta:nth-child(9)'],
  ['p[[['],
);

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

// ---------------------------------------------------------------------------
// Spec 04 (Haunted UI): stage size, scale, crowded ghost lists, filters
// ---------------------------------------------------------------------------

/** Stage sizes from the design: width and height from 200 to 2000 px, fractional ones included. */
export const stageSize: fc.Arbitrary<{ width: number; height: number }> = fc.record({
  width: fc.oneof(
    { weight: 3, arbitrary: fc.integer({ min: 200, max: 2000 }) },
    { weight: 1, arbitrary: fc.double({ min: 200, max: 2000, noNaN: true }) },
  ),
  height: fc.oneof(
    { weight: 3, arbitrary: fc.integer({ min: 200, max: 2000 }) },
    { weight: 1, arbitrary: fc.double({ min: 200, max: 2000, noNaN: true }) },
  ),
});

/**
 * Stage px per page px, 0.1 to 2. The app scales the audited page down to fit the Stage
 * (design pass): a 1280 px page in the Stage of a 320 px viewport is shown at about 0.16.
 */
export const stageScale: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(0.1, 0.16, 0.25, 0.5, 1, 2),
  fc.double({ min: 0.1, max: 2, noNaN: true }),
);

/**
 * 60 to 120 ghosts that all share one rect (spec 04 task 2.4): the case where every marker starts
 * on the same spot. The rect may sit in a corner or far outside the Stage, so clamping piles them
 * up. The corner rect is 1 by 1: a 0 by 0 rect has no position on the page (R2.7), so it would
 * leave the Stage empty instead of crowded.
 */
export const crowdedGhostList: fc.Arbitrary<Ghost[]> = fc
  .tuple(
    fc.array(ghostArb, { minLength: 60, maxLength: 120 }),
    fc.oneof(
      fc.constant<Rect>({ x: 0, y: 0, width: 1, height: 1 }),
      fc.constant<Rect>({ x: 100, y: 100, width: 10, height: 10 }),
      fc.constant<Rect>({ x: -1e6, y: -1e6, width: 1, height: 1 }),
      fc.constant<Rect>({ x: 1e6, y: 1e6, width: 1e6, height: 1e6 }),
      rectArb,
    ),
  )
  .map(([ghosts, rect]) => ghosts.map((ghost) => ({ ...ghost, rect })));

/**
 * A ghost with no spot on the page, as the runner reports it (spec 04 R2.7): an element in
 * `<head>` (a 0 by 0 rect at the origin, like the Séance Blog's viewport meta) or the root element
 * (target `html`, whose rect is the whole page, like `html-has-lang` and `document-title`).
 */
export const pagelessGhost: fc.Arbitrary<Ghost> = fc.oneof(
  ghostArb.map((ghost) => ({ ...ghost, rect: { x: 0, y: 0, width: 0, height: 0 } })),
  fc
    .tuple(
      ghostArb,
      fc.integer({ min: 200, max: 2000 }),
      fc.double({ min: 1, max: 20_000, noNaN: true }),
    )
    .map(([ghost, width, height]) => ({
      ...ghost,
      id: ghostId(ghost.ruleId, ['html']),
      target: ['html'],
      rect: { x: 0, y: 0, width, height },
    })),
);

/** Ghosts from `ghostList` with up to 10 pageless ghosts mixed in at random places. */
const ghostListWithPageless: fc.Arbitrary<Ghost[]> = fc
  .tuple(ghostList, fc.array(pagelessGhost, { minLength: 1, maxLength: 10 }))
  .chain(([ghosts, pageless]) => {
    const all = [...ghosts, ...pageless];
    return fc.shuffledSubarray(all, { minLength: all.length, maxLength: all.length });
  });

/**
 * A ghost list for the marker properties: mostly random, sometimes crowded on one spot, sometimes
 * with ghosts in `<head>` and on `<html>` among the others.
 */
export const markerGhostList: fc.Arbitrary<Ghost[]> = fc.oneof(
  { weight: 3, arbitrary: ghostList },
  { weight: 1, arbitrary: crowdedGhostList },
  { weight: 1, arbitrary: ghostListWithPageless },
);

/** Ledger filters (spec 04 R3.2): an impact or 'all', and a species or 'all'. */
export const ledgerFilters: fc.Arbitrary<{ impact: Impact | 'all'; species: Species | 'all' }> =
  fc.record({
    impact: fc.constantFrom('all' as const, ...IMPACTS),
    species: fc.constantFrom('all' as const, ...SPECIES),
  });

// ---------------------------------------------------------------------------
// landingSnapshot (spec 06 task 2.1): a valid snapshot from ghostList and shadowList, Reports
// built with buildReport, rects for a random subset of the ghost ids, and Change lists.
// ---------------------------------------------------------------------------

const nullableText = fc.option(nastyText, { nil: null });
export const changeArb: fc.Arbitrary<Change> = fc.oneof(
  fc
    .record({
      ghostId: nastyText,
      selector: nastyText,
      name: nastyText,
      before: nullableText,
      after: nullableText,
      position: fc.option(fc.nat({ max: 20 }), { nil: undefined }),
    })
    .map(({ position, ...rest }): Change =>
      position === undefined ? { kind: 'attr', ...rest } : { kind: 'attr', ...rest, position },
    ),
  fc
    .record({ ghostId: nastyText, before: nullableText, after: nastyText })
    .map((rest): Change => ({ kind: 'title', ...rest })),
);

const diffRowArb: fc.Arbitrary<DiffRow> = fc.oneof(
  fc.record({
    op: fc.constantFrom('keep' as const, 'add' as const, 'remove' as const),
    token: nastyText,
  }),
  fc.record({ op: fc.constant('skip' as const), count: fc.nat({ max: 500 }) }),
);

export const landingSnapshot: fc.Arbitrary<LandingSnapshot> = fc
  .record({
    axeVersion: fc.constantFrom('4.14.1', '4.10.0'),
    before: ghostList,
    shadows: shadowList,
    after: ghostList,
    keepRect: fc.array(fc.boolean(), { minLength: 120, maxLength: 120 }),
    changes: fc.array(changeArb, { maxLength: 20 }),
    diff: fc.array(diffRowArb, { maxLength: 30 }),
    summary: fc.record({ fixed: fc.nat(60), remaining: fc.nat(60), new: fc.nat(60) }),
    height: fc.integer({ min: 1, max: 20_000 }),
  })
  .map((s): LandingSnapshot => {
    const rects: Record<string, Rect> = {};
    s.before.forEach((ghost, index) => {
      if (ghost.rect !== null && s.keepRect[index] === true) rects[ghost.id] = ghost.rect;
    });
    const report = (ghosts: Ghost[], shadows: Shadow[]) =>
      buildReport({
        name: 'src/demo/cursed-bakery.html',
        width: 1280,
        axeVersion: s.axeVersion,
        ghosts,
        shadows,
      });
    return {
      schemaVersion: 1,
      recorded: {
        demo: 'cursed-bakery.html',
        width: 1280,
        axeVersion: s.axeVersion,
        command: 'record',
      },
      before: report(s.before, s.shadows),
      rects,
      screenshot: { file: 'cursed-bakery.jpg', width: 1280, height: s.height },
      exorcism: { changes: s.changes, diff: s.diff, summary: s.summary },
      after: report(s.after, []),
    };
  });

/**
 * Any string as a rule id for the guide lookup (spec 03 Property 18): ids with and without a
 * guide, prototype names, near misses of real ids (case, spaces) and arbitrary text.
 */
export const guideRuleIdArb: fc.Arbitrary<string> = fc.oneof(
  ruleIdArb,
  fc.constantFrom(...Object.keys(GUIDE_DETAILS)),
  fc.constantFrom(...Object.keys(GUIDE_DETAILS)).map((id) => id.toUpperCase()),
  fc.constantFrom(...Object.keys(GUIDE_DETAILS)).map((id) => ` ${id}`),
  fc.constantFrom('__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf', ''),
  fc.string({ unit: 'grapheme', maxLength: 40 }),
);

/** URL-like strings in every shape `urlsIn` must find (spec 03 Property 20). */
export const urlLikeArb: fc.Arbitrary<string> = fc
  .tuple(
    fc.constantFrom(
      'https://',
      'http://',
      'HTTPS://',
      'HtTp://',
      'ftp://',
      '//',
      'www.',
      'WWW.',
      'mailto:',
      'JavaScript:',
      'data:',
      'TEL:',
    ),
    fc.stringMatching(/^[a-z0-9-]{1,12}\.[a-z]{2,6}$/),
    fc.stringMatching(/^(?:\/[A-Za-z0-9._~%-]{0,12}){0,3}$/),
  )
  .map(([scheme, host, path]) => `${scheme}${host}${path}`);

/** Text with no `:`, `/` or `.`, so it cannot hold anything URL-like. */
export const urlFreeText: fc.Arbitrary<string> = fc.stringMatching(/^[A-Za-z0-9 ,'"<>=!?-]{0,60}$/);
