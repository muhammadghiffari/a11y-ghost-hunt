import fc from 'fast-check';
import { RESTRICTED_SCHEMES } from '../src/extension/constants';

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
