import { serializeDocument } from '../core/sanitize';
import { buildAuditDocument, stripInjected } from '../core/srcdoc';
import type { Ghost } from '../core/types';
import { itemProblem } from './checks';
import { RECIPES } from './recipes/index';
import { resolveTarget } from './select';
import type { ApplyResult, Change, PlanItem, UserInput, UserInputs } from './types';
import { validateInput } from './validate';

function firstById(ghosts: readonly Ghost[]): Map<string, Ghost> {
  const byId = new Map<string, Ghost>();
  for (const ghost of ghosts) if (!byId.has(ghost.id)) byId.set(ghost.id, ghost);
  return byId;
}

/**
 * Applies the plan to the Sanitized HTML (R5.1, R6). Auto items always run; an assisted item
 * runs only when the user gave input for it, and is skipped with the validation message when
 * that input is invalid. Every element is resolved again in a fresh audit document (the same
 * structure axe saw), so a selector that no longer names exactly one element is skipped, never
 * guessed (R6.4). The injected nodes are stripped before serializing, and the serializer is
 * spec 01's, so the same input always gives the same bytes (R6.5).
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
  const changes: Change[] = [];
  const skipped: ApplyResult['skipped'] = [];
  const skip = (ghostId: string, reason: string): void => {
    skipped.push({ ghostId, reason });
  };

  for (const item of plan) {
    if (item.mode === 'manual' || item.recipeId === null) continue;
    const recipe = RECIPES.get(item.recipeId);
    if (recipe === undefined) {
      skip(item.ghostId, 'This fix is not built yet, so no automatic edit.');
      continue;
    }
    const ghost = byId.get(item.ghostId);
    if (ghost === undefined) {
      skip(item.ghostId, 'This ghost is not in the current audit, so no automatic edit.');
      continue;
    }
    let input: UserInput | undefined;
    if (item.mode === 'assisted') {
      input = Object.hasOwn(inputs, item.ghostId) ? inputs[item.ghostId] : undefined;
      if (input === undefined) continue; // not answered yet, so not ready
      if (item.input === undefined) {
        skip(item.ghostId, 'This fix asks for no input, so no automatic edit.');
        continue;
      }
      const valid = validateInput(item.input, input);
      if (!valid.ok) {
        skip(item.ghostId, valid.error);
        continue;
      }
    }
    const el = resolveTarget(doc, ghost.target);
    if (!el.ok) {
      skip(item.ghostId, el.error);
      continue;
    }
    const problem = itemProblem(item.recipeId, el.value, ghost);
    if (problem !== null) {
      skip(item.ghostId, problem);
      continue;
    }
    const ctx = input === undefined ? { doc, ghost } : { doc, ghost, input };
    changes.push(...recipe.apply(el.value, ctx));
  }

  stripInjected(doc);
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
