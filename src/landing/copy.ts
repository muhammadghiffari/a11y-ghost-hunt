// Copy that appears both in the static markup of index.html (shown before and without
// JavaScript) and in the React page that replaces it. tests/landing/copy.test.ts checks that the
// two say the same thing, so the page does not change its words when the script runs.

export const HERO_HEADLINE = 'Find the ghosts in any page';

export const HERO_SUPPORT =
  'Every problem axe-core detects becomes a ghost on the element it haunts. Apply the safe fixes, undo any of them, and check the rest by hand. Your HTML stays in your browser.';

export const DEMO_ACTION = 'Try the demo in your browser';

export const SOURCE_ACTION = 'Source on GitHub';

export const FOOTER_PRIVACY =
  'The demo processes pages only in your browser: nothing is uploaded, and this site sets no cookies.';

/** Said once, plainly (spec 06 R8.2 and the brief). */
export const AXE_LIMITS =
  'Automated checks such as axe-core find only part of the WCAG problems in a page. Results axe-core cannot decide become Shadows, and a person has to check them, together with everything a machine cannot judge.';
