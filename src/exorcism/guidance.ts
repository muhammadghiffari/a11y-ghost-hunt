// Manual guidance for every rule id in .kiro/steering/axe-rules-cheatsheet.md (R4.1, R4.2).
// Plain language: what is wrong and who it affects, then what to change.

export interface Guidance {
  why: string;
  how: string;
}

export interface GuidanceView extends Guidance {
  /** axe's own help text and rule page, always shown with the guidance (R4.1). */
  help: string;
  helpUrl: string;
  /** False when the rule has no entry here and the text is axe's help (R4.2). */
  known: boolean;
}

const ARIA_NAME: Guidance = {
  why: 'This element has an ARIA role that needs a name, and it has none, so screen readers announce only the role.',
  how: 'Give it a name with visible text, aria-labelledby or aria-label, as its role requires.',
};

const ARIA_USAGE: Guidance = {
  why: 'ARIA on this element is used in a way its role does not allow, so assistive technology may report the element wrongly.',
  how: 'Fix the role or the ARIA attribute so it follows the ARIA specification. A native HTML element is often the simpler fix.',
};

const DUPLICATE_ID: Guidance = {
  why: 'Two or more elements share this id, so labels and references can point at the wrong one.',
  how: 'Give every id a unique value and update anything that refers to it.',
};

const INVALID_LANG: Guidance = {
  why: 'A lang attribute holds something that is not a valid language code, so screen readers may pick the wrong voice.',
  how: 'Use a valid BCP 47 language code such as en, fr or pt-BR.',
};

/** Exact rule ids, as in the cheatsheet; `aria-*-name` is written out like in species.ts. */
export const GUIDANCE: Readonly<Record<string, Guidance>> = Object.freeze({
  'color-contrast': {
    why: 'The text color is too close to its background, so the text is hard to read, especially with low vision or in bright light.',
    how: 'Make the text darker or lighter until it reaches 4.5:1 against its background, or 3:1 for large text (24 px, or 18.66 px bold).',
  },
  'link-in-text-block': {
    why: 'This link looks like the text around it and differs only by color, so people who cannot see the difference miss it.',
    how: 'Underline links inside text, or give them 3:1 contrast with the surrounding text and a non-color cue on hover and focus.',
  },
  'meta-viewport': {
    why: 'The page stops people from zooming in on phones, which many people with low vision rely on.',
    how: 'Remove user-scalable=no and maximum-scale from the content of the viewport meta element.',
  },
  'meta-viewport-large': {
    why: 'The page limits zooming to less than 500%.',
    how: 'Remove maximum-scale from the viewport meta element, or set it to at least 5.',
  },
  tabindex: {
    why: 'A positive tabindex moves this element ahead of everything else in the keyboard order, so keyboard users jump around the page.',
    how: 'Remove the tabindex, or set it to 0, and place the element where it belongs in the source order.',
  },
  'scrollable-region-focusable': {
    why: 'This area scrolls, but keyboard users cannot reach it to scroll it.',
    how: 'Add tabindex="0" to the scrolling element, or put a focusable element inside it.',
  },
  'html-has-lang': {
    why: 'The page does not say which language it is written in, so screen readers may read it with the wrong pronunciation.',
    how: 'Add a lang attribute to the html element, for example lang="en".',
  },
  'html-lang-valid': INVALID_LANG,
  'html-xml-lang-mismatch': {
    why: 'The lang and xml:lang attributes on the html element name different languages.',
    how: 'Make both name the same language, or remove xml:lang.',
  },
  'valid-lang': INVALID_LANG,
  'document-title': {
    why: 'The page has no title, so tabs and bookmarks cannot be told apart and screen readers announce nothing useful when it opens.',
    how: 'Add a title element in the head that names the page.',
  },
  'image-alt': {
    why: 'The image has no text alternative, so screen reader users do not know what it shows.',
    how: 'Add alt text that says what the image shows or does. If it is only decoration, use alt="".',
  },
  'button-name': {
    why: 'The button has no accessible name, so screen readers announce only "button".',
    how: 'Put visible text in the button. For an icon-only button, add an aria-label that says what it does.',
  },
  'link-name': {
    why: 'The link has no accessible name, so screen readers cannot say where it goes.',
    how: 'Put text in the link, or give an image inside it alt text that names the destination.',
  },
  'select-name': {
    why: 'The drop-down has no label, so screen reader users do not know what it asks for.',
    how: 'Connect a visible label to the select with <label for>, or add an aria-label.',
  },
  label: {
    why: 'The form field has no label, so screen reader users do not know what to enter.',
    how: 'Connect a visible label to the field with <label for>. An aria-label also works, but a visible label helps everyone.',
  },
  'input-image-alt': {
    why: 'The image button has no text alternative, so screen reader users do not know what it does.',
    how: 'Add alt text to the input type="image" that says what the button does.',
  },
  'role-img-alt': {
    why: 'An element with role="img" has no accessible name.',
    how: 'Add an aria-label or aria-labelledby that describes the image.',
  },
  'svg-img-alt': {
    why: 'An SVG with role="img" has no accessible name.',
    how: 'Add a title element as the first child of the SVG, or an aria-label.',
  },
  'object-alt': {
    why: 'The embedded object has no text alternative.',
    how: 'Add an aria-label, aria-labelledby or title that describes the object.',
  },
  'area-alt': {
    why: 'An image map area has no text alternative, so its link has no name.',
    how: 'Add alt text to each area element that names its destination.',
  },
  'frame-title': {
    why: 'The frame has no title, so screen reader users do not know what it contains.',
    how: 'Add a title attribute to the frame that describes its content.',
  },
  'aria-command-name': ARIA_NAME,
  'aria-dialog-name': ARIA_NAME,
  'aria-input-field-name': ARIA_NAME,
  'aria-meter-name': ARIA_NAME,
  'aria-progressbar-name': ARIA_NAME,
  'aria-tab-name': ARIA_NAME,
  'aria-toggle-field-name': ARIA_NAME,
  'aria-tooltip-name': ARIA_NAME,
  'aria-treeitem-name': ARIA_NAME,
  'heading-order': {
    why: 'Heading levels skip a step (for example h2, then h4), which makes the outline of the page hard to follow.',
    how: 'Go down one heading level at a time.',
  },
  'empty-heading': {
    why: 'A heading has no text, so screen readers announce an empty heading.',
    how: 'Put text in the heading, or remove it if it only adds space.',
  },
  'page-has-heading-one': {
    why: 'The page has no level-one heading, so people who move by headings cannot find its main topic.',
    how: 'Add one h1 that names the main content of the page.',
  },
  'landmark-one-main': {
    why: 'The page has no main landmark, so people cannot jump straight to the main content.',
    how: 'Wrap the main content in one main element.',
  },
  'landmark-unique': {
    why: 'Two landmarks of the same kind have the same name or none, so they cannot be told apart.',
    how: 'Give each of them a distinct aria-label or aria-labelledby.',
  },
  'landmark-no-duplicate-main': {
    why: 'The page has more than one main landmark.',
    how: 'Keep one main element and turn the others into section or div elements.',
  },
  region: {
    why: 'Some content is outside every landmark, so people who move by landmarks can miss it.',
    how: 'Put all content inside landmarks such as header, nav, main and footer.',
  },
  bypass: {
    why: 'There is no way to skip the repeated content, so keyboard users have to tab through it on every page.',
    how: 'Add a skip link to the main content, or structure the page with landmarks and headings.',
  },
  list: {
    why: 'A list has a direct child that is not an li element, so screen readers may announce the list wrongly.',
    how: 'Make every direct child of ul and ol an li; move anything else inside an li or out of the list.',
  },
  listitem: {
    why: 'An li element is not inside a ul or ol, so it is not announced as part of a list.',
    how: 'Put the li inside a ul or ol.',
  },
  'definition-list': {
    why: 'A dl element contains something other than dt and dd elements (or div groups of them).',
    how: 'Use only dt and dd inside dl, optionally grouped in div elements.',
  },
  dlitem: {
    why: 'A dt or dd element is not inside a dl.',
    how: 'Put dt and dd elements inside a dl.',
  },
  'nested-interactive': {
    why: 'An interactive element contains another one, so screen readers and keyboards may skip the inner control.',
    how: 'Do not nest controls; move the inner control out of the outer one.',
  },
  'focus-order-semantics': {
    why: 'An element in the tab order has a role that is not interactive, so its purpose is unclear.',
    how: 'Give it an interactive role, or take it out of the tab order.',
  },
  'aria-hidden-focus': {
    why: 'A focusable element is inside content hidden with aria-hidden, so keyboard users reach something screen readers do not announce.',
    how: 'Remove aria-hidden, or make the elements inside it unfocusable (disabled, or tabindex="-1").',
  },
  'aria-allowed-attr': ARIA_USAGE,
  'aria-required-attr': ARIA_USAGE,
  'aria-roles': ARIA_USAGE,
  'aria-valid-attr': ARIA_USAGE,
  'target-size': {
    why: 'The target is smaller than 24 by 24 CSS pixels and close to other targets, so it is easy to miss.',
    how: 'Make the target at least 24 by 24 CSS pixels, or leave enough space around it.',
  },
  'duplicate-id': DUPLICATE_ID,
  'duplicate-id-active': DUPLICATE_ID,
  'duplicate-id-aria': DUPLICATE_ID,
});

/**
 * The guidance for a rule: its own entry, the shared ARIA entry for any other `aria-` rule
 * (Hex in the cheatsheet), or axe's help and rule page for everything else (R4.2).
 */
export function guidanceFor(ruleId: string, axeHelp: string, axeHelpUrl: string): GuidanceView {
  const exact = Object.hasOwn(GUIDANCE, ruleId) ? GUIDANCE[ruleId] : undefined;
  const entry = exact ?? (ruleId.startsWith('aria-') ? ARIA_USAGE : undefined);
  if (entry !== undefined) return { ...entry, help: axeHelp, helpUrl: axeHelpUrl, known: true };
  return {
    why: axeHelp,
    how: 'Open the rule page for the full explanation and how to fix it.',
    help: axeHelp,
    helpUrl: axeHelpUrl,
    known: false,
  };
}
