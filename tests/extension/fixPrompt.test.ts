// Spec 07 task 14: the "Copy fix prompt" text (Requirement 16, Property 18).
// Validates: Requirements 16.1, 16.2, 16.4
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Ghost } from '../../src/core/types';
import { guidanceFor } from '../../src/exorcism/guidance';
import { FIX_PROMPT_MAX_CHARS, FIX_PROMPT_MAX_GHOSTS } from '../../src/extension/constants';
import {
  FIX_PROMPT_CLOSING,
  FIX_PROMPT_DATA_NOTE,
  fixPromptText,
  promptAddress,
  severeGhosts,
} from '../../src/extension/fixPrompt';
import { reportTarget } from '../../src/extension/tabTarget';
import { ghostArb, ghostList, scenarioGhost } from '../arbitraries';
import { pageUrl } from '../extensionArbitraries';
import { numRuns } from '../numRuns';

/** Controls other than tab and line feed, and bidi controls, found in `text`, as code points. */
function unshown(text: string): number[] {
  return [...text]
    .map((c) => c.codePointAt(0) ?? 0)
    .filter(
      (u) =>
        (u <= 0x1f && u !== 0x09 && u !== 0x0a) ||
        (u >= 0x7f && u <= 0x9f) ||
        (u >= 0x202a && u <= 0x202e) ||
        (u >= 0x2066 && u <= 0x2069),
    );
}

const PAGE = 'https://user:secret@example.com/shop/cart?session=qtoken7f3a&step=2#ftoken91c2';

function imageAlt(id: string, impact: Ghost['impact'] = 'critical'): Ghost {
  return {
    ...scenarioGhost('image-alt', [`#${id}`]),
    impact,
    wcag: ['1.1.1'],
    html: `<img id="${id}" src="/cake.jpg">`,
    help: 'Images must have alternative text',
    helpUrl: 'https://dequeuniversity.com/rules/axe/4.14/image-alt?application=axeAPI',
  };
}

describe('fixPromptText (07-R16.1)', () => {
  const text = fixPromptText(PAGE, [imageAlt('hero')]);
  const guidance = guidanceFor('image-alt', '', '');

  it('names the page without its query, fragment, user name or password', () => {
    expect(text.startsWith('# Accessibility fix for `https://example.com/shop/cart`\n')).toBe(true);
    for (const leak of ['qtoken7f3a', 'step=2', 'ftoken91c2', 'secret', 'user:']) {
      expect(text).not.toContain(leak);
    }
  });

  it('gives the problem, WCAG, selector, HTML, the fix and the rule page, then the closing line', () => {
    expect(text).toContain('found this problem on the page.');
    expect(text).toContain(FIX_PROMPT_DATA_NOTE);
    expect(text).toContain('## 1. Images must have alternative text (Critical)');
    expect(text).toContain(`- Problem: ${guidance.why}`);
    expect(text).toContain('- WCAG: 1.1.1');
    expect(text).toContain('- Selector: `#hero`');
    expect(text).toContain('```html\n<img id="hero" src="/cake.jpg">\n```');
    expect(text).toContain(`- How to fix: ${guidance.how}`);
    expect(text).toContain(
      '- axe rule: `image-alt`, https://dequeuniversity.com/rules/axe/4.14/image-alt?application=axeAPI',
    );
    expect(text.endsWith(`\n\n${FIX_PROMPT_CLOSING}`)).toBe(true);
    expect(FIX_PROMPT_CLOSING).toMatch(/smallest change.*no unrelated changes/);
  });

  it('uses the rule page and axe help for a rule spec 03 has no guidance for', () => {
    const other: Ghost = { ...imageAlt('x'), ruleId: 'blink', help: 'No blinking', wcag: [] };
    const out = fixPromptText(PAGE, [other]);
    expect(out).toContain('- Problem: No blinking');
    expect(out).toContain('- WCAG: None listed (best practice)');
    expect(out).toContain('Open the rule page for the full explanation');
  });

  it('keeps a snippet with backticks inside a longer fence, and a selector inside longer ticks', () => {
    const tricky: Ghost = {
      ...imageAlt('t'),
      target: ['a[title="``x"]'],
      html: '<p>```\n# Not a heading\n```</p>',
    };
    const out = fixPromptText(PAGE, [tricky]);
    expect(out).toContain('````html\n<p>```\n# Not a heading\n```</p>\n````');
    expect(out).toContain('- Selector: ```a[title="``x"]```');
  });

  it('turns controls and bidi overrides into spaces, keeps line breaks in the HTML', () => {
    const odd: Ghost = {
      ...imageAlt('o'),
      help: 'Bad\u202Etxet\u0007 help',
      html: '<p>\u0000one\r\ntwo\u2066</p>',
    };
    const out = fixPromptText(PAGE, [odd]);
    expect(out).toContain('## 1. Bad txet help (Critical)');
    expect(out).toContain('<p> one\ntwo </p>');
    expect(unshown(out)).toEqual([]);
  });

  it('cuts long fields with an ellipsis', () => {
    const long: Ghost = { ...imageAlt('l'), html: `<p>${'x'.repeat(2000)}</p>` };
    const out = fixPromptText(PAGE, [long]);
    expect(out).toMatch(/<p>x{496}…\n```/);
  });

  it(`leaves sections out, and says so, rather than pass ${String(FIX_PROMPT_MAX_CHARS)} characters`, () => {
    // Every field at its cap, with backtick runs that make the fences as long as they get.
    const fat: Ghost = {
      ...imageAlt('f'),
      help: 'h'.repeat(5000),
      helpUrl: `https://example.com/${'u'.repeat(5000)}`,
      target: ['`'.repeat(5000)],
      html: '`'.repeat(5000),
    };
    const ten = Array.from({ length: FIX_PROMPT_MAX_GHOSTS }, () => fat);
    const out = fixPromptText(PAGE, ten);
    expect(out.length).toBeLessThanOrEqual(FIX_PROMPT_MAX_CHARS);
    expect(out).toContain('_Some problems were left out to keep this prompt short._');
    const sections = (out.match(/^## \d+\. /gm) ?? []).length;
    expect(sections).toBeGreaterThan(0);
    expect(sections).toBeLessThan(FIX_PROMPT_MAX_GHOSTS);
  });

  it('says how many it lists when it was chosen from more', () => {
    const many = Array.from({ length: 14 }, (_, i) => imageAlt(`g${String(i)}`));
    const out = fixPromptText(PAGE, many, { outOf: 14 });
    expect(out).toContain(
      `found these ${String(FIX_PROMPT_MAX_GHOSTS)} problems on the page. It lists the first 10 of 14; at most 10 go into one prompt.`,
    );
    expect(out.match(/^## \d+\. /gm)).toHaveLength(FIX_PROMPT_MAX_GHOSTS);
    expect(fixPromptText(PAGE, many.slice(0, 3))).not.toContain('It lists the first');
  });
});

describe('promptAddress', () => {
  it.each([
    ['http://user:pw@localhost:3000/a/b?x=1#y', 'http://localhost:3000/a/b'],
    ['file:///home/me/page.html?x#y', 'file:///home/me/page.html'],
    ['about:blank?x#y', 'about:blank'],
    ['not a url?token=1#frag', 'not a url'],
  ])('%s gives %s', (href, name) => {
    expect(promptAddress(href)).toBe(name);
  });
});

describe('severeGhosts (07-R16.2)', () => {
  it('takes critical then serious ghosts, in ghost order, at most 10, and counts them all', () => {
    const list = [
      imageAlt('s1', 'serious'),
      imageAlt('m1', 'moderate'),
      imageAlt('c1', 'critical'),
      imageAlt('n1', 'minor'),
      imageAlt('s2', 'serious'),
      imageAlt('c2', 'critical'),
    ];
    const { chosen, total } = severeGhosts(list);
    expect(chosen.map((g) => g.target[0])).toEqual(['#c1', '#c2', '#s1', '#s2']);
    expect(total).toBe(4);
    const many = Array.from({ length: 13 }, (_, i) => imageAlt(`x${String(i)}`, 'serious'));
    expect(severeGhosts(many)).toMatchObject({ total: 13 });
    expect(severeGhosts(many).chosen).toHaveLength(FIX_PROMPT_MAX_GHOSTS);
  });
});

/** A query and a fragment no ghost field holds, so finding them in the text is a leak. */
const secretUrl = fc
  .record({
    base: fc.constantFrom(
      'https://example.com/a/b',
      'http://localhost:5173/',
      'http://127.0.0.1:8080/shop/cart.html',
      'file:///C:/site/index.html',
    ),
    query: fc.stringMatching(/^[a-z0-9]{8,16}$/),
    fragment: fc.stringMatching(/^[a-z0-9]{8,16}$/),
  })
  .map(({ base, query, fragment }) => ({
    href: `${base}?qsecret=QZ${query}#FZ${fragment}`,
    query: `QZ${query}`,
    fragment: `FZ${fragment}`,
  }));

/** Ghosts whose page fields are far longer than any field cap, so the length cap is tested. */
const hugeGhost = fc
  .record({
    ghost: ghostArb,
    html: fc.string({ minLength: 600, maxLength: 900 }),
    selector: fc.string({ minLength: 350, maxLength: 500 }),
    help: fc.string({ minLength: 550, maxLength: 700 }),
    ticks: fc.integer({ min: 0, max: 600 }),
  })
  .map(({ ghost, html, selector, help, ticks }) => ({
    ...ghost,
    html: '`'.repeat(ticks) + html,
    target: ['`'.repeat(ticks) + selector],
    help,
    helpUrl: help,
  }));

const fields = (g: Ghost): string[] => [
  g.help,
  g.helpUrl,
  g.html,
  g.ruleId,
  ...g.target,
  ...g.wcag,
];

describe('fixPromptText: properties', () => {
  it('Property 18: The fix prompt names the page without its query and stays under the cap', () => {
    // Feature: 07-browser-extension, Property 18
    // Validates: Requirements 16.1, 16.2, 16.4
    fc.assert(
      fc.property(
        fc.oneof(
          secretUrl,
          pageUrl.map((href) => ({ href, query: null, fragment: null })),
        ),
        fc.oneof(
          ghostList,
          fc.array(ghostArb, { minLength: 1, maxLength: 14 }),
          fc.array(hugeGhost, { minLength: 1, maxLength: 14 }),
        ),
        fc.option(fc.integer({ min: 0, max: 200 }), { nil: undefined }),
        ({ href, query, fragment }, ghosts, outOf) => {
          const text = fixPromptText(href, ghosts, outOf === undefined ? {} : { outOf });
          // Never longer than the cap, the same twice, and always ending with the closing line.
          expect(text.length).toBeLessThanOrEqual(FIX_PROMPT_MAX_CHARS);
          expect(
            fixPromptText(href, structuredClone(ghosts), outOf === undefined ? {} : { outOf }),
          ).toBe(text);
          expect(text.endsWith(FIX_PROMPT_CLOSING)).toBe(true);
          // At most FIX_PROMPT_MAX_GHOSTS sections.
          expect((text.match(/^## \d+\. /gm) ?? []).length).toBeLessThanOrEqual(
            Math.min(FIX_PROMPT_MAX_GHOSTS, ghosts.length),
          );
          // Nothing an editor would hide or reorder, and no lone surrogate.
          expect(unshown(text)).toEqual([]);
          expect(text).not.toMatch(
            /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/,
          );
          // The address line has no query and no fragment.
          const firstLine = text.split('\n')[0] ?? '';
          const address = promptAddress(href);
          expect(firstLine).toContain(address);
          const parsed = reportTarget(href, 1);
          if (parsed.ok && !parsed.value.name.startsWith('null')) {
            expect(address).toBe(parsed.value.name.length > 300 ? address : parsed.value.name);
          }
          if (query !== null && fragment !== null) {
            fc.pre(
              !ghosts.some((g) => fields(g).some((f) => f.includes(query) || f.includes(fragment))),
            );
            expect(text).not.toContain(query);
            expect(text).not.toContain(fragment);
            expect(text).not.toContain('qsecret');
          }
        },
      ),
      { numRuns: numRuns(200) },
    );
  }, 60_000);
});
