// @vitest-environment jsdom
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../src/core/constants';
import { extractWcag } from '../../src/core/wcag';
import { BUILT_RECIPES } from '../../src/exorcism/plan';
import {
  NAMELESS_EXAMPLE_ALT,
  exampleRuleFacts,
  exampleRuleSpecies,
  speciesExamples,
} from '../../src/landing/speciesExamples';
import { WCAG_NAMES, criterionText } from '../../src/landing/wcagNames';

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

describe('the criterion on each card comes from axe-core (round 2)', () => {
  const rules = new Map(axe.getRules().map((r) => [r.ruleId, r]));

  it('names, for each example rule, exactly the WCAG criterion axe-core tags it with', () => {
    for (const fact of exampleRuleFacts()) {
      const meta = rules.get(fact.rule);
      expect(meta, `${fact.rule} is an axe-core ${axe.version} rule`).toBeDefined();
      const tagged = extractWcag(meta?.tags ?? []);
      if (fact.wcag === null) {
        // A best practice: axe-core gives it no criterion, and the card says so.
        expect(tagged, fact.species).toEqual([]);
        expect(meta?.tags, fact.species).toContain('best-practice');
      } else {
        expect(tagged, fact.species).toEqual([fact.wcag]);
      }
    }
  });

  it('shows the criterion with its W3C name, or says it is a best practice', () => {
    for (const example of speciesExamples(new DOMParser())) {
      const line = criterionText(example.criterion);
      if (example.criterion === null) expect(line).toMatch(/best practice/);
      else expect(line).toBe(`WCAG ${example.criterion.id} ${WCAG_NAMES[example.criterion.id]}`);
    }
  });

  it('runs only rules axe-core has not deprecated', () => {
    for (const fact of exampleRuleFacts()) {
      expect(rules.get(fact.rule)?.tags, fact.rule).not.toContain('deprecated');
    }
  });

  it("gives a Wisp axe-core's own help line and rule page, as the Ledger does", () => {
    const wisp = exampleRuleFacts().find((f) => f.species === 'Wisp');
    const meta = rules.get(wisp?.rule ?? '');
    expect(wisp?.axe).toEqual({ help: meta?.help, helpUrl: meta?.helpUrl });
    const example = speciesExamples(new DOMParser()).find((e) => e.species === 'Wisp');
    expect(example?.fix.kind === 'manual' && example.fix.axe?.helpUrl).toBe(meta?.helpUrl);
  });
});
