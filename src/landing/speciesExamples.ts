import { SPECIES } from '../core/constants';
import { parseColor } from '../core/color';
import { ghostId } from '../core/ghosts';
import { speciesFor } from '../core/species';
import type { ContrastData, Ghost, Impact, Species } from '../core/types';
import { guidanceFor } from '../exorcism/guidance';
import { RECIPES } from '../exorcism/recipes/index';
import type { RecipeId, UserInput } from '../exorcism/types';
import { contrastRatio } from '../core/color';
import { WCAG_NAMES, type WcagId } from './wcagNames';

/**
 * The ghosts section: one entry per species, never renamed (spec 01 species list). Each has a
 * Haunted snippet. Where the tool has a built recipe, the Banished snippet is what that recipe
 * really writes: `speciesExamples` runs it on the snippet in the visitor's browser, with the
 * browser's DOMParser, exactly as the Exorcism does on a page. Where there is no recipe, the
 * entry says so and shows the tool's own guidance instead of an invented fix.
 */
export type SpeciesFix =
  | {
      kind: 'recipe';
      mode: 'auto' | 'assisted';
      recipeId: RecipeId;
      banished: string;
      note: string;
    }
  | {
      kind: 'manual';
      how: string;
      /** axe-core's own help line and rule page, when the Ledger shows those instead. */
      axe?: { help: string; helpUrl: string };
    };

/**
 * The WCAG success criterion of the example's rule (its first rule), from axe-core's tags, or
 * null when axe-core files that rule as a best practice with no criterion.
 * tests/landing/speciesExamples.test.ts checks every one against axe-core's rule metadata.
 */
export interface WcagCriterion {
  id: WcagId;
  name: string;
}

export interface SpeciesExample {
  species: Species;
  /** What is wrong, in plain words. It describes the defect, never the people affected. */
  defect: string;
  /** Example axe-core rule ids of this species; the first is the one the snippet shows. */
  rules: readonly string[];
  criterion: WcagCriterion | null;
  haunted: string;
  fix: SpeciesFix;
}

interface RecipeSource {
  recipeId: RecipeId;
  mode: 'auto' | 'assisted';
  ruleId: string;
  impact: Impact;
  /** Where the snippet goes in the document the recipe sees. */
  place: 'head' | 'body';
  /** The element the ghost names. */
  selector: string;
  contrast?: ContrastData;
  input?: UserInput;
  note: string;
}

interface Entry {
  species: Species;
  defect: string;
  rules: readonly string[];
  /** The criterion of rules[0], or null for a best-practice rule. */
  wcag: WcagId | null;
  haunted: string;
  recipe?: RecipeSource;
  /** For a species without a built recipe: the rule whose guidance the Ledger shows. */
  guidanceRule?: string;
  /** axe-core's help line and rule page for that rule, where the Ledger shows them. */
  axe?: { help: string; helpUrl: string };
}

/** The faint note of the Cursed Bakery demo, on its cream page. */
const FADED_FG = '#b3a08a';
const FADED_BG = '#fbf6ee';

function fadedContrast(): ContrastData {
  const fg = parseColor(FADED_FG);
  const bg = parseColor(FADED_BG);
  const ratio = fg.ok && bg.ok ? contrastRatio(fg.value, bg.value) : 1;
  return {
    fgColor: FADED_FG,
    bgColor: FADED_BG,
    contrastRatio: Math.round(ratio * 100) / 100,
    expectedContrastRatio: 4.5,
  };
}

/** The alt text a person typed for the example; the recipe never invents one (spec 03 R3.3). */
export const NAMELESS_EXAMPLE_ALT = 'A round sourdough loaf with a dark, cracked crust';

const ENTRIES: readonly Entry[] = [
  {
    species: 'Faded',
    defect: 'Text with too little contrast against its background to read comfortably.',
    rules: ['color-contrast', 'link-in-text-block'],
    wcag: '1.4.3',
    haunted: `<p class="note" style="color: ${FADED_FG}">Fog days may change our hours.</p>`,
    recipe: {
      recipeId: 'contrast-fg',
      mode: 'auto',
      ruleId: 'color-contrast',
      impact: 'serious',
      place: 'body',
      selector: '.note',
      contrast: fadedContrast(),
      note: 'Automatic: the nearest color of the same hue that reaches 4.5:1 on this background.',
    },
  },
  {
    species: 'Nameless',
    defect: 'An image, control or page without a name that assistive technology can announce.',
    rules: ['image-alt', 'button-name', 'link-name', 'label', 'document-title'],
    wcag: '1.1.1',
    haunted: '<img src="sourdough.webp" width="200" height="120">',
    recipe: {
      recipeId: 'img-alt',
      mode: 'assisted',
      ruleId: 'image-alt',
      impact: 'critical',
      place: 'body',
      selector: 'img',
      input: { text: NAMELESS_EXAMPLE_ALT },
      note: 'Assisted: a person writes the text, and the recipe only puts it in place.',
    },
  },
  {
    species: 'Lost',
    defect:
      'Headings, landmarks or lists that do not hold the page together, so it is hard to find the way.',
    rules: ['heading-order', 'region', 'list'],
    wcag: null,
    haunted: "<h2>Tonight's menu</h2>\n<h4>Sighing Sourdough</h4>",
    guidanceRule: 'heading-order',
  },
  {
    species: 'Poltergeist',
    defect:
      'Focus that jumps out of reading order, or a part of the page the keyboard cannot reach.',
    rules: ['tabindex', 'scrollable-region-focusable', 'nested-interactive'],
    wcag: null,
    haunted: '<a href="#order" tabindex="3">Order a loaf</a>',
    recipe: {
      recipeId: 'tabindex-fix',
      mode: 'auto',
      ruleId: 'tabindex',
      impact: 'serious',
      place: 'body',
      selector: 'a',
      note: 'Automatic: the link keeps its place in the source order.',
    },
  },
  {
    species: 'Imp',
    defect: 'A target too small to hit reliably with a finger or a pointer.',
    rules: ['target-size'],
    wcag: '2.5.8',
    haunted:
      '<button class="close" style="width: 16px; height: 16px" aria-label="Close">×</button>',
    guidanceRule: 'target-size',
  },
  {
    species: 'Hex',
    defect: 'ARIA that tells assistive technology something the element is not.',
    rules: ['aria-roles', 'aria-allowed-attr', 'aria-required-attr'],
    wcag: '4.1.2',
    haunted: '<div role="buton">Book a room</div>',
    guidanceRule: 'aria-roles',
  },
  {
    species: 'Babel',
    defect: 'A page with no language, or a wrong one, so speech reads it with the wrong rules.',
    rules: ['html-has-lang', 'html-lang-valid', 'valid-lang'],
    wcag: '3.1.1',
    haunted: '<html>\n  <head>\n    <title>The Séance Blog</title>',
    guidanceRule: 'html-has-lang',
  },
  {
    species: 'Doppelganger',
    defect: 'Two elements share one id, so a label or a reference can point at the wrong one.',
    // duplicate-id-aria, not duplicate-id: axe-core 4.14 marks duplicate-id deprecated, under the
    // obsolete WCAG 4.1.1, and the label's for= reference is what makes the duplicate matter.
    rules: ['duplicate-id-aria', 'duplicate-id'],
    wcag: '4.1.2',
    haunted:
      '<label for="email">Email</label>\n<input id="email" type="email">\n<input id="email" type="text">',
    guidanceRule: 'duplicate-id-aria',
  },
  {
    species: 'Shackle',
    defect: 'Zoom is switched off, so text cannot be enlarged.',
    rules: ['meta-viewport'],
    wcag: '1.4.4',
    haunted:
      '<meta name="viewport" content="width=device-width, maximum-scale=1, user-scalable=no">',
    recipe: {
      recipeId: 'viewport-zoom',
      mode: 'auto',
      ruleId: 'meta-viewport',
      impact: 'critical',
      place: 'head',
      selector: 'meta[name="viewport"]',
      note: 'Automatic: the two settings that block zoom are removed; the rest stays.',
    },
  },
  {
    species: 'Wisp',
    defect: 'Any other rule axe-core reports. It keeps axe-core’s own help text and link.',
    rules: ['marquee', 'meta-refresh'],
    wcag: '2.2.2',
    haunted: '<marquee>Open until 1 am</marquee>',
    guidanceRule: 'marquee',
    // A Wisp has no guidance of its own: the Ledger shows axe-core's help and rule page.
    axe: {
      help: '<marquee> elements are deprecated and must not be used',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.14/marquee?application=axeAPI',
    },
  },
];

function exampleGhost(source: RecipeSource, species: Species): Ghost {
  const target = [source.selector];
  const ghost: Ghost = {
    id: ghostId(source.ruleId, target),
    ruleId: source.ruleId,
    impact: source.impact,
    species,
    wcag: [],
    target,
    html: '',
    rect: null,
    help: '',
    helpUrl: '',
    summary: '',
  };
  if (source.contrast !== undefined) ghost.contrast = source.contrast;
  return ghost;
}

/** Runs the real recipe on the Haunted snippet and returns the element as it is afterwards. */
function banish(entry: Entry, source: RecipeSource, parser: DOMParser): string {
  const head = source.place === 'head' ? entry.haunted : '';
  const body = source.place === 'body' ? entry.haunted : '';
  // The snippet is the module's own constant text, parsed into an inert document; nothing from
  // the visitor is parsed here, and the result is shown as text, never as markup.
  const doc = parser.parseFromString(
    `<!doctype html><html lang="en"><head>${head}</head><body>${body}</body></html>`,
    'text/html',
  );
  const el = doc.querySelector(source.selector);
  const recipe = RECIPES.get(source.recipeId);
  if (el === null || recipe === undefined) return entry.haunted;
  const ghost = exampleGhost(source, entry.species);
  const changes = recipe.apply(
    el,
    source.input === undefined ? { doc, ghost } : { doc, ghost, input: source.input },
  );
  return changes.length === 0 ? entry.haunted : el.outerHTML;
}

/** Every species in SPECIES order, with its Banished snippet from the real recipe or guidance. */
export function speciesExamples(parser: DOMParser): SpeciesExample[] {
  return SPECIES.map((species) => {
    const entry = ENTRIES.find((e) => e.species === species);
    if (entry === undefined) throw new Error(`No landing example for ${species}`);
    const base = {
      species,
      defect: entry.defect,
      rules: entry.rules,
      criterion: entry.wcag === null ? null : { id: entry.wcag, name: WCAG_NAMES[entry.wcag] },
      haunted: entry.haunted,
    };
    if (entry.recipe !== undefined) {
      return {
        ...base,
        fix: {
          kind: 'recipe',
          mode: entry.recipe.mode,
          recipeId: entry.recipe.recipeId,
          banished: banish(entry, entry.recipe, parser),
          note: entry.recipe.note,
        },
      };
    }
    const rule = entry.guidanceRule ?? 'wisp';
    const axe = entry.axe;
    const guidance = guidanceFor(rule, axe?.help ?? '', axe?.helpUrl ?? '');
    return {
      ...base,
      fix:
        axe === undefined
          ? { kind: 'manual', how: guidance.how }
          : { kind: 'manual', how: guidance.how, axe },
    };
  });
}

/** For the tests: the species each example's first rule maps to (they must agree). */
export function exampleRuleSpecies(): { species: Species; mapped: Species }[] {
  return ENTRIES.map((entry) => ({
    species: entry.species,
    mapped: speciesFor(entry.rules[0] ?? ''),
  }));
}

/** For the tests: each example's first rule, its stated criterion and its axe-core help, if any. */
export function exampleRuleFacts(): {
  species: Species;
  rule: string;
  wcag: WcagId | null;
  axe: { help: string; helpUrl: string } | null;
}[] {
  return ENTRIES.map((entry) => ({
    species: entry.species,
    rule: entry.rules[0] ?? '',
    wcag: entry.wcag,
    axe: entry.axe ?? null,
  }));
}
