import { RECIPE_TABLE } from '../plan';
import { validateInput } from '../validate';
import { setAttribute, type Recipe } from './recipe';

/**
 * `image-alt` (R3.1): writes exactly the user's text, trimmed, as `alt`, or `alt=""` when the
 * user marked the image as decorative. Without valid input it changes nothing; the tool never
 * writes alt text of its own.
 */
export const imgAlt: Recipe = {
  id: 'img-alt',
  apply(el, ctx) {
    const spec = RECIPE_TABLE.get('image-alt')?.input;
    if (el.localName !== 'img' || spec === undefined || ctx.input === undefined) return [];
    const value = validateInput(spec, ctx.input);
    if (!value.ok) return [];
    return setAttribute(el, 'alt', value.value, ctx.ghost.id);
  },
};
