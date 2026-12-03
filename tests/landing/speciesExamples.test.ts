// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../src/core/constants';
import { BUILT_RECIPES } from '../../src/exorcism/plan';
import {
  NAMELESS_EXAMPLE_ALT,
  exampleRuleSpecies,
  speciesExamples,
} from '../../src/landing/speciesExamples';

// The ghosts section: every species, never renamed, each Banished snippet from a real recipe.

const examples = speciesExamples(new DOMParser());

describe('speciesExamples', () => {
  it('lists every species once, in SPECIES order, with its own name', () => {
    expect(examples.map((e) => e.species)).toEqual([...SPECIES]);
  });

  it('gives each species rules that the tool really maps to it', () => {
    for (const { species, mapped } of exampleRuleSpecies()) expect(mapped, species).toBe(species);
  });

  it('runs the real recipes: these are their outputs, byte for byte', () => {
    const banished = Object.fromEntries(
      examples.flatMap((e) => (e.fix.kind === 'recipe' ? [[e.species, e.fix.banished]] : [])),
    );
    expect(banished).toEqual({
      Faded: '<p class="note" style="color: #836e55 !important">Fog days may change our hours.</p>',
      Nameless: `<img src="sourdough.webp" width="200" height="120" alt="${NAMELESS_EXAMPLE_ALT}">`,
      Poltergeist: '<a href="#order">Order a loaf</a>',
      Shackle: '<meta name="viewport" content="width=device-width">',
    });
  });

  it('every Banished snippet differs from its Haunted one (the recipe changed something)', () => {
    for (const e of examples) {
      if (e.fix.kind === 'recipe') expect(e.fix.banished, e.species).not.toBe(e.haunted);
    }
  });

  it('uses only built recipes, and says so plainly where there is none', () => {
    for (const e of examples) {
      if (e.fix.kind === 'recipe') {
        expect(BUILT_RECIPES.has(e.fix.recipeId), e.species).toBe(true);
      } else {
        expect(e.fix.how.length, e.species).toBeGreaterThan(10);
      }
    }
    expect(examples.filter((e) => e.fix.kind === 'recipe')).toHaveLength(4);
  });

  it('never invents alt text: the assisted example writes the text a person gave', () => {
    const nameless = examples.find((e) => e.species === 'Nameless');
    expect(nameless?.fix.kind).toBe('recipe');
    if (nameless?.fix.kind === 'recipe') {
      expect(nameless.fix.mode).toBe('assisted');
      expect(nameless.fix.banished).toContain(`alt="${NAMELESS_EXAMPLE_ALT}"`);
    }
  });

  it('describes defects, not people', () => {
    for (const e of examples) {
      expect(e.defect, e.species).not.toMatch(/\b(users?|people|person|blind|deaf|disabled)\b/i);
    }
  });
});
