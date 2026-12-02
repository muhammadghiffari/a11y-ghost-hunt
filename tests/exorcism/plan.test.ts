// @vitest-environment jsdom
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildAuditDocument } from '../../src/core/srcdoc';
import type { ContrastData } from '../../src/core/types';
import { BUILT_RECIPES, RECIPE_TABLE, planExorcism, tableMode } from '../../src/exorcism/plan';
import { badTarget, exorcismScenario, SCENARIO_RULES, scenarioGhost } from '../arbitraries';

const parser = new DOMParser();
const PAGE =
  '<!doctype html><html><head><meta charset="utf-8"><meta id="vp" name="viewport" content="width=device-width, user-scalable=no"><meta id="desc" name="description" content="x"></head>' +
  '<body><p id="tagline" style="margin: 0">Bread</p><img id="loaf" src="data:,"><div id="box" tabindex="3">Box</div><ul id="menu"><li>a</li></ul></body></html>';
const doc = (): Document => buildAuditDocument(PAGE, parser);
const contrast = (over: Partial<ContrastData> = {}): ContrastData => ({
  fgColor: '#c4b2a0',
  bgColor: '#fbf6ee',
  contrastRatio: 1.94,
  expectedContrastRatio: 4.5,
  ...over,
});

describe('recipe table (R1.2)', () => {
  it('follows the cheatsheet: auto, assisted, and manual for everything else', () => {
    for (const id of [
      'color-contrast',
      'link-in-text-block',
      'meta-viewport',
      'tabindex',
      'scrollable-region-focusable',
    ]) {
      expect(tableMode(id), id).toBe('auto');
    }
    for (const id of [
      'html-has-lang',
      'document-title',
      'image-alt',
      'button-name',
      'link-name',
      'select-name',
      'label',
    ]) {
      expect(tableMode(id), id).toBe('assisted');
    }
    for (const id of ['list', 'heading-order', 'aria-roles', 'constructor', '']) {
      expect(tableMode(id), id).toBe('manual');
    }
    expect(RECIPE_TABLE.size).toBe(12);
  });

  it('ships the MVP recipes only: contrast, viewport, tabindex, alt text', () => {
    expect([...BUILT_RECIPES].sort()).toEqual([
      'contrast-fg',
      'img-alt',
      'tabindex-fix',
      'viewport-zoom',
    ]);
  });
});

describe('planExorcism (R1.1 to R1.4)', () => {
  it('plans the built recipes with their title, description and input', () => {
    const ghosts = [
      scenarioGhost('color-contrast', ['#tagline'], contrast()),
      scenarioGhost('meta-viewport', ['#vp']),
      scenarioGhost('tabindex', ['#box']),
      scenarioGhost('image-alt', ['#loaf']),
      scenarioGhost('list', ['#menu']),
    ];
    const plan = planExorcism(ghosts, doc());
    expect(plan.map((p) => [p.ghostId, p.mode, p.recipeId])).toEqual([
      ['color-contrast::#tagline', 'auto', 'contrast-fg'],
      ['meta-viewport::#vp', 'auto', 'viewport-zoom'],
      ['tabindex::#box', 'auto', 'tabindex-fix'],
      ['image-alt::#loaf', 'assisted', 'img-alt'],
      ['list::#menu', 'manual', null],
    ]);
    expect(plan[3]?.input).toEqual({
      kind: 'alt',
      label: 'Alternative text',
      maxLength: 200,
      allowDecorative: true,
    });
    expect(plan[3]?.title).toBe('Describe the image');
    expect(plan[4]?.reason).toBeUndefined();
    // The plan never prefills alt text: the tool does not write text for the user.
    expect(plan.every((p) => p.prefill === undefined)).toBe(true);
  });

  it.each([
    ['missing contrast data', undefined, 'axe reported no colors'],
    ['unreadable colors', contrast({ fgColor: 'transparent' }), 'could not be read'],
    ['no target ratio', contrast({ expectedContrastRatio: Number.NaN }), 'no contrast ratio'],
    [
      'an unreachable target',
      contrast({ fgColor: '#999999', bgColor: '#777777', expectedContrastRatio: 7 }),
      'No lightness of this hue reaches 7:1 on #777777',
    ],
  ])('downgrades color-contrast with %s to manual (R1.4, R2.1)', (_, data, reason) => {
    const [item] = planExorcism([scenarioGhost('color-contrast', ['#tagline'], data)], doc());
    expect(item?.mode).toBe('manual');
    expect(item?.recipeId).toBeNull();
    expect(item?.reason).toContain(reason);
  });

  it('downgrades recipes that are not built, with a reason that points to the guidance', () => {
    const [item] = planExorcism([scenarioGhost('link-in-text-block', ['#tagline'])], doc());
    expect(item?.mode).toBe('manual');
    expect(item?.reason).toBe(
      'This fix is not built yet, so no automatic edit. Follow the guidance to fix it by hand.',
    );
  });

  it('downgrades a recipe aimed at the wrong kind of element', () => {
    const plan = planExorcism(
      [scenarioGhost('image-alt', ['#box']), scenarioGhost('meta-viewport', ['#desc'])],
      doc(),
    );
    expect(plan.map((p) => p.reason)).toEqual([
      'The element is not an img, so no automatic edit.',
      'The element is not a viewport meta element, so no automatic edit.',
    ]);
  });

  it('downgrades a selector that matches several elements, with the count', () => {
    const [item] = planExorcism([scenarioGhost('tabindex', ['body *'])], doc());
    expect(item?.mode).toBe('manual');
    expect(item?.reason).toBe('The selector matches 5 elements, so no automatic edit.');
  });

  it('is recomputed from the source it is given (R1.5)', () => {
    const ghosts = [scenarioGhost('image-alt', ['#loaf'])];
    expect(planExorcism(ghosts, doc())[0]?.mode).toBe('assisted');
    const without = buildAuditDocument(PAGE.replace('<img id="loaf" src="data:,">', ''), parser);
    expect(planExorcism(ghosts, without)[0]?.reason).toContain('matches no element');
  });
});

describe('planExorcism: properties', () => {
  it("Property 1: The plan has one item per ghost, in order, with the table's mode", () => {
    // Feature: 03-exorcism, Property 1
    // Validates: Requirements 1.1, 1.2
    fc.assert(
      fc.property(exorcismScenario, ({ html, ghosts }) => {
        const plan = planExorcism(ghosts, buildAuditDocument(html, parser));
        expect(plan.map((p) => [p.ghostId, p.ruleId])).toEqual(ghosts.map((g) => [g.id, g.ruleId]));
        for (const item of plan) {
          if (item.mode === tableMode(item.ruleId)) {
            expect(item.reason).toBeUndefined();
          } else {
            expect(item.mode).toBe('manual');
            expect(item.reason).toMatch(/\S/);
            expect(item.recipeId).toBeNull();
          }
          if (item.mode !== 'manual') {
            expect(item.recipeId).toBe(RECIPE_TABLE.get(item.ruleId)?.recipeId);
          }
        }
      }),
    );
  });

  it('Property 2: Selectors that do not resolve to one element are never edited', () => {
    // Feature: 03-exorcism, Property 2
    // Validates: Requirements 1.3, 6.4
    const tableRule = fc.constantFrom(...SCENARIO_RULES.filter((r) => RECIPE_TABLE.has(r)));
    fc.assert(
      fc.property(exorcismScenario, tableRule, badTarget, ({ html }, rule, target) => {
        const ghost = scenarioGhost(rule, target, {
          fgColor: '#999999',
          bgColor: '#ffffff',
          contrastRatio: 2.85,
          expectedContrastRatio: 4.5,
        });
        const [item] = planExorcism([ghost], buildAuditDocument(html, parser));
        expect(item?.mode).toBe('manual');
        expect(item?.recipeId).toBeNull();
        expect(item?.reason).toMatch(/so no automatic edit/);
      }),
    );
  });
});
