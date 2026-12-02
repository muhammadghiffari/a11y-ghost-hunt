// @vitest-environment jsdom
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor } from '../../src/core/color';
import type { ContrastData } from '../../src/core/types';
import { BUILT_RECIPES } from '../../src/exorcism/plan';
import { contrastFg } from '../../src/exorcism/recipes/contrastFg';
import { imgAlt } from '../../src/exorcism/recipes/imgAlt';
import { RECIPES } from '../../src/exorcism/recipes/index';
import type { UserInput } from '../../src/exorcism/types';
import {
  formatInlineStyle,
  parseInlineStyle,
  setInlineDeclaration,
} from '../../src/exorcism/recipes/inlineStyle';
import type { Recipe } from '../../src/exorcism/recipes/recipe';
import {
  isNativelyFocusable,
  parseTabindex,
  tabindexFix,
} from '../../src/exorcism/recipes/tabindexFix';
import { fixViewportContent, viewportZoom } from '../../src/exorcism/recipes/viewportZoom';
import { scenarioGhost, viewportContent } from '../arbitraries';

const parser = new DOMParser();

/** Parses `markup` into the head (a meta) or the body and returns it, plus the document. */
function element(markup: string): { el: Element; doc: Document } {
  const inHead = markup.startsWith('<meta');
  const doc = parser.parseFromString(
    `<!doctype html><html><head>${inHead ? markup : ''}</head><body>${inHead ? '' : markup}</body></html>`,
    'text/html',
  );
  const el = inHead ? doc.head.firstElementChild : doc.body.firstElementChild;
  if (el === null) throw new Error(`no element in ${markup}`);
  return { el, doc };
}

function run(recipe: Recipe, markup: string, ruleId: string, contrast?: ContrastData) {
  const { el, doc } = element(markup);
  const ghost = scenarioGhost(ruleId, ['#x'], contrast);
  const changes = recipe.apply(el, { doc, ghost });
  return { el, changes, again: recipe.apply(el, { doc, ghost }) };
}

const bakery = (over: Partial<ContrastData> = {}): ContrastData => ({
  fgColor: '#c4b2a0',
  bgColor: '#fbf6ee',
  contrastRatio: 1.94,
  expectedContrastRatio: 4.5,
  ...over,
});

describe('inline style helper', () => {
  it.each([
    ['', []],
    ['color: red', [{ property: 'color', value: 'red' }]],
    [
      ' margin:0 ;COLOR : Blue !important;; ',
      [
        { property: 'margin', value: '0' },
        { property: 'COLOR', value: 'Blue !important' },
      ],
    ],
    [
      'background: url("a;b.png"); color: #777',
      [
        { property: 'background', value: 'url("a;b.png")' },
        { property: 'color', value: '#777' },
      ],
    ],
    [
      "content: ';'; x: url(a;b)",
      [
        { property: 'content', value: "';'" },
        { property: 'x', value: 'url(a;b)' },
      ],
    ],
    ['color; :x', [{ raw: 'color' }, { raw: ':x' }]],
  ])('parses %j', (style, parts) => {
    expect(parseInlineStyle(style)).toEqual(parts);
  });

  it('replaces the property in place and keeps every other declaration', () => {
    const { el } = element(
      '<p style="margin:0; COLOR: red; background: url(&quot;a;b.png&quot;); color: blue">x</p>',
    );
    const changes = setInlineDeclaration(el, 'color', '#123456', true, 'g');
    expect(el.getAttribute('style')).toBe(
      'margin: 0; color: #123456 !important; background: url("a;b.png")',
    );
    expect(changes).toEqual([
      {
        kind: 'attr',
        ghostId: 'g',
        selector: ':root > body:nth-child(2) > p:nth-child(1)',
        name: 'style',
        before: 'margin:0; COLOR: red; background: url("a;b.png"); color: blue',
        after: 'margin: 0; color: #123456 !important; background: url("a;b.png")',
      },
    ]);
  });

  it('appends to an element with no style, and reports nothing when the value is already there', () => {
    const { el } = element('<p>x</p>');
    expect(setInlineDeclaration(el, 'color', '#000000', true, 'g')[0]?.before).toBeNull();
    expect(el.getAttribute('style')).toBe('color: #000000 !important');
    expect(setInlineDeclaration(el, 'color', '#000000', true, 'g')).toEqual([]);
  });

  it('keeps custom properties apart by case', () => {
    const { el } = element('<p style="--Color: red">x</p>');
    setInlineDeclaration(el, 'color', 'blue', false, 'g');
    expect(el.getAttribute('style')).toBe('--Color: red; color: blue');
    expect(formatInlineStyle(parseInlineStyle('a:b;c:d'))).toBe('a: b; c: d');
  });
});

describe('contrastFg (R2.1)', () => {
  it('sets the nearest passing same-hue color with !important, after the other declarations', () => {
    const { el, changes, again } = run(
      contrastFg,
      '<p id="x" class="tagline" style="margin: 0">Bread</p>',
      'color-contrast',
      bakery(),
    );
    const style = el.getAttribute('style') ?? '';
    const hex = /^margin: 0; color: (#[0-9a-f]{6}) !important$/.exec(style)?.[1] ?? '';
    const color = parseColor(hex);
    const bg = parseColor('#fbf6ee');
    expect(color.ok && bg.ok && contrastRatio(color.value, bg.value)).toBeGreaterThanOrEqual(4.5);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ name: 'style', before: 'margin: 0', after: style });
    expect(again).toEqual([]);
  });

  it('changes nothing when the color already meets the target, or the data is unusable', () => {
    expect(
      run(
        contrastFg,
        '<p id="x">a</p>',
        'color-contrast',
        bakery({ fgColor: '#767676', bgColor: '#ffffff' }),
      ).changes,
    ).toEqual([]);
    expect(run(contrastFg, '<p id="x">a</p>', 'color-contrast').changes).toEqual([]);
    expect(
      run(contrastFg, '<p id="x">a</p>', 'color-contrast', bakery({ fgColor: 'transparent' }))
        .changes,
    ).toEqual([]);
    expect(
      run(
        contrastFg,
        '<p id="x">a</p>',
        'color-contrast',
        bakery({ fgColor: '#999999', bgColor: '#777777', expectedContrastRatio: 7 }),
      ).changes,
    ).toEqual([]);
  });

  it('replaces an inline color that is already there', () => {
    const { el } = run(
      contrastFg,
      '<p id="x" style="color: #999999; font-weight: bold">a</p>',
      'color-contrast',
      bakery({ fgColor: '#999999', bgColor: '#ffffff' }),
    );
    expect(el.getAttribute('style')).toMatch(/^color: #[0-9a-f]{6} !important; font-weight: bold$/);
  });
});

describe('viewportZoom (R2.3)', () => {
  it.each([
    ['width=device-width, user-scalable=no', 'width=device-width'],
    [
      'width=device-width; initial-scale=1; maximum-scale=1; User-Scalable=0',
      'width=device-width, initial-scale=1',
    ],
    [
      'MAXIMUM-SCALE = 1.0,width=device-width,,initial-scale=1',
      'width=device-width, initial-scale=1',
    ],
    ['user-scalable=no', ''],
  ])('%j becomes %j', (content, fixed) => {
    const { el, changes, again } = run(
      viewportZoom,
      `<meta name="viewport" content="${content}">`,
      'meta-viewport',
    );
    expect(el.getAttribute('content')).toBe(fixed);
    expect(changes).toEqual([
      {
        kind: 'attr',
        ghostId: 'meta-viewport::#x',
        selector: ':root > head:nth-child(1) > meta:nth-child(1)',
        name: 'content',
        before: content,
        after: fixed,
      },
    ]);
    expect(again).toEqual([]);
  });

  it('leaves a viewport that already allows zoom, and any other meta, alone', () => {
    expect(
      run(
        viewportZoom,
        '<meta name="viewport" content="width=device-width,initial-scale=1">',
        'meta-viewport',
      ).changes,
    ).toEqual([]);
    expect(
      run(viewportZoom, '<meta name="description" content="user-scalable=no">', 'meta-viewport')
        .changes,
    ).toEqual([]);
  });
});

describe('tabindexFix (R2.4)', () => {
  it.each([
    ['<a id="x" href="#m" tabindex="3">Menu</a>', null],
    ['<button id="x" tabindex="1">Go</button>', null],
    ['<input id="x" tabindex="2">', null],
    ['<input id="x" type=" hidden " tabindex="2">', null],
    ['<select id="x" tabindex="4"><option>a</option></select>', null],
    ['<textarea id="x" tabindex="5"></textarea>', null],
    ['<details><summary id="x" tabindex="6">More</summary></details>', null],
    ['<a id="x" tabindex="3">No href</a>', '0'],
    ['<div id="x" tabindex="2">Card</div>', '0'],
    ['<input id="x" type="HIDDEN" tabindex="2">', '0'],
    ['<span id="x" tabindex=" +7x">Odd value</span>', '0'],
  ])('%s ends with tabindex %j', (markup, after) => {
    const doc = parser.parseFromString(`<body>${markup}</body>`, 'text/html');
    const el = doc.getElementById('x');
    if (el === null) throw new Error(markup);
    const ghost = scenarioGhost('tabindex', ['#x']);
    const changes = tabindexFix.apply(el, { doc, ghost });
    expect(el.getAttribute('tabindex')).toBe(after);
    expect(changes).toHaveLength(1);
    expect(tabindexFix.apply(el, { doc, ghost })).toEqual([]);
  });

  it.each(['0', '-1', 'x', '', ' -3'])('leaves tabindex %j alone', (value) => {
    expect(run(tabindexFix, `<div id="x" tabindex="${value}">a</div>`, 'tabindex').changes).toEqual(
      [],
    );
  });

  it('parses tabindex like the browser does', () => {
    expect(parseTabindex('3')).toBe(3);
    expect(parseTabindex('  +4')).toBe(4);
    expect(parseTabindex('2abc')).toBe(2);
    expect(parseTabindex('-1')).toBe(-1);
    expect(parseTabindex('x1')).toBeNull();
    expect(parseTabindex('')).toBeNull();
  });
});

describe('auto recipes: properties', () => {
  it('Property 6: Viewport fix removes only the blocking declarations', () => {
    // Feature: 03-exorcism, Property 6
    // Validates: Requirements 2.3
    const parts = (s: string): string[] =>
      s
        .split(/[,;]/)
        .map((p) => p.trim())
        .filter((p) => p !== '');
    const blocking = (p: string): boolean =>
      ['user-scalable', 'maximum-scale'].includes((p.split('=')[0] ?? '').trim().toLowerCase());
    fc.assert(
      fc.property(viewportContent, (content) => {
        const fixed = fixViewportContent(content);
        expect(parts(fixed).some(blocking)).toBe(false);
        expect(parts(fixed)).toEqual(parts(content).filter((p) => !blocking(p)));
        expect(fixViewportContent(fixed)).toBe(fixed);
      }),
    );
  });

  it('Property 7: Tabindex fix never leaves a positive value', () => {
    // Feature: 03-exorcism, Property 7
    // Validates: Requirements 2.4
    const markup = fc
      .tuple(
        fc.constantFrom(
          'a href="#t"',
          'a',
          'area href="#t"',
          'button',
          'input',
          'input type="hidden"',
          'select',
          'textarea',
          'div',
          'span',
          'li',
          'img src="data:,"',
        ),
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.constantFrom('', ' ', '+', ' +'),
        fc.constantFrom('', 'px', '.5'),
      )
      .map(([tag, n, lead, tail]) => ({ tag, value: `${lead}${String(n)}${tail}` }));
    fc.assert(
      fc.property(markup, ({ tag, value }) => {
        const doc = parser.parseFromString(
          `<body><map><${tag} id="x" tabindex="${value}"></map></body>`,
          'text/html',
        );
        const el = doc.getElementById('x');
        if (el === null) throw new Error(tag);
        tabindexFix.apply(el, { doc, ghost: scenarioGhost('tabindex', ['#x']) });
        const after = el.getAttribute('tabindex');
        if (isNativelyFocusable(el)) expect(after).toBeNull();
        else expect(after).toBe('0');
      }),
    );
  });
});

describe('imgAlt (R3.1 to R3.3)', () => {
  function alt(markup: string, input?: UserInput) {
    const { el, doc } = element(markup);
    const ghost = scenarioGhost('image-alt', ['#x']);
    const ctx = input === undefined ? { doc, ghost } : { doc, ghost, input };
    const changes = imgAlt.apply(el, ctx);
    return { el, changes, again: imgAlt.apply(el, ctx) };
  }

  it('writes exactly the trimmed text the user typed', () => {
    const { el, changes, again } = alt('<img id="x" src="data:,">', {
      text: '  A dark loaf, "sighing" & warm \n',
    });
    expect(el.getAttribute('alt')).toBe('A dark loaf, "sighing" & warm');
    expect(changes).toEqual([
      {
        kind: 'attr',
        ghostId: 'image-alt::#x',
        selector: ':root > body:nth-child(2) > img:nth-child(1)',
        name: 'alt',
        before: null,
        after: 'A dark loaf, "sighing" & warm',
      },
    ]);
    expect(again).toEqual([]);
  });

  it('writes alt="" only for "Decorative image"', () => {
    expect(alt('<img id="x" src="data:,">', { decorative: true }).el.getAttribute('alt')).toBe('');
  });

  it.each([
    ['no input at all', undefined],
    ['blank text', { text: '   ' }],
    ['text over 200 characters', { text: 'x'.repeat(201) }],
  ])('changes nothing for %s (the tool never invents alt text)', (_, input) => {
    const { el, changes } = alt('<img id="x" src="data:,">', input);
    expect(el.hasAttribute('alt')).toBe(false);
    expect(changes).toEqual([]);
  });

  it('changes nothing on an element that is not an img', () => {
    expect(alt('<div id="x">a</div>', { text: 'A loaf' }).changes).toEqual([]);
  });
});

describe('recipe registry', () => {
  it('ships exactly the built recipes', () => {
    expect([...RECIPES.keys()].sort()).toEqual([...BUILT_RECIPES].sort());
    for (const [id, recipe] of RECIPES) expect(recipe.id).toBe(id);
  });
});
