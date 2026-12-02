import { toHex } from '../../core/color';
import { fixForeground } from '../contrast';
import { contrastInputs } from '../checks';
import { setInlineDeclaration } from './inlineStyle';
import type { Recipe } from './recipe';

/**
 * `color-contrast` (R2.1): sets the inline `color` with `!important` to the nearest same-hue
 * color that meets axe's expected ratio against axe's background. No change when axe's data
 * is missing, the target is unreachable, or the current color already meets it.
 */
export const contrastFg: Recipe = {
  id: 'contrast-fg',
  apply(el, ctx) {
    const inputs = contrastInputs(ctx.ghost);
    if (!inputs.ok) return [];
    const { fg, bg, target } = inputs.value;
    const out = fixForeground(fg, bg, target);
    if (!out.ok || toHex(out.value) === toHex(fg)) return [];
    return setInlineDeclaration(el, 'color', toHex(out.value), true, ctx.ghost.id);
  },
};
