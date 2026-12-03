// @vitest-environment jsdom
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../../src/core/color';
import { hslToRgb } from '../../src/exorcism/contrast';
import { runAltTrial } from '../../src/landing/trials/altTrial';
import {
  TRIAL_HUE,
  TRIAL_SATURATION,
  TRIAL_START_LIGHTNESS,
  TRIAL_STEP,
  TRIAL_TARGET,
  criterion,
  exorcisedLightness,
  readContrast,
} from '../../src/landing/trials/contrastTrial';
import { focusOrder, runTabTrial } from '../../src/landing/trials/tabTrial';

const parser = new DOMParser();
const STEPS = Array.from({ length: 100 / TRIAL_STEP + 1 }, (_, i) => i * TRIAL_STEP);

describe('trial (a): alt text through the real recipe', () => {
  it('stays haunted with no text, without an error yet', () => {
    expect(runAltTrial({ text: '' }, parser)).toEqual({
      html: '<img src="sourdough.webp" width="200" height="120">',
      banished: false,
      error: null,
    });
    expect(runAltTrial({ text: '   ' }, parser).banished).toBe(false);
  });

  it("writes exactly the visitor's text, trimmed by the validator", () => {
    const result = runAltTrial({ text: '  A loaf <b>&</b> "crust"  ' }, parser);
    expect(result.banished).toBe(true);
    // Serialized by the DOM, so markup in the text stays text: read back, it is one image
    // whose alt is the trimmed text, and nothing else.
    const doc = parser.parseFromString(result.html, 'text/html');
    expect(doc.body.children).toHaveLength(1);
    expect(doc.querySelector('img')?.getAttribute('alt')).toBe('A loaf <b>&</b> "crust"');
    expect(doc.querySelector('b')).toBeNull();
  });

  it('marks the image decorative with an empty alt', () => {
    const result = runAltTrial({ decorative: true }, parser);
    expect(result).toEqual({
      html: '<img src="sourdough.webp" width="200" height="120" alt="">',
      banished: true,
      error: null,
    });
  });

  it("shows the validator's message for text that is too long, and stays haunted", () => {
    const result = runAltTrial({ text: 'x'.repeat(201) }, parser);
    expect(result.banished).toBe(false);
    expect(result.error).toBe('Use at most 200 characters; this has 201.');
  });
});

describe('trial (b): the tab order', () => {
  it('follows HTML: positive tabindex first in ascending order, then source order', () => {
    expect(
      focusOrder([
        { tabindex: null, focusable: true },
        { tabindex: 2, focusable: true },
        { tabindex: -1, focusable: true },
        { tabindex: 1, focusable: false },
        { tabindex: 0, focusable: false },
        { tabindex: null, focusable: false },
        { tabindex: 2, focusable: false },
      ]),
    ).toEqual([3, 1, 6, 0, 4]);
  });

  it('is a stable order of exactly the reachable items', () => {
    const item = fc.record({
      tabindex: fc.option(fc.integer({ min: -3, max: 5 }), { nil: null }),
      focusable: fc.boolean(),
    });
    fc.assert(
      fc.property(fc.array(item, { maxLength: 30 }), (items) => {
        const order = focusOrder(items);
        const reachable = items.flatMap((it, i) =>
          (it.tabindex === null && it.focusable) || (it.tabindex !== null && it.tabindex >= 0)
            ? [i]
            : [],
        );
        expect([...order].sort((a, b) => a - b)).toEqual(reachable);
        // With no positive tabindex the order is the source order.
        if (items.every((it) => it.tabindex === null || it.tabindex <= 0)) {
          expect(order).toEqual(reachable);
        }
      }),
    );
  });

  it('jumps before the tabindex recipe and follows the source after it', () => {
    const trial = runTabTrial(parser);
    expect(trial.before.map((s) => s.name)).toEqual([
      'Search the menu',
      'Order',
      'Home',
      'Menu',
      'Add to basket',
      'Contact',
    ]);
    expect(trial.after.map((s) => s.name)).toEqual([
      'Home',
      'Menu',
      'Order',
      'Search the menu',
      'Add to basket',
      'Contact',
    ]);
    expect(trial.after.map((s) => s.sourceIndex)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(trial.after.every((s) => s.tabindex === null)).toBe(true);
    expect(trial.changed).toBe(2);
  });
});

describe('trial (c): contrast', () => {
  it('names WCAG 1.4.3 from the rule tags', () => {
    expect(criterion()).toBe('1.4.3');
  });

  it('starts readable, so the page has no contrast problem until the visitor makes one', () => {
    expect(readContrast(TRIAL_START_LIGHTNESS).passes).toBe(true);
  });

  it("uses the tool's own ratio and flips exactly at 4.5:1", () => {
    for (const lightness of STEPS) {
      const reading = readContrast(lightness);
      const ratio = contrastRatio(hslToRgb(TRIAL_HUE, TRIAL_SATURATION, lightness), {
        r: 0xfb,
        g: 0xf6,
        b: 0xee,
      });
      expect(reading.ratio).toBe(ratio);
      expect(reading.passes).toBe(ratio >= TRIAL_TARGET);
      // Rounded down: a failing ratio never reads 4.50.
      if (!reading.passes) expect(Number(reading.shown)).toBeLessThan(TRIAL_TARGET);
      expect(Number(reading.shown)).toBeLessThanOrEqual(ratio);
    }
    // The line is crossed somewhere on the slider, in both directions.
    expect(STEPS.some((l) => readContrast(l).passes)).toBe(true);
    expect(STEPS.some((l) => !readContrast(l).passes)).toBe(true);
  });

  it('Exorcise gives the nearest readable lightness on the slider', () => {
    for (const lightness of STEPS) {
      const fixed = exorcisedLightness(lightness);
      if (readContrast(lightness).passes) {
        expect(fixed).toBe(lightness);
        continue;
      }
      expect(fixed, String(lightness)).not.toBeNull();
      if (fixed === null) continue;
      expect(readContrast(fixed).passes).toBe(true);
      // No readable step lies strictly between the original and the fix.
      const between = STEPS.filter(
        (l) => l > Math.min(lightness, fixed) && l < Math.max(lightness, fixed),
      );
      expect(between.filter((l) => readContrast(l).passes)).toEqual([]);
    }
  });
});
