// @vitest-environment jsdom
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor } from '../../src/core/color';
import { serializeDocument } from '../../src/core/sanitize';
import { buildAuditDocument } from '../../src/core/srcdoc';
import type { Ghost } from '../../src/core/types';
import { applyPlan, previewItem, revertChanges } from '../../src/exorcism/apply';
import { planExorcism, RECIPE_TABLE } from '../../src/exorcism/plan';
import type { PlanItem, UserInputs } from '../../src/exorcism/types';
import { validateInput } from '../../src/exorcism/validate';
import {
  badTarget,
  exorcismScenario,
  SCENARIO_RULES,
  scenarioGhost,
  type ExorcismScenario,
} from '../arbitraries';
import { numRuns } from '../numRuns';
import { sanitizedOrThrow } from '../sanitizeHelpers';

const parser = new DOMParser();
// The safety invariants are the promise users trust, so they run more than the default 200.
const RUNS = numRuns(500);

interface Prepared {
  html: string;
  ghosts: Ghost[];
  inputs: UserInputs;
  plan: PlanItem[];
}

/** What the UI holds: the Sanitized HTML and the plan computed on its audit document. */
function prepare(s: ExorcismScenario): Prepared {
  const html = sanitizedOrThrow(s.html, parser).html;
  const plan = planExorcism(s.ghosts, buildAuditDocument(html, parser));
  return { html, ghosts: s.ghosts, inputs: s.inputs, plan };
}

function apply(p: Prepared, html = p.html) {
  return applyPlan(html, p.plan, p.inputs, p.ghosts, parser);
}

/** Everything that is not an attribute: element names in order, text and comment data. */
function contentOf(html: string): { elements: string[]; text: string[] } {
  const doc = parser.parseFromString(html, 'text/html');
  const elements = Array.from(doc.querySelectorAll('*'), (el) => el.localName);
  const text: string[] = [];
  const walker = doc.createTreeWalker(doc, 0x4 | 0x80); // SHOW_TEXT | SHOW_COMMENT
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    text.push(`${String(node.nodeType)}:${node.nodeValue ?? ''}`);
  }
  return { elements, text };
}

/** Black on black, as axe would report it, asking for `expectedContrastRatio`. */
const blackOnBlack = (expectedContrastRatio: number) => ({
  fgColor: '#000000',
  bgColor: '#000000',
  contrastRatio: 1,
  expectedContrastRatio,
});

// The counterexample CI found for Property 11: `head > meta:nth-child(3)` and `#vp` are the same
// element in the audit document (the CSP meta is child 1), with targets 3 and 4.5.
const twoContrastGhostsOnOneElement: ExorcismScenario = {
  html: '<html><head><meta charset="utf-8"><meta id="vp" name="viewport" content=""></head><body><img id="e0" src="data:,"><span class="dup">a</span><span class="dup">b</span></body></html>',
  ghosts: [
    scenarioGhost('color-contrast', ['head > meta:nth-child(3)'], blackOnBlack(3)),
    scenarioGhost('color-contrast', ['#vp'], blackOnBlack(4.5)),
  ],
  inputs: {},
};

// The review's selector-drift case end to end (task 2.5): several metas in <head>.
const DRIFT_PAGE =
  '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="description" content="Menu">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">' +
  '<title>Drift</title></head><body><p>Hi</p></body></html>';

describe('applyPlan: examples', () => {
  it('fixes a meta-viewport ghost with a positional selector in a head with several metas', () => {
    const html = sanitizedOrThrow(DRIFT_PAGE, parser).html;
    // axe ran on the srcdoc, where the CSP meta is child 1, so the viewport meta is child 4.
    const ghosts = [scenarioGhost('meta-viewport', ['head > meta:nth-child(4)'])];
    const plan = planExorcism(ghosts, buildAuditDocument(html, parser));
    expect(plan[0]?.mode).toBe('auto');
    const out = applyPlan(html, plan, {}, ghosts, parser);
    const doc = parser.parseFromString(out.html, 'text/html');
    expect(doc.querySelector('meta[name="viewport"]')?.getAttribute('content')).toBe(
      'width=device-width, initial-scale=1',
    );
    expect(doc.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Menu');
    expect(out.changes).toHaveLength(1);
    expect(out.skipped).toEqual([]);
    expect(revertChanges(out.html, out.changes, parser)).toBe(html);
  });

  it('never edits the description meta that a plain parse would have found at that position', () => {
    const html = sanitizedOrThrow(DRIFT_PAGE, parser).html;
    // In a plain parse child 3 is the viewport meta; in the audit document it is the description.
    const ghosts = [scenarioGhost('meta-viewport', ['head > meta:nth-child(3)'])];
    const plan = planExorcism(ghosts, buildAuditDocument(html, parser));
    expect(plan[0]?.reason).toBe(
      'The element is not a viewport meta element, so no automatic edit.',
    );
    expect(applyPlan(html, plan, {}, ghosts, parser).html).toBe(html);
  });

  it('applies auto items, applies assisted items with valid input, and skips invalid input', () => {
    const html = sanitizedOrThrow(
      '<!DOCTYPE html><html><head></head><body><img id="a" src="data:,"><img id="b" src="data:,"><img id="c" src="data:,"><div id="d" tabindex="4">x</div></body></html>',
      parser,
    ).html;
    const ghosts = ['#a', '#b', '#c'].map((t) => scenarioGhost('image-alt', [t]));
    ghosts.push(scenarioGhost('tabindex', ['#d']));
    const plan = planExorcism(ghosts, buildAuditDocument(html, parser));
    const inputs: UserInputs = {
      'image-alt::#a': { text: ' A loaf ' },
      'image-alt::#b': { text: '   ' },
    };
    const out = applyPlan(html, plan, inputs, ghosts, parser);
    expect(out.changes.map((c) => [c.ghostId, c.kind === 'attr' ? c.after : c.after])).toEqual([
      ['image-alt::#a', 'A loaf'],
      ['tabindex::#d', '0'],
    ]);
    // #b had blank text: skipped with the message; #c had no input yet: not attempted.
    expect(out.skipped).toEqual([
      {
        ghostId: 'image-alt::#b',
        reason:
          "Alternative text can't be empty. Pick 'Decorative image' if it carries no meaning.",
      },
    ]);
    expect(out.html).toContain('<img id="a" src="data:," alt="A loaf">');
    expect(out.html).toContain('<img id="c" src="data:,">');
  });

  it('restores a removed attribute in its old place', () => {
    const html = sanitizedOrThrow(
      '<!DOCTYPE html><html><head></head><body><a tabindex="3" id="m" href="#x" class="c">Menu</a></body></html>',
      parser,
    ).html;
    const ghosts = [scenarioGhost('tabindex', ['#m'])];
    const plan = planExorcism(ghosts, buildAuditDocument(html, parser));
    const out = applyPlan(html, plan, {}, ghosts, parser);
    expect(out.html).toContain('<a id="m" href="#x" class="c">Menu</a>');
    expect(out.changes[0]).toMatchObject({ after: null, position: 0 });
    expect(revertChanges(out.html, out.changes, parser)).toBe(html);
  });

  it('makes one edit for two contrast ghosts on one element, at the stricter ratio, in either order', () => {
    const html = sanitizedOrThrow(twoContrastGhostsOnOneElement.html, parser).html;
    const [atThree, atFourAndAHalf] = twoContrastGhostsOnOneElement.ghosts;
    if (atThree === undefined || atFourAndAHalf === undefined) throw new Error('no ghosts');
    for (const ghosts of [
      [atThree, atFourAndAHalf],
      [atFourAndAHalf, atThree],
    ]) {
      const plan = planExorcism(ghosts, buildAuditDocument(html, parser));
      expect(plan.map((item) => item.mode)).toEqual(['auto', 'auto']);
      const out = applyPlan(html, plan, {}, ghosts, parser);
      expect(out.changes).toEqual([
        {
          kind: 'attr',
          ghostId: atFourAndAHalf.id,
          selector: ':root > head:nth-child(1) > meta:nth-child(3)',
          name: 'style',
          before: null,
          after: 'color: #757575 !important',
        },
      ]);
      expect(out.skipped).toEqual([]);
      const written = parseColor('#757575');
      const black = parseColor('#000000');
      if (!written.ok || !black.ok) throw new Error('unparsable test color');
      expect(contrastRatio(written.value, black.value)).toBeGreaterThanOrEqual(4.5);
      expect(applyPlan(out.html, plan, {}, ghosts, parser).changes).toEqual([]);
    }
  });

  it('edits nothing when ghosts on one element disagree: other colors, or other answers', () => {
    const html = sanitizedOrThrow(twoContrastGhostsOnOneElement.html, parser).html;
    const colors = [
      scenarioGhost('color-contrast', ['#vp'], blackOnBlack(4.5)),
      scenarioGhost('color-contrast', ['head > meta:nth-child(3)'], {
        ...blackOnBlack(3),
        bgColor: '#ffffff',
      }),
    ];
    const colorPlan = planExorcism(colors, buildAuditDocument(html, parser));
    const split = applyPlan(html, colorPlan, {}, colors, parser);
    expect(split.changes).toEqual([]);
    expect(split.html).toBe(html);
    expect(split.skipped.map((s) => s.ghostId)).toEqual(colors.map((g) => g.id));
    expect(new Set(split.skipped.map((s) => s.reason))).toEqual(
      new Set([
        'Other contrast ghosts name this element with different colors, so no automatic edit.',
      ]),
    );

    const page = sanitizedOrThrow('<img id="a" src="data:,">', parser).html;
    const alts = [scenarioGhost('image-alt', ['#a']), scenarioGhost('image-alt', ['img'])];
    const altPlan = planExorcism(alts, buildAuditDocument(page, parser));
    const same = applyPlan(
      page,
      altPlan,
      { 'image-alt::#a': { text: ' A loaf ' }, 'image-alt::img': { text: 'A loaf' } },
      alts,
      parser,
    );
    expect(same.changes.map((c) => [c.ghostId, c.after])).toEqual([['image-alt::#a', 'A loaf']]);
    const differ = applyPlan(
      page,
      altPlan,
      { 'image-alt::#a': { text: 'A loaf' }, 'image-alt::img': { text: 'A cake' } },
      alts,
      parser,
    );
    expect(differ.changes).toEqual([]);
    expect(differ.skipped).toEqual(
      alts.map((g) => ({
        ghostId: g.id,
        reason: 'Another ghost on this element has a different answer, so no automatic edit.',
      })),
    );
  });

  it('previews exactly the Changes of the apply, and stores nothing', () => {
    const html = sanitizedOrThrow('<p id="t" style="margin: 0">Faint</p>', parser).html;
    const ghosts = [
      scenarioGhost('color-contrast', ['#t'], {
        fgColor: '#c4b2a0',
        bgColor: '#fbf6ee',
        contrastRatio: 1.94,
        expectedContrastRatio: 4.5,
      }),
    ];
    const plan = planExorcism(ghosts, buildAuditDocument(html, parser));
    const [item] = plan;
    if (item === undefined) throw new Error('no plan item');
    const preview = previewItem(html, item, {}, ghosts, parser);
    expect(preview).toHaveLength(1);
    expect(preview).toEqual(applyPlan(html, [item], {}, ghosts, parser).changes);
  });
});

describe('applyPlan: properties', () => {
  // fast-check property: slow under CPU load in CI, so it gets more than vitest's 5 s default.
  it('Property 2: Selectors that do not resolve to one element are never edited', () => {
    // Feature: 03-exorcism, Property 2
    // Validates: Requirements 1.3, 6.4
    const tableRule = fc.constantFrom(...SCENARIO_RULES.filter((r) => RECIPE_TABLE.has(r)));
    fc.assert(
      fc.property(exorcismScenario, tableRule, badTarget, (s, rule, target) => {
        const p = prepare(s);
        const bad = scenarioGhost(rule, target, {
          fgColor: '#999999',
          bgColor: '#ffffff',
          contrastRatio: 2.85,
          expectedContrastRatio: 4.5,
        });
        const [item] = planExorcism([bad], buildAuditDocument(p.html, parser));
        if (item === undefined) throw new Error('no plan item');
        expect(item.mode).toBe('manual');
        expect(item.reason).toMatch(/so no automatic edit/);
        // Even forced into the plan as auto or assisted, the bad target is skipped, never edited.
        const row = RECIPE_TABLE.get(rule);
        const forced: PlanItem = {
          ...item,
          mode: row?.mode ?? 'auto',
          recipeId: row?.recipeId ?? null,
        };
        if (row?.input !== undefined) forced.input = row.input;
        const inputs: UserInputs = { [bad.id]: { text: 'A loaf' } };
        const out = applyPlan(p.html, [forced], inputs, [bad], parser);
        expect(out.changes).toEqual([]);
        expect(out.html).toBe(p.html);
      }),
      { numRuns: RUNS },
    );
  }, 30_000);

  // fast-check property: slow under CPU load in CI, so it gets more than vitest's 5 s default.
  it('Property 10: Recipes change attributes only', () => {
    // Feature: 03-exorcism, Property 10
    // Validates: Requirements 6.1
    fc.assert(
      fc.property(exorcismScenario, (s) => {
        const p = prepare(s);
        const out = apply(p);
        const before = contentOf(p.html);
        const after = contentOf(out.html);
        expect(after.text).toEqual(before.text);
        expect(after.elements).toEqual(before.elements);
        const body = (html: string): string =>
          parser.parseFromString(html, 'text/html').body.textContent ?? '';
        expect(body(out.html)).toBe(body(p.html));
        expect(out.changes.every((c) => c.kind === 'attr')).toBe(true);
      }),
      { numRuns: RUNS },
    );
  }, 30_000);

  // fast-check property: slow under CPU load in CI, so it gets more than vitest's 5 s default.
  it('Property 11: Applying twice changes nothing more', () => {
    // Feature: 03-exorcism, Property 11
    // Validates: Requirements 6.2
    // Regression (CI, "failed after 7 tests"): two color-contrast ghosts name one element, by
    // id and by position. Each wrote its own color, the last write won, and the second apply
    // wrote both again: two Changes on `style` that cancel out.
    fc.assert(
      fc.property(exorcismScenario, (s) => {
        const p = prepare(s);
        const once = apply(p);
        const twice = apply(p, once.html);
        expect(twice.changes).toEqual([]);
        expect(twice.html).toBe(once.html);
      }),
      { numRuns: RUNS, examples: [[twoContrastGhostsOnOneElement]] },
    );
  }, 30_000);

  // fast-check property: slow under CPU load in CI, so it gets more than vitest's 5 s default.
  it('Property 12: Changes revert exactly', () => {
    // Feature: 03-exorcism, Property 12
    // Validates: Requirements 6.3
    // Regression (seed 1211520686): a revert that re-adds a removed tabindex with a plain
    // setAttribute puts it last, `<button id="e0" style="" tabindex="1">`, so the bytes differ.
    // Removal Changes now carry the attribute's position.
    const removedThenRestored: ExorcismScenario = {
      html: '<html><head><meta charset="utf-8"><meta id="vp" name="viewport" content=""></head><body><button id="e0" tabindex="1" style=""></button><p id="e1"> <b></b></p><span class="dup">a</span><span class="dup">b</span></body></html>',
      ghosts: [scenarioGhost('tabindex', ['#e0'])],
      inputs: {},
    };
    fc.assert(
      fc.property(exorcismScenario, (s) => {
        const p = prepare(s);
        const out = apply(p);
        const normalized = serializeDocument(parser.parseFromString(p.html, 'text/html'));
        expect(revertChanges(out.html, out.changes, parser)).toBe(normalized);
      }),
      { numRuns: RUNS, examples: [[removedThenRestored]] },
    );
  }, 30_000);

  // fast-check property: slow under CPU load in CI, so it gets more than vitest's 5 s default.
  it('keeps the fixed page a Sanitizer fixed point, so the re-audit sees the same document', () => {
    // Validates: spec 01 Requirement 2.9 (selectors from the re-audit resolve in the new source)
    fc.assert(
      fc.property(exorcismScenario, (s) => {
        const p = prepare(s);
        const out = apply(p);
        expect(sanitizedOrThrow(out.html, parser).html).toBe(out.html);
      }),
      { numRuns: RUNS },
    );
  }, 30_000);

  // fast-check property: slow under CPU load in CI, so it gets more than vitest's 5 s default.
  it('Property 13: Apply is deterministic', () => {
    // Feature: 03-exorcism, Property 13
    // Validates: Requirements 6.5
    fc.assert(
      fc.property(exorcismScenario, (s) => {
        const p = prepare(s);
        expect(apply(p)).toEqual(apply(p));
      }),
      { numRuns: RUNS },
    );
  }, 30_000);

  // fast-check property: slow under CPU load in CI, so it gets more than vitest's 5 s default.
  it('Property 17: The preview equals the apply', () => {
    // Feature: 03-exorcism, Property 17
    // Validates: Requirements 7.5
    fc.assert(
      fc.property(exorcismScenario, (s) => {
        const p = prepare(s);
        for (const item of p.plan) {
          if (item.mode !== 'assisted' && item.recipeId !== 'contrast-fg') continue;
          const preview = previewItem(p.html, item, p.inputs, p.ghosts, parser);
          expect(preview).toEqual(applyPlan(p.html, [item], p.inputs, p.ghosts, parser).changes);
          expect(previewItem(p.html, item, p.inputs, p.ghosts, parser)).toEqual(preview);
        }
      }),
      { numRuns: RUNS },
    );
  }, 30_000);

  it('writes valid assisted text into the page character for character (Property 8, R3.3)', () => {
    // Feature: 03-exorcism, Property 8 (the written-value half)
    // Validates: Requirements 3.3
    fc.assert(
      fc.property(exorcismScenario, (s) => {
        const p = prepare(s);
        const out = apply(p);
        const doc = buildAuditDocument(out.html, parser);
        for (const item of p.plan) {
          const given = p.inputs[item.ghostId];
          if (item.recipeId !== 'img-alt' || item.input === undefined || given === undefined)
            continue;
          const valid = validateInput(item.input, given);
          const ghost = p.ghosts.find((g) => g.id === item.ghostId);
          const el = doc.querySelector(ghost?.target[0] ?? '');
          if (valid.ok) expect(el?.getAttribute('alt')).toBe(valid.value);
        }
      }),
      { numRuns: RUNS },
    );
  });
});
