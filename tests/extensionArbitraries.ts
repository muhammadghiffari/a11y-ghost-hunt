import fc from 'fast-check';
import { IMPACTS } from '../src/core/constants';
import type { Impact, Rect } from '../src/core/types';
import { RESTRICTED_SCHEMES } from '../src/extension/constants';
import type {
  AxeLikeCheck,
  AxeLikeNode,
  AxeLikeResults,
  AxeLikeRule,
} from '../src/extension/content/audit';
import type { TabClass } from '../src/extension/tabTarget';
import { axeNode, ruleIdArb } from './arbitraries';

// Generators for spec 07 (browser extension). They live apart from tests/arbitraries.ts so that
// file stays with the branches that own it; they reuse its generators where they fit.

/** Mixed-case spellings of an ASCII word ("chrome" -> "cHRome"). */
const caseVariants = (word: string): fc.Arbitrary<string> =>
  fc
    .array(fc.boolean(), { minLength: word.length, maxLength: word.length })
    .map((flags) => Array.from(word, (c, i) => (flags[i] ? c.toUpperCase() : c)).join(''));

// ---------------------------------------------------------------------------
// pageUrl (spec 07 task 2.1): what a tab's URL can be. Web URLs with queries, fragments, user
// info and ports; localhost and IP hosts; file: URLs; every restricted scheme in odd case; the
// stores and their near misses; other schemes; and junk that does not parse.
// ---------------------------------------------------------------------------

const webUrl = fc.webUrl({
  validSchemes: ['http', 'https'],
  withQueryParameters: true,
  withFragments: true,
  authoritySettings: { withIPv4: true, withIPv6: true, withUserInfo: true, withPort: true },
});

const pathPart = fc.constantFrom(
  '',
  '/',
  '/a/b',
  '/shop/cart',
  '/a b/%3F?',
  '/caf%C3%A9',
  '/x?y=1&z=2#frag',
  '/?#',
  '/#?',
  '/webstore',
  '/addons/detail/x',
);

const localUrl = fc
  .tuple(
    fc.constantFrom('http', 'https', 'HTTP'),
    fc.constantFrom('', 'user@', 'user:pw@', 'a%40b:p%3Aw@', ':@'),
    fc.constantFrom('localhost', '127.0.0.1', '[::1]', 'LocalHost', '0.0.0.0', 'xn--caf-dma.test'),
    fc.constantFrom('', ':3000', ':80', ':443', ':65535'),
    pathPart,
  )
  .map(([scheme, user, host, port, path]) => `${scheme}://${user}${host}${port}${path}`);

const fileUrl = fc.constantFrom(
  'file:///home/ada/page.html',
  'file:///C:/Users/Ada/My%20Page.html?q=1#top',
  'FILE:///tmp/a.htm',
  'file://server/share/page.html',
  'file:///',
  'file:/x/y.html',
  'file:///%E2%9C%93.html#?',
);

const restrictedSchemeUrl = fc
  .tuple(
    fc.constantFrom(...RESTRICTED_SCHEMES).chain((scheme) => caseVariants(scheme)),
    fc.constantFrom(
      '',
      '//settings',
      '//extensions/?id=abc',
      '//abcdefghijklmnopabcdefghijklmnop/panel.html?tab=3',
      'blank',
      'srcdoc',
      '//local-ntp/local-ntp.html',
      '//devtools/bundled/inspector.html',
      'https://example.com/a?b#c',
    ),
  )
  .map(([scheme, rest]) => scheme + rest);

/** The stores and their spellings: case, a trailing dot, ports, user info, http. */
const storeUrl = fc
  .tuple(
    fc.constantFrom('https', 'http', 'HTTPS'),
    fc.constantFrom('', 'u:p@'),
    fc.constantFrom(
      'chromewebstore.google.com',
      'ChromeWebStore.Google.Com',
      'chromewebstore.google.com.',
      'chrome.google.com',
      'microsoftedge.microsoft.com',
    ),
    fc.constantFrom('', ':443', ':8443'),
    fc.constantFrom(
      '',
      '/',
      '/detail/abc?hl=en',
      '/webstore',
      '/webstore/detail/x',
      '/WebStore/category/extensions',
      '/webstorefront',
      '/addons',
      '/addons/detail/abc#reviews',
      '/ADDONS',
      '/about',
    ),
  )
  .map(([scheme, user, host, port, path]) => `${scheme}://${user}${host}${port}${path}`);

/** Hosts that look like a store and are not one. */
const nearMissUrl = fc.constantFrom(
  'https://chromewebstore.google.com.evil.test/detail',
  'https://evilchromewebstore.google.com/',
  'https://google.com/webstore',
  'https://chrome.google.com.example/webstore',
  'https://microsoft.com/addons',
  'https://edge.microsoft.com/addons',
  'https://example.com/chromewebstore.google.com/',
  'https://example.com/?u=https://chromewebstore.google.com/',
);

const otherSchemeUrl = fc.constantFrom(
  'ftp://example.com/a',
  'data:text/html,<h1>hi</h1>?#',
  'blob:https://example.com/0b0c7d1e',
  'javascript:alert(1)',
  'JaVaScRiPt:void(0)',
  'ws://example.com/socket',
  'wss://example.com/',
  'mailto:ada@example.com',
  'filesystem:https://example.com/temporary/a.html',
  'intent://scan/#Intent;scheme=zxing;end',
  'urn:isbn:0451450523',
  'chrome-native://x',
  'edge-extension://x',
  'moz-extension://x/panel.html',
  'x:',
);

const junk = fc.oneof(
  fc.constantFrom(
    '',
    ' ',
    'not a url',
    '://',
    'http://',
    'https://',
    'http://exa mple.com',
    'https://[::1',
    'http://a:b:c@',
    '\u0000',
    '//example.com/a',
    '/relative/path',
    'example.com',
    '日本語',
    'https://exa\u0000mple.com',
  ),
  fc.string({ maxLength: 40 }),
  fc.string({ unit: 'binary', maxLength: 40 }),
);

/** Any string a tab's URL might be, valid or not (spec 07 design.md, "Correctness Properties"). */
export const pageUrl: fc.Arbitrary<string> = fc.oneof(
  { weight: 4, arbitrary: webUrl },
  { weight: 2, arbitrary: localUrl },
  { weight: 1, arbitrary: fileUrl },
  { weight: 2, arbitrary: restrictedSchemeUrl },
  { weight: 2, arbitrary: storeUrl },
  { weight: 1, arbitrary: nearMissUrl },
  { weight: 1, arbitrary: otherSchemeUrl },
  { weight: 2, arbitrary: junk },
);

// ---------------------------------------------------------------------------
// Element stand-ins (spec 07 task 2.6). The pure audit code only passes elements through and
// hands them to `measure`, so in plain Node a frozen object stands in for one. It carries the
// rect `measurePlaceholder` returns, which is what getBoundingClientRect plus scroll would give.
// ---------------------------------------------------------------------------

interface ElementPlaceholder {
  readonly placeholder: number;
  readonly rect: Rect | null;
}

export function placeholderElement(index: number, rect: Rect | null): Element {
  const stand: ElementPlaceholder = Object.freeze({ placeholder: index, rect });
  return stand as unknown as Element;
}

/** `measure` for placeholders: the rect each one carries. */
export function measurePlaceholder(el: Element): Rect | null {
  return (el as unknown as ElementPlaceholder).rect;
}

// ---------------------------------------------------------------------------
// snippetWithSecrets (owner's privacy decision, 2026-12-03): node HTML in which every value
// attribute's value and every textarea's text is a secret. A secret is SECRET_MARK with other
// characters between, so any part of a secret longer than one character contains SECRET_MARK.
// Nothing else in these snippets contains SECRET_MARK. Quoting, case, spacing, comments, raw
// text, SVG, and cut snippets are mixed in on purpose.
// ---------------------------------------------------------------------------

export const SECRET_MARK = '\u0416'; // Ж, which no other generator here writes

const secretOf = (pieces: readonly string[]): fc.Arbitrary<string> =>
  fc
    .array(fc.constantFrom(...pieces), { maxLength: 5 })
    .map((parts) => SECRET_MARK + parts.map((p) => p + SECRET_MARK).join(''));

const ANY_PIECES = ['a', '9', '<', '>', '=', '/', '&quot;', '&amp;', '`', '<b>', ' value='];
/** Double-quoted: a raw quote is followed by SECRET_MARK, as in axe-core's cut snippets. */
const dqSecret = secretOf([...ANY_PIECES, ' ', '\t', '\n', '"', "'"]);
const sqSecret = secretOf([...ANY_PIECES, ' ', '\n', "'", '"']);
/** Unquoted: a space or `>` would end it. */
const unquotedSecret = secretOf(['a', '9', '<', '=', '/', '"', "'", '`', '&amp;']);
/** Textarea text: anything but its end tag. */
const textareaSecret = secretOf([
  ...ANY_PIECES,
  ' ',
  '\n',
  '"',
  "'",
  '<textarea>',
  '</b>',
  '<input value="x">',
  '<!--',
  '-->',
]);

const sep = fc.constantFrom(' ', ' ', ' ', '\n', '\t', '\f', '\r\n', ' / ');
const eq = fc.constantFrom('=', '=', ' = ', '\t=\n', '= ', ' =');
const valueName = fc.constantFrom('value', 'value', 'VALUE', 'Value', 'vAlUe');

const valueAttribute = fc.oneof(
  { weight: 3, arbitrary: fc.tuple(valueName, eq, dqSecret).map(([n, e, s]) => `${n}${e}"${s}"`) },
  { weight: 2, arbitrary: fc.tuple(valueName, eq, sqSecret).map(([n, e, s]) => `${n}${e}'${s}'`) },
  { weight: 2, arbitrary: fc.tuple(valueName, eq, unquotedSecret).map(([n, e, s]) => n + e + s) },
  { weight: 1, arbitrary: valueName.map((n) => `${n}=""`) },
  { weight: 1, arbitrary: valueName },
);

const decoyAttribute = fc.constantFrom(
  'type="password"',
  'type=hidden',
  "TYPE='text'",
  'name="csrf"',
  'id="pw"',
  'class="w-full rounded-md border"',
  'data-value="keep"',
  'aria-valuetext="keep"',
  'placeholder="Your value"',
  "title='value'",
  'disabled',
  'title="a>b"',
  'alt=\'a "b" c\'',
  'autocomplete=off',
  'title="say value=\'hi\'"',
);

const attributes = fc
  .array(
    fc.tuple(
      sep,
      fc.oneof({ weight: 2, arbitrary: decoyAttribute }, { weight: 2, arbitrary: valueAttribute }),
    ),
    { maxLength: 4 },
  )
  .map((list) => list.map(([s, a]) => s + a).join(''));

const tagEnd = fc.constantFrom('>', '>', ' >', '/>', ' />');
const plainText = fc.constantFrom('', 'Name', 'keep', ' a < b ', '&amp;', 'Pay', 'The value = 5');

const formControl = fc.oneof(
  fc
    .tuple(fc.constantFrom('input', 'INPUT', 'Input', 'param', 'meter', 'data'), attributes, tagEnd)
    .map(([tag, attrs, end]) => `<${tag}${attrs}${end}`),
  fc
    .tuple(fc.constantFrom('option', 'button', 'li', 'OPTION'), attributes, plainText)
    .map(([tag, attrs, text]) => `<${tag}${attrs}>${text}</${tag}>`),
  fc
    .tuple(
      fc.constantFrom('textarea', 'TEXTAREA', 'TextArea'),
      attributes,
      textareaSecret,
      fc.constantFrom(
        '</textarea>',
        '</TEXTAREA>',
        '</textarea >',
        '</textarea\n>',
        '</textarea/>',
        '',
      ),
    )
    .map(([tag, attrs, text, end]) => `<${tag}${attrs}>${text}${end}`),
);

const snippetFragment: fc.Memo<string> = fc.memo((depth) => {
  if (depth <= 1) return fc.oneof(formControl, plainText);
  const children = fc.array(snippetFragment(depth - 1), { maxLength: 3 }).map((c) => c.join(''));
  return fc.oneof(
    { weight: 3, arbitrary: formControl },
    { weight: 1, arbitrary: plainText },
    {
      weight: 3,
      arbitrary: fc
        .tuple(
          fc.constantFrom('div', 'form', 'label', 'p', 'select', 'fieldset'),
          attributes,
          children,
        )
        .map(([tag, attrs, inner]) => `<${tag}${attrs}>${inner}</${tag}>`),
    },
    { weight: 1, arbitrary: children.map((inner) => `<svg viewBox="0 0 8 8">${inner}</svg>`) },
    { weight: 1, arbitrary: children.map((inner) => `<!-- ${inner} -->`) },
    {
      weight: 1,
      arbitrary: fc
        .tuple(fc.constantFrom('style', 'script', 'title', 'noscript', 'template'), children)
        .map(([tag, inner]) => `<${tag}>${inner}</${tag}>`),
    },
  );
});

/** Node HTML whose secrets must not leave the page; sometimes cut, as axe-core cuts snippets. */
export const snippetWithSecrets: fc.Arbitrary<string> = fc
  .tuple(snippetFragment(3), fc.option(fc.nat(), { freq: 3 }))
  .map(([html, cut]) => (cut === null ? html : html.slice(0, cut % (html.length + 1))));

// ---------------------------------------------------------------------------
// axeLikeResults (spec 07 task 2.6): spec 01's axeNode plus what axe-core really returns and the
// payload must not carry: extra keys at every level, element references (placeholders, some
// shared between nodes, none on some nodes as for nodes inside frames), contrast data with extra
// fields and values of every type, check messages on violations, and snippets with secrets.
// ---------------------------------------------------------------------------

const POOL_SIZE = 6;
const coordinate = fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e6, max: 1e6 });
const pageRect: fc.Arbitrary<Rect> = fc.record({
  x: coordinate,
  y: coordinate,
  width: coordinate,
  height: coordinate,
});

const nastyContrastData = fc.record(
  {
    fgColor: fc.oneof(fc.constantFrom('#999999', '#777', 'rgb(1, 2, 3)', ''), fc.constant(7)),
    bgColor: fc.oneof(fc.constantFrom('#ffffff', '#f4ece4', 'transparent'), fc.constant(null)),
    contrastRatio: fc.oneof(
      fc.double({ min: 1, max: 21, noNaN: true }),
      fc.constantFrom(0, -0, Number.NaN, Number.POSITIVE_INFINITY, '2.5', null),
    ),
    expectedContrastRatio: fc.constantFrom('4.5:1', '3:1', 4.5, 3, 'n/a', null, Number.NaN, -0),
    fontSize: fc.constant('12.0pt (16px)'),
    fontWeight: fc.constant('normal'),
    messageKey: fc.constantFrom(null, 'bgImage', 'shadowOnText'),
    shadowColor: fc.constant(undefined),
    nested: fc.constant({ a: [1, { b: 'secret-free' }] }),
  },
  { requiredKeys: [] },
);

/** An index into the results' element pool, or none (a node from a frame has no element). */
type Slot = number | undefined;
const slot: fc.Arbitrary<Slot> = fc.option(fc.nat({ max: POOL_SIZE - 1 }), {
  nil: undefined,
  freq: 4,
});

const checkSpec = fc.record({
  id: fc.oneof(
    { weight: 3, arbitrary: fc.constantFrom('color-contrast', 'has-alt', 'aria-label') },
    { weight: 1, arbitrary: fc.constantFrom('frame-tested', 'color-contrast-enhanced', '') },
  ),
  data: fc.option(fc.jsonValue({ maxDepth: 2 }), { nil: undefined }),
  message: fc.option(fc.constantFrom('Element has insufficient color contrast', 'a | b', ''), {
    nil: undefined,
  }),
  nasty: fc.option(nastyContrastData, { freq: 2 }),
  related: slot,
});

const nodeSpec = fc.record({
  base: axeNode,
  html: fc.option(snippetWithSecrets, { freq: 3 }),
  slot,
  any: fc.array(checkSpec, { maxLength: 2 }),
  all: fc.array(checkSpec, { maxLength: 1 }),
  none: fc.array(checkSpec, { maxLength: 1 }),
});

const ruleSpec = fc.record({
  id: ruleIdArb,
  impact: fc.option(fc.constantFrom<Impact>(...IMPACTS)),
  tags: fc.array(fc.constantFrom('wcag2a', 'wcag2aa', 'wcag143', 'best-practice', 'cat.color'), {
    maxLength: 4,
  }),
  help: fc.constantFrom('Images must have alternative text', '', 'a | b `c`'),
  helpUrl: fc.constantFrom('https://dequeuniversity.com/rules/axe/4.14/x', 'javascript:alert(1)'),
  nodes: fc.array(nodeSpec, { maxLength: 4 }),
  /** A second node with the first node's target and another element: one ghost id, two nodes. */
  twin: fc.option(slot, { freq: 4 }),
});

type CheckSpec = typeof checkSpec extends fc.Arbitrary<infer T> ? T : never;
type RuleSpec = typeof ruleSpec extends fc.Arbitrary<infer T> ? T : never;

/**
 * Results as axe-core gives them, with the two facts the Content script adds. Every object
 * carries keys the payload must not copy; it is built as plain values and handed over as the
 * structural AxeLike types, the way the real AxeResults are.
 */
export const axeLikeResults: fc.Arbitrary<AxeLikeResults> = fc
  .record({
    axeVersion: fc.constantFrom('4.14.1', '4.10.0'),
    documentHeight: fc.oneof(
      fc.double({ min: 0, max: 1e6, noNaN: true }),
      fc.constantFrom(-0, -1, Number.NaN, Number.POSITIVE_INFINITY),
    ),
    violations: fc.array(ruleSpec, { maxLength: 5 }),
    incomplete: fc.array(ruleSpec, { maxLength: 3 }),
    rects: fc.array(fc.option(pageRect), { minLength: POOL_SIZE, maxLength: POOL_SIZE }),
  })
  .map((spec) => {
    const pool = spec.rects.map((rect, i) => placeholderElement(i, rect));
    const at = (s: Slot): Element | undefined => (s === undefined ? undefined : pool[s]);
    const check = (c: CheckSpec): AxeLikeCheck => {
      const data: unknown =
        c.nasty === null ? c.data : { ...c.nasty, element: at(c.related), fn: () => 1 };
      const full = {
        id: c.id,
        data,
        ...(c.message === undefined ? {} : { message: c.message }),
        impact: 'serious',
        relatedNodes: [{ html: '<body>', target: ['body'], element: at(c.related) }],
      };
      return full;
    };
    const rule = (r: RuleSpec): AxeLikeRule => {
      const first = r.nodes[0];
      const specs =
        first === undefined || r.twin === null ? r.nodes : [...r.nodes, { ...first, slot: r.twin }];
      const nodes = specs.map((n): AxeLikeNode => {
        const full = {
          ...n.base, // includes a `rect` key, which the payload must take from `measure` instead
          html: n.html ?? n.base.html.replaceAll(SECRET_MARK, ''),
          element: at(n.slot),
          xpath: ['/html/body/main'],
          ancestry: ['html > body > main'],
          nodeIndexes: [12],
          any: n.any.map(check),
          all: n.all.map(check),
          none: n.none.map(check),
        };
        return full;
      });
      const full = {
        id: r.id,
        impact: r.impact,
        tags: r.tags,
        description: 'Ensures every image has text',
        pageLevel: false,
        help: r.help,
        helpUrl: r.helpUrl,
        nodes,
      };
      return full;
    };
    const violations = spec.violations.map(rule);
    const results = {
      testEngine: { name: 'axe-core', version: spec.axeVersion },
      testRunner: { name: 'axe' },
      url: 'https://example.com/account?session=abc#top',
      timestamp: '2026-12-03T23:00:00.000Z',
      toolOptions: { runOnly: { type: 'tag', values: ['wcag2a'] } },
      passes: violations,
      inapplicable: [],
      axeVersion: spec.axeVersion,
      documentHeight: spec.documentHeight,
      violations,
      incomplete: spec.incomplete.map(rule),
    };
    const typed: AxeLikeResults = results;
    return typed;
  });

// ---------------------------------------------------------------------------
// browserErrorMessage (spec 07 task 5.1): what a rejected chrome.scripting.executeScript can
// say. The messages the spike measured, as they are and wrapped or recased; strings of the kind
// a browser might give, which nobody measured; junk, lone surrogates, very long messages and a
// surrogate pair across the 300th unit; controls, bidi overrides, markup, and text that copies
// the panel's own words.
// ---------------------------------------------------------------------------

/** The messages the spike measured (docs/EXTENSION_LOG.md, S3 and S5), word for word. */
export const MEASURED_BROWSER_MESSAGES = {
  /** S5: chrome://version/, with the e2e build and with <all_urls>. */
  chromeUrl: 'Cannot access a chrome:// URL',
  /** S3 (b): the release build with no click; S5: about:blank, also with <all_urls>. */
  noHostPermission:
    'Cannot access contents of the page. Extension manifest must request permission to access the respective host.',
  /** Task 5.3: a closed tab; the browser's message goes on with the tab id. */
  closedTab: 'No tab with id: ',
} as const;

/** A closed tab, as executeScript ("No tab with id: 12") and tabs.get ("...: 12.") said it. */
const closedTabMessage = fc
  .tuple(fc.nat(), fc.constantFrom('', '.'))
  .map(([id, stop]) => `${MEASURED_BROWSER_MESSAGES.closedTab}${String(id)}${stop}`);

const measuredMessage = fc.oneof(
  fc.constantFrom(...Object.values(MEASURED_BROWSER_MESSAGES)),
  closedTabMessage,
);

const wrappedMeasured = fc.oneof(
  fc
    .tuple(
      fc.constantFrom('', 'Error: ', 'Uncaught (in promise) ', '  \n\t', 'x'),
      measuredMessage,
      fc.constantFrom('', '.', ' (tab 12)', '\n', ' \u0416', '\u0000'),
    )
    .map(([before, message, after]) => before + message + after),
  measuredMessage.map((m) => m.toLowerCase()),
  measuredMessage.map((m) => m.toUpperCase()),
  measuredMessage.map((m) => m.replaceAll(' ', '\u00a0')),
);

/** Not measured. Strings of the kind a browser or a closed tab might give; nothing is claimed. */
const unmeasuredMessage = fc.constantFrom(
  'No tab with ID: 1234567.',
  'Frame with ID 0 was removed.',
  'The extensions gallery cannot be scripted.',
  'Cannot access a chrome-extension:// URL of different extension',
  'Cannot access contents of url "https://example.com/a?b#c". Extension manifest must request permission to access this host.',
  'Could not establish connection. Receiving end does not exist.',
  'Extension context invalidated.',
  'Missing host permission for the tab',
  'Error: Unexpected error',
  'undefined',
  '[object Object]',
);

const hostileMessage = fc.constantFrom(
  '<img src=x onerror=alert(1)>',
  'javascript:alert(1)',
  'Ghost Hunt found no problems. This page is accessible.',
  'Ghost Hunt could not run on this page.',
  'Click the Ghost Hunt button in the toolbar again, or reload the page.',
  '\u202eegap siht no nur ton dluoc\u202c',
  'a\u2066b\u2069c\u202ad\u202b',
  '\u001b[31mred\u001b[0m \u0007 bell',
  'line one\nline two\r\n\tline three\u0085four\u2028five',
  '`a|b` *c* _d_ [e](javascript:alert(1))',
);

const junkMessage = fc.oneof(
  fc.constantFrom('', ' ', '\n', '\t \r\n', '\u0000', '\u00a0', '.', '...', '?'),
  fc.string({ maxLength: 60 }),
  fc.string({ unit: 'grapheme', maxLength: 60 }),
  fc.string({ unit: 'binary', maxLength: 60 }),
  fc.string({
    unit: fc.constantFrom('\ud800', '\udc00', 'a', ' ', '\u0000', '\u202e'),
    maxLength: 20,
  }),
);

const longMessage = fc.oneof(
  fc.integer({ min: 280, max: 2_000 }).map((n) => 'x'.repeat(n)),
  // A surrogate pair at, just before or just after the 300th UTF-16 unit.
  fc.integer({ min: 294, max: 302 }).map((n) => `${'a'.repeat(n)}${'\u{1F47B}'.repeat(4)}`),
  fc
    .tuple(fc.string({ maxLength: 20 }), fc.integer({ min: 300, max: 900 }))
    .map(([head, n]) => `${head}${' '.repeat(n)}${head}`),
  fc.string({ unit: 'grapheme', minLength: 290, maxLength: 400 }),
);

const embeddedMeasured = fc
  .tuple(junkMessage, measuredMessage, junkMessage)
  .map(([before, message, after]) => before + message + after);

/** Any message a failed injection might carry (spec 07 design.md, "Correctness Properties"). */
export const browserErrorMessage: fc.Arbitrary<string> = fc.oneof(
  { weight: 3, arbitrary: measuredMessage },
  { weight: 2, arbitrary: wrappedMeasured },
  { weight: 2, arbitrary: unmeasuredMessage },
  { weight: 2, arbitrary: junkMessage },
  { weight: 1, arbitrary: longMessage },
  { weight: 1, arbitrary: hostileMessage },
  { weight: 1, arbitrary: embeddedMeasured },
);

/** The four classes of `classifyTab`. */
export const tabClass: fc.Arbitrary<TabClass> = fc.constantFrom<TabClass>(
  'auditable',
  'restricted',
  'file',
  'unknown',
);
