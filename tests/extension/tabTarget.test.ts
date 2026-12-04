import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { RESTRICTED_SCHEMES, RESTRICTED_STORES } from '../../src/extension/constants';
import { classifyTab, reportTarget } from '../../src/extension/tabTarget';
import { pageUrl } from '../extensionArbitraries';

function parse(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

/** Viewport widths, including the ones a broken page or a test could hand over. */
const innerWidth = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 1, max: 8000 }) },
  { weight: 2, arbitrary: fc.double() },
  {
    weight: 1,
    arbitrary: fc.constantFrom(
      0,
      -0,
      0.49,
      0.5,
      1.5,
      -1,
      1e20,
      Number.MAX_SAFE_INTEGER,
      Number.MAX_SAFE_INTEGER + 2,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ),
  },
);

const TAB_CLASSES = ['auditable', 'restricted', 'file', 'unknown'];

/** RESTRICTED_STORES matched on the host (a trailing dot ignored) and a path prefix in any case. */
function matchesStore(url: URL): boolean {
  const host = url.hostname.replace(/\.$/, '');
  return RESTRICTED_STORES.some(
    (s) => host === s.host && url.pathname.toLowerCase().startsWith(s.pathPrefix),
  );
}

describe('classifyTab: properties', () => {
  it('Property 9: Restricted pages are never injected', () => {
    // Feature: 07-browser-extension, Property 9
    // Validates: Requirements 7.1
    // This covers classifyTab. "The panel's injection step is never called for a restricted tab"
    // is the panel's half (usePanelAudit, task 2.9) and is tested there.
    const anyInput = fc.oneof(
      { weight: 6, arbitrary: pageUrl },
      { weight: 1, arbitrary: fc.string({ unit: 'grapheme', maxLength: 60 }) },
      { weight: 1, arbitrary: fc.constant(undefined) },
    );
    fc.assert(
      fc.property(anyInput, (input) => {
        const tabClass = classifyTab(input);
        expect(TAB_CLASSES).toContain(tabClass);

        const url = input === undefined ? null : parse(input);
        if (url === null) {
          expect(tabClass).toBe('unknown');
          return;
        }
        const scheme = url.protocol;
        if ((RESTRICTED_SCHEMES as readonly string[]).includes(scheme)) {
          expect(tabClass).toBe('restricted');
        }
        if (matchesStore(url) && (scheme === 'http:' || scheme === 'https:')) {
          expect(tabClass).toBe('restricted');
        }
        if (scheme !== 'http:' && scheme !== 'https:' && scheme !== 'file:') {
          expect(tabClass).toBe('restricted');
        }
        if (scheme === 'file:') expect(tabClass).toBe('file');
        if (tabClass === 'auditable') {
          expect(['http:', 'https:']).toContain(scheme);
          expect(matchesStore(url)).toBe(false);
        }
        if ((scheme === 'http:' || scheme === 'https:') && !matchesStore(url)) {
          expect(tabClass).toBe('auditable');
        }
      }),
    );
  });
});

describe('reportTarget: properties', () => {
  it('Property 7: The report target is origin plus path at a positive whole width', () => {
    // Feature: 07-browser-extension, Property 7
    // Validates: Requirements 5.2
    fc.assert(
      fc.property(pageUrl, innerWidth, (href, width) => {
        // A throw fails the property, so "never throws" needs no extra assertion.
        const target = reportTarget(href, width);
        const url = parse(href);
        if (url === null) {
          expect(target).toEqual({ ok: false, error: 'INVALID_URL' });
          return;
        }
        if (!target.ok) throw new Error(`no target for ${href}`);
        const { name, width: whole } = target.value;

        const expected =
          url.protocol === 'file:' ? `file://${url.pathname}` : url.origin + url.pathname;
        expect(name).toBe(expected);
        expect(name).not.toContain('?');
        expect(name).not.toContain('#');
        // The part before the path is scheme, host and port only: user info would need an "@".
        expect(name.endsWith(url.pathname)).toBe(true);
        expect(name.slice(0, name.length - url.pathname.length)).not.toContain('@');

        expect(Number.isSafeInteger(whole)).toBe(true);
        expect(whole).toBeGreaterThanOrEqual(1);
        if (Number.isFinite(width) && width >= 1 && width <= Number.MAX_SAFE_INTEGER) {
          expect(Math.abs(whole - width)).toBeLessThanOrEqual(0.5);
        }
      }),
    );
  });
});

describe('reportTarget (07-R5.2)', () => {
  it('drops user info, query and fragment: the design example', () => {
    expect(reportTarget('http://user:pw@localhost:3000/a/b?x=1#y', 1366)).toEqual({
      ok: true,
      value: { name: 'http://localhost:3000/a/b', width: 1366 },
    });
  });

  it.each([
    ['https://example.com/shop/cart', 'https://example.com/shop/cart'],
    ['https://example.com', 'https://example.com/'],
    ['https://EXAMPLE.com:443/A?b', 'https://example.com/A'],
    ['http://[::1]:8080/p#x', 'http://[::1]:8080/p'],
    ['https://caf\u00e9.test/men\u00fc', 'https://xn--caf-dma.test/men%C3%BC'],
    ['https://example.com/a%3Fb', 'https://example.com/a%3Fb'],
  ])('names %s as %s', (href, name) => {
    expect(reportTarget(href, 800)).toEqual({ ok: true, value: { name, width: 800 } });
  });

  it('names a file page file:// plus its path', () => {
    expect(reportTarget('file:///home/ada/page.html?draft#top', 1280)).toEqual({
      ok: true,
      value: { name: 'file:///home/ada/page.html', width: 1280 },
    });
    expect(reportTarget('file://server/share/x.html', 1280)).toEqual({
      ok: true,
      value: { name: 'file:///share/x.html', width: 1280 },
    });
  });

  it.each([
    [1366, 1366],
    [1366.4, 1366],
    [1366.5, 1367],
    [0.4, 1],
    [0, 1],
    [-0, 1],
    [-200, 1],
    [Number.NaN, 1],
    [Number.POSITIVE_INFINITY, 1],
    [Number.NEGATIVE_INFINITY, 1],
    [1e20, Number.MAX_SAFE_INTEGER],
  ])('gives width %s as %s', (innerWidth, width) => {
    const target = reportTarget('https://example.com/', innerWidth);
    expect(target).toEqual({ ok: true, value: { name: 'https://example.com/', width } });
  });

  it.each(['', 'not a url', '/relative', 'http://exa mple.com', 'https://[::1'])(
    'refuses %j without throwing',
    (href) => {
      expect(reportTarget(href, 1280)).toEqual({ ok: false, error: 'INVALID_URL' });
    },
  );
});

describe('classifyTab (07-R7.1)', () => {
  it('has a restricted case for every scheme in RESTRICTED_SCHEMES', () => {
    for (const scheme of RESTRICTED_SCHEMES) {
      expect(classifyTab(`${scheme}//x/y`), scheme).toBe('restricted');
      expect(classifyTab(`${scheme.toUpperCase()}//x/y`), scheme).toBe('restricted');
    }
  });

  it.each([
    // Each restricted scheme, as the browser shows it.
    ['chrome://settings/', 'restricted'],
    ['chrome-extension://abcdefghijklmnopabcdefghijklmnop/panel.html?tab=3', 'restricted'],
    ['chrome-search://local-ntp/local-ntp.html', 'restricted'],
    ['chrome-untrusted://print/', 'restricted'],
    ['devtools://devtools/bundled/inspector.html', 'restricted'],
    ['edge://extensions/', 'restricted'],
    ['view-source:https://example.com/', 'restricted'],
    ['about:blank', 'restricted'],
    ['about:srcdoc', 'restricted'],
    // The stores.
    ['https://chromewebstore.google.com/', 'restricted'],
    ['https://chromewebstore.google.com/detail/abc?hl=en', 'restricted'],
    ['https://ChromeWebStore.Google.com./detail/abc', 'restricted'],
    ['https://chrome.google.com/webstore/detail/abc', 'restricted'],
    ['https://chrome.google.com/WebStore', 'restricted'],
    ['http://chrome.google.com:8080/webstore', 'restricted'],
    ['https://microsoftedge.microsoft.com/addons/detail/abc', 'restricted'],
    ['https://u:p@microsoftedge.microsoft.com/addons', 'restricted'],
    // Near misses of the stores are ordinary pages.
    ['https://chrome.google.com/', 'auditable'],
    ['https://chrome.google.com/intl/en/chrome/', 'auditable'],
    ['https://microsoftedge.microsoft.com/', 'auditable'],
    ['https://chromewebstore.google.com.evil.test/', 'auditable'],
    ['https://evilchromewebstore.google.com/', 'auditable'],
    ['https://google.com/webstore', 'auditable'],
    // Ordinary pages, localhost and IP hosts included.
    ['https://example.com/shop?x=1#y', 'auditable'],
    ['http://localhost:3000/', 'auditable'],
    ['http://127.0.0.1:5173/app/', 'auditable'],
    ['http://[::1]:8080/', 'auditable'],
    ['https://[2001:db8::1]/a', 'auditable'],
    ['HTTPS://EXAMPLE.COM/', 'auditable'],
    // Files.
    ['file:///home/ada/page.html', 'file'],
    ['file://server/share/x.html', 'file'],
    // Every other scheme fails closed.
    ['data:text/html,<h1>hi</h1>', 'restricted'],
    ['blob:https://example.com/0b0c7d1e', 'restricted'],
    ['javascript:alert(1)', 'restricted'],
    ['ftp://example.com/a', 'restricted'],
    ['ws://example.com/', 'restricted'],
    ['mailto:ada@example.com', 'restricted'],
    ['filesystem:https://example.com/temporary/a', 'restricted'],
    ['moz-extension://x/panel.html', 'restricted'],
    // Not visible or not a URL.
    ['', 'unknown'],
    ['not a url', 'unknown'],
    ['example.com', 'unknown'],
    ['http://exa mple.com', 'unknown'],
  ] as const)('classifies %s as %s', (url, expected) => {
    expect(classifyTab(url)).toBe(expected);
  });

  it('treats a URL it cannot see as unknown', () => {
    expect(classifyTab(undefined)).toBe('unknown');
  });
});
