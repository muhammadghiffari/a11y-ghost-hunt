import { ASSISTED_TEXT_MAX } from '../core/constants';
import type { Ghost } from '../core/types';
import { itemProblem } from './checks';
import { resolveTarget } from './select';
import type { InputSpec, Mode, PlanItem, RecipeId } from './types';

/** One row of the recipe table: the cheatsheet's auto and assisted rules (R1.2). */
export interface RecipeRow {
  ruleId: string;
  mode: Exclude<Mode, 'manual'>;
  recipeId: RecipeId;
  title: string;
  description: string;
  input?: InputSpec;
}

const LABEL_INPUT: InputSpec = {
  kind: 'label',
  label: 'Accessible name',
  maxLength: ASSISTED_TEXT_MAX,
  allowDecorative: false,
};
const ARIA_LABEL_DESCRIPTION =
  'Sets aria-label to the text you enter. A visible label is better; aria-label is the smallest safe change.';

const ROWS: readonly RecipeRow[] = [
  {
    ruleId: 'color-contrast',
    mode: 'auto',
    recipeId: 'contrast-fg',
    title: 'Raise the text contrast',
    description:
      'Sets an inline text color of the same hue, only as much darker or lighter as needed to reach the ratio axe asks for.',
  },
  {
    ruleId: 'link-in-text-block',
    mode: 'auto',
    recipeId: 'link-underline',
    title: 'Underline the link',
    description: "Adds text-decoration: underline to the link's inline style.",
  },
  {
    ruleId: 'meta-viewport',
    mode: 'auto',
    recipeId: 'viewport-zoom',
    title: 'Allow zooming',
    description: 'Removes user-scalable and maximum-scale from the viewport meta element.',
  },
  {
    ruleId: 'tabindex',
    mode: 'auto',
    recipeId: 'tabindex-fix',
    title: 'Fix the tab order',
    description:
      'Removes the positive tabindex from an element that is focusable on its own, otherwise sets it to 0.',
  },
  {
    ruleId: 'scrollable-region-focusable',
    mode: 'auto',
    recipeId: 'scrollable-focus',
    title: 'Make the scroll area reachable',
    description: 'Adds tabindex="0" to the scrolling element.',
  },
  {
    ruleId: 'html-has-lang',
    mode: 'assisted',
    recipeId: 'html-lang',
    title: 'Name the page language',
    description: 'Sets lang on the html element to the language code you enter.',
    input: {
      kind: 'lang',
      label: 'Language code',
      maxLength: ASSISTED_TEXT_MAX,
      allowDecorative: false,
    },
  },
  {
    ruleId: 'document-title',
    mode: 'assisted',
    recipeId: 'doc-title',
    title: 'Give the page a title',
    description: 'Adds a title element, or fills the empty one, with the text you enter.',
    input: {
      kind: 'title',
      label: 'Page title',
      maxLength: ASSISTED_TEXT_MAX,
      allowDecorative: false,
    },
  },
  {
    ruleId: 'image-alt',
    mode: 'assisted',
    recipeId: 'img-alt',
    title: 'Describe the image',
    description: 'Adds alt text you provide, or alt="" if you mark the image as decorative.',
    input: {
      kind: 'alt',
      label: 'Alternative text',
      maxLength: ASSISTED_TEXT_MAX,
      allowDecorative: true,
    },
  },
  {
    ruleId: 'button-name',
    mode: 'assisted',
    recipeId: 'aria-label',
    title: 'Name the button',
    description: ARIA_LABEL_DESCRIPTION,
    input: LABEL_INPUT,
  },
  {
    ruleId: 'link-name',
    mode: 'assisted',
    recipeId: 'aria-label',
    title: 'Name the link',
    description: ARIA_LABEL_DESCRIPTION,
    input: LABEL_INPUT,
  },
  {
    ruleId: 'select-name',
    mode: 'assisted',
    recipeId: 'aria-label',
    title: 'Name the drop-down',
    description: ARIA_LABEL_DESCRIPTION,
    input: LABEL_INPUT,
  },
  {
    ruleId: 'label',
    mode: 'assisted',
    recipeId: 'aria-label',
    title: 'Label the field',
    description: ARIA_LABEL_DESCRIPTION,
    input: { ...LABEL_INPUT, label: 'Label' },
  },
];

/** Rule id to recipe row. A Map, so ids such as `constructor` never hit the prototype. */
export const RECIPE_TABLE: ReadonlyMap<string, RecipeRow> = new Map(
  ROWS.map((row) => [row.ruleId, row]),
);

/**
 * The recipes this build ships: the MVP list in product.md (auto contrast, viewport and
 * tabindex; assisted alt text). Every other table row is downgraded to manual guidance with a
 * stated reason, which is the cut-recipe fallback of product.md (03-R4).
 */
export const BUILT_RECIPES: ReadonlySet<RecipeId> = new Set<RecipeId>([
  'contrast-fg',
  'viewport-zoom',
  'tabindex-fix',
  'img-alt',
]);

/** The mode the cheatsheet gives a rule: auto, assisted, or manual for every other id. */
export function tableMode(ruleId: string): Mode {
  return RECIPE_TABLE.get(ruleId)?.mode ?? 'manual';
}

const NOT_BUILT =
  'This fix is not built yet, so no automatic edit. Follow the guidance to fix it by hand.';

function manual(ghost: Ghost, reason?: string): PlanItem {
  const item: PlanItem = {
    ghostId: ghost.id,
    ruleId: ghost.ruleId,
    mode: 'manual',
    recipeId: null,
    title: 'Fix by hand',
    description: 'No automatic change. The guidance says what to change.',
  };
  return reason === undefined ? item : { ...item, reason };
}

function planItem(ghost: Ghost, doc: Document): PlanItem {
  const row = RECIPE_TABLE.get(ghost.ruleId);
  if (row === undefined) return manual(ghost);
  if (!BUILT_RECIPES.has(row.recipeId)) return manual(ghost, NOT_BUILT);
  const el = resolveTarget(doc, ghost.target);
  if (!el.ok) return manual(ghost, el.error);
  const problem = itemProblem(row.recipeId, el.value, ghost);
  if (problem !== null) return manual(ghost, problem);
  const item: PlanItem = {
    ghostId: ghost.id,
    ruleId: ghost.ruleId,
    mode: row.mode,
    recipeId: row.recipeId,
    title: row.title,
    description: row.description,
  };
  return row.input === undefined ? item : { ...item, input: row.input };
}

/**
 * One plan item per ghost, in ghost order (R1.1), with the table's mode (R1.2) unless the ghost
 * is downgraded to manual with a reason (R1.3, R1.4). `doc` is the audit document of the
 * current source (`buildAuditDocument`), so call it again whenever the source changes (R1.5).
 */
export function planExorcism(ghosts: readonly Ghost[], doc: Document): PlanItem[] {
  return ghosts.map((ghost) => planItem(ghost, doc));
}
