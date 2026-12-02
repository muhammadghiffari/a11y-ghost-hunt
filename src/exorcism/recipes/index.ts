import type { RecipeId } from '../types';
import { contrastFg } from './contrastFg';
import { imgAlt } from './imgAlt';
import type { Recipe } from './recipe';
import { tabindexFix } from './tabindexFix';
import { viewportZoom } from './viewportZoom';

/** The recipes this build ships, by id (see BUILT_RECIPES in plan.ts). */
export const RECIPES: ReadonlyMap<RecipeId, Recipe> = new Map<RecipeId, Recipe>(
  [contrastFg, viewportZoom, tabindexFix, imgAlt].map((recipe) => [recipe.id, recipe]),
);
