// Spec 07 design.md, side panel step 1: the panel's tab id and its "Page:" line.
// Validates: Requirements 4.3, 5.2
import { describe, expect, it } from 'vitest';
import { tabIdFromSearch, tabPageName } from '../../../../src/extension/panel/state/usePanelTab';

describe('tabIdFromSearch', () => {
  it.each([
    ['?tab=7', 7],
    ['?tab=123456789', 123456789],
    ['?other=1&tab=42', 42],
  ])('reads %s as %d', (search, id) => {
    expect(tabIdFromSearch(search)).toBe(id);
  });

  it.each([
    '',
    '?tab=',
    '?tab=0',
    '?tab=-3',
    '?tab=07',
    '?tab=1.5',
    '?tab=abc',
    '?tab=99999999999999999',
  ])('gives null for %j', (search) => {
    expect(tabIdFromSearch(search)).toBeNull();
  });
});

describe('tabPageName: reportTarget, for auditable and file tabs only', () => {
  it.each([
    ['http://user:pw@localhost:3000/a/b?x=1#y', 'http://localhost:3000/a/b'],
    ['https://example.com/shop/cart?session=abc', 'https://example.com/shop/cart'],
    ['http://127.0.0.1:41731/cursed-bakery.html#menu', 'http://127.0.0.1:41731/cursed-bakery.html'],
    ['file:///home/me/page.html?q=1', 'file:///home/me/page.html'],
  ])('names %s as %s', (url, name) => {
    expect(tabPageName(url)).toBe(name);
  });

  it.each([
    ['a restricted scheme', 'chrome://extensions/'],
    ['about:blank', 'about:blank'],
    ['an extension store', 'https://chromewebstore.google.com/detail/x'],
    ['another scheme (restricted, fail closed)', 'data:text/html,<p>hi</p>'],
    ['an address that does not parse (unknown)', 'not a url'],
  ])('gives no name for %s', (_label, url) => {
    expect(tabPageName(url)).toBeNull();
  });

  it('gives no name when the browser does not show the address', () => {
    expect(tabPageName(undefined)).toBeNull();
  });
});
