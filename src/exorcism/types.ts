// Exorcism data model (spec 03 design.md, "types.ts").

export type Mode = 'auto' | 'assisted' | 'manual';

export type RecipeId =
  | 'contrast-fg'
  | 'link-underline'
  | 'viewport-zoom'
  | 'tabindex-fix'
  | 'scrollable-focus'
  | 'html-lang'
  | 'doc-title'
  | 'img-alt'
  | 'aria-label';

/** What an assisted recipe asks the user for (R3.1). */
export interface InputSpec {
  kind: 'lang' | 'title' | 'alt' | 'label';
  label: string;
  maxLength: number;
  allowDecorative: boolean;
}

/** One plan item per ghost, in ghost order (R1.1). */
export interface PlanItem {
  ghostId: string;
  ruleId: string;
  mode: Mode;
  recipeId: RecipeId | null;
  title: string;
  description: string;
  /** Why the ghost was downgraded to manual (R1.3, R1.4). */
  reason?: string;
  input?: InputSpec;
  prefill?: string;
}

/** The user's answer for one assisted ghost. Only "Decorative image" may produce an empty alt. */
export type UserInput = { text: string } | { decorative: true };
/** Keyed by ghost id. */
export type UserInputs = Record<string, UserInput>;

/**
 * One edit with its before and after values. `before: null` means the attribute (or the
 * `<title>`) did not exist; `after: null` means the attribute is removed.
 *
 * Two clarifications of the design (proposed in docs/SPEC_CHANGES.md): `selector` is the
 * element's structural `:nth-child` path in the audit document, not axe's selector, and a
 * removal also records the attribute's `position`, so a revert puts it back in its place and
 * the serialization is byte-identical again (Property 12).
 */
export type Change =
  | {
      kind: 'attr';
      ghostId: string;
      selector: string;
      name: string;
      before: string | null;
      after: string | null;
      /** Index of the attribute in the element's attribute list, set when it is removed. */
      position?: number;
    }
  | { kind: 'title'; ghostId: string; before: string | null; after: string };

export interface ApplyResult {
  html: string;
  changes: Change[];
  skipped: { ghostId: string; reason: string }[];
}
