import { toHex } from '../core/color';
import { serializeDocument } from '../core/sanitize';
import { buildAuditDocument, stripInjected } from '../core/srcdoc';
import type { Ghost } from '../core/types';
import { contrastInputs, itemProblem } from './checks';
import { RECIPES } from './recipes/index';
import type { Recipe } from './recipes/recipe';
import { resolveTarget } from './select';
import type { ApplyResult, Change, PlanItem, RecipeId, UserInput, UserInputs } from './types';
import { validateInput } from './validate';

function firstById(ghosts: readonly Ghost[]): Map<string, Ghost> {
  const byId = new Map<string, Ghost>();
  for (const ghost of ghosts) if (!byId.has(ghost.id)) byId.set(ghost.id, ghost);
  return byId;
}

/** A plan item that passed every check, with the element it edits. */
interface Ready {
  /** Position in the plan, so results keep plan order. */
  index: number;
  item: PlanItem;
  recipe: Recipe;
  ghost: Ghost;
  el: Element;
  input: UserInput | undefined;
  /** For an assisted item: the validated text it writes. */
  answer: string | undefined;
}

/**
 * Whether the recipe writes a value taken from the ghost (axe's colors, the user's answer)
 * instead of one it reads from the element. Two such items on one element would each write
 * their own value: the last one would win, and applying again would write both once more.
 */
function writesGhostValue(ready: Ready): boolean {
  return ready.item.mode === 'assisted' || ready.item.recipeId === 'contrast-fg';
}

const COLORS_DISAGREE =
  'Other contrast ghosts name this element with different colors, so no automatic edit.';
const ANSWERS_DISAGREE =
  'Another ghost on this element has a different answer, so no automatic edit.';

/**
 * The one item that edits for a group of items with the same recipe on the same element, or
 * the reason none may. Contrast: the colors must agree, and the highest expected ratio wins
 * (the first such item on a tie); a color that reaches it against the shared background
 * reaches every lower ratio too. Assisted: the answers must be equal, since the tool never
 * picks one person's text over another.
 */
function oneEdit(first: Ready, rest: readonly Ready[]): { run: Ready } | { reason: string } {
  if (first.item.recipeId !== 'contrast-fg') {
    return rest.every((r) => r.answer === first.answer)
      ? { run: first }
      : { reason: ANSWERS_DISAGREE };
  }
  let strictest = first;
  let strictestTarget = -Infinity;
  let shared: string | null = null;
  for (const ready of [first, ...rest]) {
    const colors = contrastInputs(ready.ghost);
    if (!colors.ok) return { reason: colors.error };
    const { fg, bg, target } = colors.value;
    const pair = `${toHex(fg)} on ${toHex(bg)}`;
    if (shared !== null && pair !== shared) return { reason: COLORS_DISAGREE };
    shared = pair;
    if (target > strictestTarget) {
      strictest = ready;
      strictestTarget = target;
    }
  }
  return { run: strictest };
}

/**
 * Applies the plan to the Sanitized HTML (R5.1, R6). Auto items always run; an assisted item
 * runs only when the user gave input for it, and is skipped with the validation message when
 * that input is invalid. Every element is resolved in a fresh audit document (the same
 * structure axe saw) before anything is edited, so a selector that does not name exactly one
 * element is skipped, never guessed (R6.4). Items whose recipe writes a value from the ghost
 * and that land on the same element become one edit (`oneEdit`), so the result does not
 * depend on plan order and a second apply changes nothing (R6.2). The injected nodes are
 * stripped before serializing, and the serializer is spec 01's, so the same input always
 * gives the same bytes (R6.5).
 */
export function applyPlan(
  html: string,
  plan: readonly PlanItem[],
  inputs: UserInputs,
  ghosts: readonly Ghost[],
  parser: DOMParser,
): ApplyResult {
  const doc = buildAuditDocument(html, parser);
  const byId = firstById(ghosts);
  const skips: Array<{ index: number; ghostId: string; reason: string }> = [];
  const ready: Ready[] = [];

  plan.forEach((item, index) => {
    const skip = (reason: string): void => {
      skips.push({ index, ghostId: item.ghostId, reason });
    };
    if (item.mode === 'manual' || item.recipeId === null) return;
    const recipe = RECIPES.get(item.recipeId);
    if (recipe === undefined) {
      skip('This fix is not built yet, so no automatic edit.');
      return;
    }
    const ghost = byId.get(item.ghostId);
    if (ghost === undefined) {
      skip('This ghost is not in the current audit, so no automatic edit.');
      return;
    }
    let input: UserInput | undefined;
    let answer: string | undefined;
    if (item.mode === 'assisted') {
      input = Object.hasOwn(inputs, item.ghostId) ? inputs[item.ghostId] : undefined;
      if (input === undefined) return; // not answered yet, so not ready
      if (item.input === undefined) {
        skip('This fix asks for no input, so no automatic edit.');
        return;
      }
      const valid = validateInput(item.input, input);
      if (!valid.ok) {
        skip(valid.error);
        return;
      }
      answer = valid.value;
    }
    const el = resolveTarget(doc, ghost.target);
    if (!el.ok) {
      skip(el.error);
      return;
    }
    const problem = itemProblem(item.recipeId, el.value, ghost);
    if (problem !== null) {
      skip(problem);
      return;
    }
    ready.push({ index, item, recipe, ghost, el: el.value, input, answer });
  });

  // Same element and same recipe, for the recipes that write a value from the ghost.
  const groups = new Map<Element, Map<RecipeId, Ready[]>>();
  for (const r of ready) {
    if (!writesGhostValue(r)) continue;
    const byRecipe = groups.get(r.el) ?? new Map<RecipeId, Ready[]>();
    groups.set(r.el, byRecipe);
    byRecipe.set(r.recipe.id, [...(byRecipe.get(r.recipe.id) ?? []), r]);
  }
  const notRun = new Map<Ready, string | null>(); // null: another item makes the edit
  for (const byRecipe of groups.values()) {
    for (const group of byRecipe.values()) {
      const [first, ...rest] = group;
      if (first === undefined || rest.length === 0) continue;
      const decision = oneEdit(first, rest);
      for (const r of group) {
        if ('reason' in decision) notRun.set(r, decision.reason);
        else if (r !== decision.run) notRun.set(r, null);
      }
    }
  }

  const changes: Change[] = [];
  for (const r of ready) {
    if (notRun.has(r)) {
      const reason = notRun.get(r);
      if (typeof reason === 'string') {
        skips.push({ index: r.index, ghostId: r.item.ghostId, reason });
      }
      continue;
    }
    const ctx =
      r.input === undefined ? { doc, ghost: r.ghost } : { doc, ghost: r.ghost, input: r.input };
    changes.push(...r.recipe.apply(r.el, ctx));
  }

  stripInjected(doc);
  const skipped = skips
    .sort((a, b) => a.index - b.index)
    .map(({ ghostId, reason }) => ({ ghostId, reason }));
  return { html: serializeDocument(doc), changes, skipped };
}

/** The one element a Change's structural selector names, or null. */
function changedElement(doc: Document, selector: string): Element | null {
  try {
    const found = doc.querySelectorAll(selector);
    return found.length === 1 ? (found[0] ?? null) : null;
  } catch {
    return null;
  }
}

/** Puts a removed attribute back at its old place, so the serialization matches again. */
function restoreAttribute(el: Element, name: string, value: string, position: number): void {
  const later = Array.from(el.attributes)
    .slice(position)
    .map((a) => [a.name, a.value] as const);
  for (const [n] of later) el.removeAttribute(n);
  el.setAttribute(name, value);
  for (const [n, v] of later) el.setAttribute(n, v);
}

/**
 * Undoes `changes` on `html`, last first (R6.3). Selectors resolve in the same audit document
 * `applyPlan` used. A `title` change whose `before` is null removes the title it added.
 */
export function revertChanges(html: string, changes: readonly Change[], parser: DOMParser): string {
  const doc = buildAuditDocument(html, parser);
  for (const change of [...changes].reverse()) {
    if (change.kind === 'title') {
      const title = doc.head.querySelector('title');
      if (change.before === null) title?.remove();
      else if (title !== null) title.textContent = change.before;
      continue;
    }
    const el = changedElement(doc, change.selector);
    if (el === null) continue;
    if (change.before === null) el.removeAttribute(change.name);
    else if (change.after === null && change.position !== undefined) {
      restoreAttribute(el, change.name, change.before, change.position);
    } else el.setAttribute(change.name, change.before);
  }
  stripInjected(doc);
  return serializeDocument(doc);
}

/**
 * The Changes that applying this one item would make, for the before/after preview (R7.5).
 * It is `applyPlan` on the same input restricted to the item, so the preview cannot differ
 * from the apply that follows, and nothing is stored.
 */
export function previewItem(
  html: string,
  item: PlanItem,
  inputs: UserInputs,
  ghosts: readonly Ghost[],
  parser: DOMParser,
): Change[] {
  return applyPlan(html, [item], inputs, ghosts, parser).changes;
}
