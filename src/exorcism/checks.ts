import { parseColor, toHex, type Rgb } from '../core/color';
import type { Ghost, Result } from '../core/types';
import { fixForeground } from './contrast';
import type { RecipeId } from './types';

// Checks shared by the plan and the recipes: what a recipe needs from the ghost and the
// element before it may run (R1.3, R1.4, R2.1).

/** The colors and target a contrast fix needs, parsed from the ghost's axe data. */
export interface ContrastInputs {
  fg: Rgb;
  bg: Rgb;
  target: number;
}

/** R1.4: missing or unreadable contrast data means manual. */
export function contrastInputs(ghost: Ghost): Result<ContrastInputs, string> {
  const data = ghost.contrast;
  if (data === undefined) {
    return { ok: false, error: 'axe reported no colors for this text, so no automatic edit.' };
  }
  const fg = parseColor(data.fgColor);
  const bg = parseColor(data.bgColor);
  if (!fg.ok || !bg.ok) {
    return {
      ok: false,
      error: `axe's colors (${data.fgColor || 'none'} on ${data.bgColor || 'none'}) could not be read, so no automatic edit.`,
    };
  }
  const target = data.expectedContrastRatio;
  if (!Number.isFinite(target) || target < 1) {
    return { ok: false, error: 'axe reported no contrast ratio to reach, so no automatic edit.' };
  }
  return { ok: true, value: { fg: fg.value, bg: bg.value, target } };
}

/** `<meta name="viewport">`, the only element the viewport recipe edits. */
export function isViewportMeta(el: Element): boolean {
  return (
    el.localName === 'meta' && (el.getAttribute('name') ?? '').trim().toLowerCase() === 'viewport'
  );
}

/**
 * Why a recipe may not run on this element for this ghost, or null. Shared by the plan and by
 * `applyPlan`, which checks again on the element it resolves itself.
 */
export function itemProblem(recipeId: RecipeId, el: Element, ghost: Ghost): string | null {
  switch (recipeId) {
    case 'contrast-fg': {
      const inputs = contrastInputs(ghost);
      if (!inputs.ok) return inputs.error;
      const { fg, bg, target } = inputs.value;
      if (!fixForeground(fg, bg, target).ok) {
        return `No lightness of this hue reaches ${String(target)}:1 on ${toHex(bg)}, so no automatic edit.`;
      }
      return null;
    }
    case 'viewport-zoom':
      return isViewportMeta(el)
        ? null
        : 'The element is not a viewport meta element, so no automatic edit.';
    case 'img-alt':
      return el.localName === 'img' ? null : 'The element is not an img, so no automatic edit.';
    default:
      return null;
  }
}
