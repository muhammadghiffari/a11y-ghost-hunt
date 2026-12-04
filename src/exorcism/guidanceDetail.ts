// Detailed fix guides, one per axe rule or group of rules (spec 03, Requirements 4.3 to 4.6).
// The short text in guidance.ts stays as it is and is always shown; a guide here adds to it.
// Every text is written for this project in plain language. Sources are linked, not copied.
// Pure data and string functions: no DOM, no React, no network.

import type { WcagLevel } from '../core/wcag22';
import { guidanceFor, type GuidanceView } from './guidance';
import type { GuideSource } from './guidanceSources';

/** The axe-core release the examples are checked against (tests compare it with the package). */
export const GUIDE_AXE_VERSION = '4.14.1';

export interface GuideCriterion {
  readonly id: string;
  readonly name: string;
  readonly level: WcagLevel;
  readonly understandingUrl: string;
}

export interface GuideSnippet {
  readonly markup: string;
  /** One line on why this markup is wrong (bad) or right (good). */
  readonly why: string;
}

export interface GuideExample {
  /** The axe rule this pair shows; a guide shared by several rules has a pair for each. */
  readonly ruleId: string;
  /** `fragment`: shown inside the body of `examplePage`; `document`: a whole page. */
  readonly scope: 'fragment' | 'document';
  readonly bad: GuideSnippet;
  readonly good: GuideSnippet;
}

export type VerifyMethod = 'keyboard' | 'screen-reader' | 'zoom' | 'visual';

export interface GuideVerifyStep {
  readonly method: VerifyMethod;
  readonly text: string;
}

export interface GuideDetail {
  /** The axe rule ids this guide is for. */
  readonly rules: readonly string[];
  readonly summary: string;
  /** Who is affected, in plain words. */
  readonly affected: string;
  /** The WCAG 2.2 criteria axe maps these rules to; empty for an axe best practice. */
  readonly criteria: readonly GuideCriterion[];
  /** Numbered, imperative steps that need no prior knowledge. */
  readonly steps: readonly string[];
  readonly examples: readonly GuideExample[];
  readonly mistakes: readonly string[];
  /** How to check the fix by hand, in a few lines. */
  readonly verify: readonly GuideVerifyStep[];
  /** One sentence: what automated tools miss here, and that the hand check closes it. */
  readonly automationLimit: string;
  readonly sources: readonly GuideSource[];
  /**
   * Set when axe needs a real browser to judge these examples (layout, frames, or a page-level
   * result that jsdom leaves incomplete). The unit test skips them in jsdom with this reason;
   * the Chromium e2e test checks them.
   */
  readonly browserOnly?: string;
}

/** The clean page a `fragment` example is placed in, so only the fragment can fail. */
export function examplePage(fragment: string): string {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<title>Example</title>',
    '</head>',
    '<body>',
    '<main>',
    '<h1>Example</h1>',
    fragment,
    '</main>',
    '</body>',
    '</html>',
  ].join('\n');
}

/** The whole page an example is checked as. */
export function exampleDocument(example: GuideExample, side: 'bad' | 'good'): string {
  const markup = example[side].markup;
  return example.scope === 'document' ? markup : examplePage(markup);
}

// --- Small builders, so URLs are written one way only ---------------------------------------

const AXE_DOCS = 'https://dequeuniversity.com/rules/axe/4.14/';
const UNDERSTANDING = 'https://www.w3.org/WAI/WCAG22/Understanding/';
const TECHNIQUES = 'https://www.w3.org/WAI/WCAG22/Techniques/';
const APG = 'https://www.w3.org/WAI/ARIA/apg/';
const MDN = 'https://developer.mozilla.org/en-US/docs/Web/';

function crit(id: string, name: string, level: WcagLevel, slug: string): GuideCriterion {
  return { id, name, level, understandingUrl: `${UNDERSTANDING}${slug}.html` };
}

function understanding(c: GuideCriterion): GuideSource {
  return {
    title: `Understanding ${c.id} ${c.name}`,
    url: c.understandingUrl,
    kind: 'w3c-understanding',
  };
}

function axeRule(ruleId: string): GuideSource {
  return {
    title: `axe rule ${ruleId} (Deque University)`,
    url: `${AXE_DOCS}${ruleId}`,
    kind: 'axe',
  };
}

function technique(path: string, title: string): GuideSource {
  return { title, url: `${TECHNIQUES}${path}`, kind: 'w3c-technique' };
}

function apg(path: string, title: string): GuideSource {
  return { title, url: `${APG}${path}`, kind: 'apg' };
}

function mdn(path: string, title: string): GuideSource {
  return { title, url: `${MDN}${path}`, kind: 'mdn' };
}

const SC_111 = crit('1.1.1', 'Non-text Content', 'A', 'non-text-content');
const SC_131 = crit('1.3.1', 'Info and Relationships', 'A', 'info-and-relationships');
const SC_141 = crit('1.4.1', 'Use of Color', 'A', 'use-of-color');
const SC_143 = crit('1.4.3', 'Contrast (Minimum)', 'AA', 'contrast-minimum');
const SC_144 = crit('1.4.4', 'Resize Text', 'AA', 'resize-text');
const SC_211 = crit('2.1.1', 'Keyboard', 'A', 'keyboard');
const SC_213 = crit('2.1.3', 'Keyboard (No Exception)', 'AAA', 'keyboard-no-exception');
const SC_242 = crit('2.4.2', 'Page Titled', 'A', 'page-titled');
const SC_244 = crit('2.4.4', 'Link Purpose (In Context)', 'A', 'link-purpose-in-context');
const SC_258 = crit('2.5.8', 'Target Size (Minimum)', 'AA', 'target-size-minimum');
const SC_311 = crit('3.1.1', 'Language of Page', 'A', 'language-of-page');
const SC_312 = crit('3.1.2', 'Language of Parts', 'AA', 'language-of-parts');
const SC_412 = crit('4.1.2', 'Name, Role, Value', 'A', 'name-role-value');

const SR_NAME_CHECK =
  'Turn on a screen reader (NVDA or Narrator on Windows, VoiceOver on Mac with Command+F5) and move to the element with Tab.';

const ICON =
  '<svg aria-hidden="true" width="16" height="16"><path d="M2 2l12 12M14 2L2 14"></path></svg>';

const PAGE_JSDOM_INCOMPLETE =
  'axe decides this page-level rule after the whole page is read, and in jsdom it always reports the result as incomplete.';

// --- The guides, in the priority order of the request ----------------------------------------

const BUTTON_NAME: GuideDetail = {
  rules: ['button-name'],
  summary:
    'A button needs a name that says what it does. Without one, a screen reader says only "button", and nobody using voice control can say its name to press it.',
  affected:
    'People who use a screen reader, who hear "button" with no hint of what it does, and people who use voice control, who press buttons by saying their names.',
  criteria: [SC_412],
  steps: [
    'Find the button in your source. The HTML snippet above shows which one.',
    'If the button shows words, put those words inside the button element itself.',
    'If the button shows only an icon, add aria-label to the button with the action, for example aria-label="Close".',
    'Name the action, not the picture: "Search", not "Magnifying glass".',
    'If the icon is an svg or img that means nothing on its own, hide it with aria-hidden="true" so it is not read as well.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'button-name',
      scope: 'fragment',
      bad: {
        markup: `<button type="button">\n  ${ICON}\n</button>`,
        why: 'The only content is an icon hidden from screen readers, so the button has no name.',
      },
      good: {
        markup: `<button type="button" aria-label="Close">\n  ${ICON}\n</button>`,
        why: 'aria-label gives the icon button the name "Close".',
      },
    },
    {
      ruleId: 'button-name',
      scope: 'fragment',
      bad: {
        markup: '<button type="submit"></button>',
        why: 'An empty button has no text to use as a name.',
      },
      good: {
        markup: '<button type="submit">Place order</button>',
        why: 'The visible text is the name, so everyone gets the same words.',
      },
    },
  ],
  mistakes: [
    'Using a div or span with a click handler instead of a button. It has no role, no name and no keyboard support.',
    'Relying on the title attribute. It gives a name, but people on touch screens and keyboards never see the tooltip.',
    'Giving an aria-label that differs from the visible text. People using voice control say what they see, so the name should start with the visible words.',
    'Naming the icon instead of the action, such as "X" or "chevron".',
  ],
  verify: [
    {
      method: 'keyboard',
      text: 'Press Tab until the button has focus. You should see a focus outline, and Enter or Space should press it.',
    },
    {
      method: 'screen-reader',
      text: `${SR_NAME_CHECK} It should read the action, then "button".`,
    },
  ],
  automationLimit:
    'axe can tell that a button has no name, but not whether the name you give it describes the action, which only the screen reader check shows.',
  sources: [
    understanding(SC_412),
    technique(
      'failures/F68',
      'F68: Failure due to a control without a programmatically determined name',
    ),
    technique('aria/ARIA14', 'ARIA14: Using aria-label where a visible label cannot be used'),
    apg('patterns/button/', 'ARIA Authoring Practices: Button pattern'),
    mdn('HTML/Element/button', 'MDN: The button element'),
    axeRule('button-name'),
  ],
};

const LINK_NAME: GuideDetail = {
  rules: ['link-name'],
  summary:
    'A link needs text that says where it goes. A link that holds only an image without alt text, or only an icon, is read as "link" with no destination.',
  affected:
    'People who use a screen reader, who often bring up a list of all links to move around a page, and people who use voice control, who follow a link by saying its text.',
  criteria: [SC_244, SC_412],
  steps: [
    'Find the link in your source. The HTML snippet above shows which one.',
    'If the link holds only an image, give the image alt text that names the destination, for example alt="Home".',
    'If the link holds only an icon, add aria-label to the link with the destination, for example aria-label="Shopping cart".',
    'If the link text is hidden with display: none, make it visible, or hide it only visually with a class that keeps it readable for screen readers.',
    'Make the name clear on its own: "Opening hours", not "Click here".',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'link-name',
      scope: 'fragment',
      bad: {
        markup: `<a href="/cart">\n  ${ICON}\n</a>`,
        why: 'The icon is hidden from screen readers and there is no text, so the link has no name.',
      },
      good: {
        markup: `<a href="/cart" aria-label="Shopping cart">\n  ${ICON}\n</a>`,
        why: 'aria-label names the destination of the icon link.',
      },
    },
    {
      ruleId: 'link-name',
      scope: 'fragment',
      bad: {
        markup: '<a href="/">\n  <img src="logo.png" alt="">\n</a>',
        why: 'alt="" marks the only image as decorative, which leaves the link with no name.',
      },
      good: {
        markup: '<a href="/">\n  <img src="logo.png" alt="Home">\n</a>',
        why: 'The alt text of the only image becomes the name of the link.',
      },
    },
  ],
  mistakes: [
    'Using the same vague text for different links, such as "Read more" or "Click here". axe cannot catch this.',
    'Describing the picture instead of the destination, such as alt="Logo" on a link to the home page.',
    'Leaving out that a link opens a new window or downloads a file.',
    'Building links from a div or span with a click handler. They cannot be reached with the keyboard.',
  ],
  verify: [
    {
      method: 'keyboard',
      text: 'Press Tab until the link has focus. You should see a focus outline, and Enter should follow it.',
    },
    {
      method: 'screen-reader',
      text: 'Open the list of links of your screen reader (NVDA: Insert+F7; VoiceOver: Control+Option+U, then the arrow keys to Links). Every link should make sense on its own.',
    },
  ],
  automationLimit:
    'axe finds links with no name at all, but not names that are vague or wrong, so read the list of links yourself.',
  sources: [
    understanding(SC_244),
    understanding(SC_412),
    technique('html/H30', 'H30: Providing link text that describes the purpose of a link'),
    technique('failures/F89', 'F89: Failure due to an image link without an accessible name'),
    technique('aria/ARIA8', 'ARIA8: Using aria-label for link purpose'),
    mdn('HTML/Element/a', 'MDN: The a element'),
    axeRule('link-name'),
  ],
};

const IMAGE_ALT: GuideDetail = {
  rules: ['image-alt'],
  summary:
    'Every img needs an alt attribute. Put in it what the image tells the reader. If the image adds nothing, use an empty alt so that screen readers skip it.',
  affected:
    'People who are blind or have low vision and use a screen reader, and anyone whose images do not load. Without alt, many screen readers read the file name instead.',
  criteria: [SC_111],
  steps: [
    'Find the image in your source. The HTML snippet above shows which one.',
    'Ask what a reader would miss if the image were gone. That is what the alt text should say.',
    'If the image carries information, write it in a short phrase in alt. Leave out "image of", because screen readers already say it is an image.',
    'If the image is a link or a button, describe where it goes or what it does instead.',
    'If the image is decoration, or only repeats the text next to it, write alt="" with nothing between the quotes.',
    'If the image is complex, such as a chart, keep alt short and give the full information in the text of the page.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'image-alt',
      scope: 'fragment',
      bad: {
        markup: '<img src="opening-hours.png" width="300" height="80">',
        why: 'There is no alt attribute, so a screen reader may read the file name.',
      },
      good: {
        markup:
          '<img src="opening-hours.png" width="300" height="80"\n     alt="Open Tuesday to Sunday, 7 am to 3 pm">',
        why: 'The alt text gives the same information as the picture.',
      },
    },
    {
      ruleId: 'image-alt',
      scope: 'fragment',
      bad: {
        markup: '<img src="divider.png" width="300" height="10">',
        why: 'Even a decorative image needs alt, or it is read as a file name.',
      },
      good: {
        markup: '<img src="divider.png" width="300" height="10" alt="">',
        why: 'An empty alt tells screen readers to skip a purely decorative image.',
      },
    },
  ],
  mistakes: [
    'Using the file name, or words like "image" or "photo", as the alt text.',
    'Writing a long description of a decorative image, which adds noise for screen reader users.',
    'Repeating the caption or the text next to the image word for word.',
    'Putting the description only in the title attribute, which many people never see or hear.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: 'Read the page with a screen reader. Each image should be read by its alt text, and decorative ones should be skipped.',
    },
    {
      method: 'visual',
      text: 'Turn images off in the browser settings and read the page. Nothing important should be lost.',
    },
  ],
  automationLimit:
    'axe can tell that alt is missing, but not whether the words you write match the image, which only a person reading the page can judge.',
  sources: [
    understanding(SC_111),
    technique('html/H37', 'H37: Using alt attributes on img elements'),
    technique('failures/F65', 'F65: Failure due to omitting the alt attribute'),
    mdn('HTML/Element/img', 'MDN: The img element'),
    axeRule('image-alt'),
  ],
};

const COLOR_CONTRAST: GuideDetail = {
  rules: ['color-contrast'],
  summary:
    'Text must stand out from its background by a contrast ratio of at least 4.5:1, or 3:1 for large text (about 24 px, or about 18.5 px bold).',
  affected:
    'People with low vision, people with color vision deficiencies, many older people, and anyone reading a screen in bright light.',
  criteria: [SC_143],
  steps: [
    'Note the text color and the background color. This ghost shows both, with their contrast ratio.',
    'Open a contrast checker, such as the color picker in the browser developer tools, which shows the ratio.',
    'Darken light text, or lighten dark text, until the ratio is at least 4.5:1, or 3:1 for large text. Keeping the same hue keeps the design close to the original.',
    'Change the color where your stylesheet defines it, so that every place that uses it is fixed at once.',
    'Check the hover and focus states and every background the text can appear on.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'color-contrast',
      scope: 'fragment',
      bad: {
        markup: '<p style="color: #999999; background: #ffffff">Orders close at noon.</p>',
        why: '#999999 on white has a contrast ratio of about 2.8:1, below 4.5:1.',
      },
      good: {
        markup: '<p style="color: #595959; background: #ffffff">Orders close at noon.</p>',
        why: '#595959 on white has a contrast ratio of about 7:1.',
      },
    },
  ],
  mistakes: [
    'Checking only the normal state, and not hover, focus or visited links.',
    'Lowering contrast with opacity, which makes text paler just like a lighter color does.',
    'Measuring text over a photo or gradient at one spot only. Check the lightest and darkest parts behind the text.',
    'Fixing one element with an inline style while the stylesheet keeps the old color everywhere else.',
  ],
  verify: [
    {
      method: 'visual',
      text: 'Inspect the text in the browser developer tools and open the color picker of its color. The contrast ratio should be at least 4.5:1, or 3:1 for large text.',
    },
    {
      method: 'zoom',
      text: 'Zoom to 200% and read the page with the screen brightness turned down. All text should still be easy to read.',
    },
  ],
  automationLimit:
    'axe cannot measure text over images, gradients or states it does not see, such as hover, so check those by eye.',
  sources: [
    understanding(SC_143),
    technique('general/G18', 'G18: Ensuring a contrast ratio of at least 4.5:1'),
    axeRule('color-contrast'),
  ],
  browserOnly:
    'axe needs rendered colors and layout to measure contrast, which jsdom does not have.',
};

const LABEL: GuideDetail = {
  rules: ['label'],
  summary:
    'Every form field needs a label that says what to enter. The best label is visible text tied to the field with a label element.',
  affected:
    'People who use a screen reader, who otherwise hear only "edit text", and people with memory or attention difficulties, who lose the hint once a placeholder disappears.',
  criteria: [SC_412],
  steps: [
    'Find the field in your source. The HTML snippet above shows which one.',
    'Write a short visible label, such as "Email address".',
    'Put the label text in a label element and connect it: give the field an id, and give the label for="" with the same id.',
    'If a visible label is really not possible, for example a search field next to a Search button, add aria-label to the field.',
    'Use a placeholder only for an example of the format, never as the only label.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'label',
      scope: 'fragment',
      bad: {
        markup: '<span>Email</span>\n<input type="email" name="email">',
        why: 'The word "Email" is next to the field but not connected to it.',
      },
      good: {
        markup: '<label for="email">Email</label>\n<input type="email" id="email" name="email">',
        why: 'The label for matches the id of the field, so the field is named "Email".',
      },
    },
  ],
  mistakes: [
    'Using a placeholder as the only label. It disappears as soon as someone types.',
    'Pointing for="" at an id that does not exist, or that two fields share.',
    'Using one label for several fields, such as day, month and year.',
    'Writing an aria-label that says something different from the visible label.',
  ],
  verify: [
    {
      method: 'visual',
      text: 'Click the label text. The cursor should move into its field.',
    },
    {
      method: 'screen-reader',
      text: `${SR_NAME_CHECK} It should read the label and then the kind of field, for example "Email, edit text".`,
    },
  ],
  automationLimit:
    'axe checks that a field has a name, but not that the name tells people what to enter, which the screen reader check shows.',
  sources: [
    understanding(SC_412),
    technique('html/H44', 'H44: Using label elements to associate text labels with form controls'),
    technique(
      'failures/F68',
      'F68: Failure due to a control without a programmatically determined name',
    ),
    mdn('HTML/Element/label', 'MDN: The label element'),
    axeRule('label'),
  ],
};

const HEADINGS_LIST =
  'Open the list of headings of your screen reader (NVDA: Insert+F7, then Headings; VoiceOver: Control+Option+U, then the arrow keys to Headings).';

const HEADING_ORDER: GuideDetail = {
  rules: ['heading-order'],
  summary:
    'Headings should go down one level at a time: h2 under h1, h3 under h2. A skipped level makes it look as if part of the outline is missing.',
  affected:
    'People who use a screen reader, who move through a page by its headings and use the levels to understand how the sections fit together.',
  criteria: [],
  steps: [
    'List the headings of the page in order. The check below shows a quick way.',
    'Find the place where the level jumps down by more than one, for example from h2 to h4.',
    'Change the lower heading to the next level (h4 to h3), or add the missing heading if a section really lacks one.',
    'If you picked a level for its size, keep the right level and change the size in CSS.',
    'Go back up as many levels as you need when a new section starts, for example from h4 to h2. That is allowed.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'heading-order',
      scope: 'fragment',
      bad: {
        markup: '<h3>Our breads</h3>\n<p>Baked every morning.</p>',
        why: 'The page goes from its h1 straight to an h3.',
      },
      good: {
        markup: '<h2>Our breads</h2>\n<p>Baked every morning.</p>',
        why: 'The first section under the h1 is an h2.',
      },
    },
  ],
  mistakes: [
    'Choosing a heading level for its font size.',
    'Using heading elements for text that is not a heading, such as a bold note.',
    'Fixing the order by turning real headings into plain bold text.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: `${HEADINGS_LIST} Read the outline: each heading should sit one level below the section it belongs to.`,
    },
  ],
  automationLimit:
    'axe checks the order of the levels, not whether each heading describes its section, so read the outline yourself.',
  sources: [
    technique('html/H42', 'H42: Using h1 to h6 to identify headings'),
    mdn('HTML/Element/Heading_Elements', 'MDN: The h1 to h6 elements'),
    axeRule('heading-order'),
  ],
};

const EMPTY_HEADING: GuideDetail = {
  rules: ['empty-heading'],
  summary:
    'A heading must contain text that a screen reader can read. An empty heading is announced as "heading" with nothing after it.',
  affected: 'People who use a screen reader and move through the page by its headings.',
  criteria: [],
  steps: [
    'Find the heading in your source. The HTML snippet above shows which one.',
    'If it should hold a title, put the title text in it.',
    'If its text is an image, give the image alt text with the words it shows.',
    'If it is there only for spacing or a decorative line, replace it with a div or a CSS margin.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'empty-heading',
      scope: 'fragment',
      bad: {
        markup: '<h2></h2>\n<p>Fresh from the oven.</p>',
        why: 'The heading has no text at all.',
      },
      good: {
        markup: '<h2>Today’s specials</h2>\n<p>Fresh from the oven.</p>',
        why: 'The heading names the section below it.',
      },
    },
    {
      ruleId: 'empty-heading',
      scope: 'fragment',
      bad: {
        markup: '<h2><img src="specials.png" alt=""></h2>',
        why: 'The only content is an image marked as decorative, so the heading reads as empty.',
      },
      good: {
        markup: '<h2><img src="specials.png" alt="Today’s specials"></h2>',
        why: 'The alt text gives the heading its words.',
      },
    },
  ],
  mistakes: [
    'Leaving empty headings from a template or a content editor in the page.',
    'Hiding the heading text with aria-hidden while the heading itself stays.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: `${HEADINGS_LIST} No entry should be blank.`,
    },
  ],
  automationLimit:
    'axe finds headings with no text, but not headings whose text says nothing useful, so read the list of headings yourself.',
  sources: [
    technique('html/H42', 'H42: Using h1 to h6 to identify headings'),
    mdn('HTML/Element/Heading_Elements', 'MDN: The h1 to h6 elements'),
    axeRule('empty-heading'),
  ],
};

const PAGE_HAS_HEADING_ONE: GuideDetail = {
  rules: ['page-has-heading-one'],
  summary:
    'A page should have an h1 that names its main content. It is the first place people go when they jump through a page by headings.',
  affected:
    'People who use a screen reader, who often jump to the first h1 to find where the content starts.',
  criteria: [],
  steps: [
    'Decide in a few words what the page is about.',
    'Add an h1 with those words at the start of the main content, or change the heading that already names the page into an h1.',
    'Keep the h1 close to the wording of the page title.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'page-has-heading-one',
      scope: 'document',
      bad: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Opening hours</title>\n</head>\n<body>\n<main>\n<h2>Opening hours</h2>\n<p>Tuesday to Sunday, 7 am to 3 pm.</p>\n</main>\n</body>\n</html>',
        why: 'The page title is an h2, so the page has no h1.',
      },
      good: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Opening hours</title>\n</head>\n<body>\n<main>\n<h1>Opening hours</h1>\n<p>Tuesday to Sunday, 7 am to 3 pm.</p>\n</main>\n</body>\n</html>',
        why: 'The heading that names the page is an h1.',
      },
    },
  ],
  mistakes: [
    'Making the site logo the h1 on every page, so every page has the same h1.',
    'Hiding the h1 off screen while showing a different visible title.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: `${HEADINGS_LIST} The first level 1 heading should name the page.`,
    },
  ],
  automationLimit: 'axe checks that an h1 exists, not that it names the page, so read it yourself.',
  sources: [
    technique('html/H42', 'H42: Using h1 to h6 to identify headings'),
    mdn('HTML/Element/Heading_Elements', 'MDN: The h1 to h6 elements'),
    axeRule('page-has-heading-one'),
  ],
  browserOnly: PAGE_JSDOM_INCOMPLETE,
};

const LANDMARKS_LIST =
  'Open the list of landmarks of your screen reader (NVDA: Insert+F7, then Landmarks; VoiceOver: Control+Option+U, then the arrow keys to Landmarks).';

const LANDMARK_ONE_MAIN: GuideDetail = {
  rules: ['landmark-one-main'],
  summary:
    'A page needs one main landmark around its main content, so that people can jump straight past the header and the menus.',
  affected:
    'People who use a screen reader, who use landmarks to jump to the part of the page they need.',
  criteria: [],
  steps: [
    'Find where the main content starts and ends: everything that is not the header, the navigation or the footer.',
    'Wrap that content in one main element.',
    'Keep only one main element visible on a page.',
    'If you have a skip link, point it at the main element.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'landmark-one-main',
      scope: 'document',
      bad: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<header><p>The bakery</p></header>\n<div class="content">\n<h1>Menu</h1>\n<p>Sourdough, rye and spelt.</p>\n</div>\n<footer><p>Open daily.</p></footer>\n</body>\n</html>',
        why: 'The content is in a div, so the page has no main landmark.',
      },
      good: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<header><p>The bakery</p></header>\n<main class="content">\n<h1>Menu</h1>\n<p>Sourdough, rye and spelt.</p>\n</main>\n<footer><p>Open daily.</p></footer>\n</body>\n</html>',
        why: 'The main element marks where the content is.',
      },
    },
  ],
  mistakes: [
    'Putting the header or the footer inside main.',
    'Using several main elements, for example one per article.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: `${LANDMARKS_LIST} There should be exactly one main landmark, and it should hold the content.`,
    },
  ],
  automationLimit:
    'axe checks that a main landmark exists, not that it holds the right content, so look at what it wraps.',
  sources: [
    apg('practices/landmark-regions/', 'ARIA Authoring Practices: Landmark regions'),
    technique('aria/ARIA11', 'ARIA11: Using ARIA landmarks to identify regions of a page'),
    mdn('HTML/Element/main', 'MDN: The main element'),
    axeRule('landmark-one-main'),
  ],
  browserOnly: PAGE_JSDOM_INCOMPLETE,
};

const REGION: GuideDetail = {
  rules: ['region'],
  summary:
    'All content should be inside a landmark: header, nav, main, aside or footer. Content outside them is easy to miss for people who move by landmarks.',
  affected:
    'People who use a screen reader and jump from landmark to landmark instead of reading every line.',
  criteria: [],
  steps: [
    'Find the content that is outside every landmark. The HTML snippet above shows it.',
    'Decide where it belongs: the site banner in header, menus in nav, the content of the page in main, side notes in aside, and the bottom of the page in footer.',
    'Move the content into that element, or wrap it in one.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'region',
      scope: 'document',
      bad: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<p>Free delivery this week.</p>\n<main>\n<h1>Menu</h1>\n<p>Sourdough, rye and spelt.</p>\n</main>\n</body>\n</html>',
        why: 'The delivery note is outside every landmark.',
      },
      good: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<header>\n<p>Free delivery this week.</p>\n</header>\n<main>\n<h1>Menu</h1>\n<p>Sourdough, rye and spelt.</p>\n</main>\n</body>\n</html>',
        why: 'The note is now in the header landmark.',
      },
    },
  ],
  mistakes: [
    'Wrapping everything in one big section element, which is not a landmark unless it has a name.',
    'Leaving cookie banners and announcements outside every landmark.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: `${LANDMARKS_LIST} Visit each landmark: together they should hold everything on the page.`,
    },
  ],
  automationLimit:
    'axe finds content outside landmarks, but not content in the wrong landmark, so check where each part sits.',
  sources: [
    apg('practices/landmark-regions/', 'ARIA Authoring Practices: Landmark regions'),
    technique('aria/ARIA11', 'ARIA11: Using ARIA landmarks to identify regions of a page'),
    axeRule('region'),
  ],
};

const DOCUMENT_TITLE: GuideDetail = {
  rules: ['document-title'],
  summary:
    'Every page needs a title element that says what the page is. A screen reader reads it first, and it names the tab, the bookmark and the history entry.',
  affected:
    'People who use a screen reader, people with many tabs open, and people with memory difficulties who use the tab name to find their place.',
  criteria: [SC_242],
  steps: [
    'Open the head of the page.',
    'Add a title element if there is none, or fill it if it is empty.',
    'Put the part that is unique to the page first: "Opening hours - Bakery", not "Bakery - Opening hours".',
    'Give every page its own title. In a single-page app, change the title when the view changes.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'document-title',
      scope: 'document',
      bad: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n</head>\n<body>\n<main>\n<h1>Opening hours</h1>\n</main>\n</body>\n</html>',
        why: 'The head has no title element.',
      },
      good: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Opening hours - Bakery</title>\n</head>\n<body>\n<main>\n<h1>Opening hours</h1>\n</main>\n</body>\n</html>',
        why: 'The title names the page first, then the site.',
      },
    },
  ],
  mistakes: [
    'Using the same title on every page, such as the site name.',
    'Using a file name or "Untitled" as the title.',
  ],
  verify: [
    {
      method: 'visual',
      text: 'Read the browser tab. It should tell you which page this is, even with ten tabs of the same site open.',
    },
    {
      method: 'screen-reader',
      text: 'Reload the page with a screen reader on. It should read the title first.',
    },
  ],
  automationLimit:
    'axe checks that a title exists, not that it describes the page, so read it yourself.',
  sources: [
    understanding(SC_242),
    technique('html/H25', 'H25: Providing a title using the title element'),
    technique('general/G88', 'G88: Providing descriptive titles for web pages'),
    mdn('HTML/Element/title', 'MDN: The title element'),
    axeRule('document-title'),
  ],
};

const HTML_HAS_LANG: GuideDetail = {
  rules: ['html-has-lang'],
  summary:
    'The html element needs a lang attribute with the language of the page. Screen readers use it to pick the right voice and pronunciation.',
  affected:
    'People who use a screen reader or a braille display, and people who rely on the browser to translate the page.',
  criteria: [SC_311],
  steps: [
    'Find the html element at the very top of the page.',
    'Add lang with the code of the main language: lang="en" for English, lang="fr" for French, lang="pt-BR" for Brazilian Portuguese.',
    'Choose the language most of the page is written in.',
    'Mark passages in another language on their own element, for example <span lang="de">.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'html-has-lang',
      scope: 'document',
      bad: {
        markup:
          '<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n</main>\n</body>\n</html>',
        why: 'The html element has no lang attribute.',
      },
      good: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n</main>\n</body>\n</html>',
        why: 'lang="en" says the page is in English.',
      },
    },
  ],
  mistakes: [
    'Writing the name of the language, such as lang="english", instead of its code.',
    'Putting lang on the body instead of the html element.',
    'Copying a template with lang="en" onto a page written in another language. axe cannot catch this.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: 'Listen to the first paragraph with a screen reader. The voice should speak the language of the page, not read it with a foreign accent.',
    },
  ],
  automationLimit:
    'axe checks that lang is present, not that it names the language the page is really written in, which only listening shows.',
  sources: [
    understanding(SC_311),
    technique('html/H57', 'H57: Using the language attribute on the html element'),
    mdn('HTML/Global_attributes/lang', 'MDN: The lang attribute'),
    axeRule('html-has-lang'),
  ],
};

const LIST: GuideDetail = {
  rules: ['list'],
  summary:
    'A ul or ol may have only li elements as direct children (script and template are also allowed). Anything else breaks the list, and screen readers may give the wrong number of items.',
  affected:
    'People who use a screen reader, who hear "list, 3 items" and use that count to know what is ahead.',
  criteria: [SC_131],
  steps: [
    'Look at the direct children of the list in the HTML snippet above.',
    'Wrap each loose element in an li, or move it out of the list.',
    'Put a heading or a note about the list before the list, not inside it.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'list',
      scope: 'fragment',
      bad: {
        markup: '<ul>\n  <h2>Breads</h2>\n  <li>Sourdough</li>\n  <li>Rye</li>\n</ul>',
        why: 'A heading sits directly inside the ul.',
      },
      good: {
        markup: '<h2>Breads</h2>\n<ul>\n  <li>Sourdough</li>\n  <li>Rye</li>\n</ul>',
        why: 'The heading is before the list, and the list holds only li elements.',
      },
    },
  ],
  mistakes: [
    'Wrapping groups of li elements in a div inside the ul for styling.',
    'Removing list markup to get rid of bullets. Remove the bullets with CSS instead.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: 'Move to the list with a screen reader. It should say "list" with the real number of items, and read each item on its own.',
    },
  ],
  automationLimit:
    'axe checks how the list is built, not whether content that looks like a list is marked up as one, so look for those yourself.',
  sources: [
    understanding(SC_131),
    technique('html/H48', 'H48: Using ol, ul and dl for lists'),
    mdn('HTML/Element/ul', 'MDN: The ul element'),
    axeRule('list'),
  ],
};

const LISTITEM: GuideDetail = {
  rules: ['listitem'],
  summary:
    'An li must be inside a ul, ol or menu. On its own it is not part of a list, so screen readers do not say that it is one of a group.',
  affected: 'People who use a screen reader, who hear the start, the end and the size of a list.',
  criteria: [SC_131],
  steps: [
    'Find the li in the HTML snippet above and look at its parent.',
    'Wrap the group of li elements in a ul, or in an ol when the order matters.',
    'If the parent is a div used for styling, change it to a ul and keep its class.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'listitem',
      scope: 'fragment',
      bad: {
        markup: '<div class="menu">\n  <li>Sourdough</li>\n  <li>Rye</li>\n</div>',
        why: 'The li elements sit in a div, not in a list.',
      },
      good: {
        markup: '<ul class="menu">\n  <li>Sourdough</li>\n  <li>Rye</li>\n</ul>',
        why: 'The li elements are inside a ul.',
      },
    },
  ],
  mistakes: [
    'Giving the parent list a role, such as role="navigation", which removes its list meaning.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: 'Move to the items with a screen reader. It should say "list" with the number of items before the first one.',
    },
  ],
  automationLimit:
    'axe checks where each li sits, not whether the list is in a sensible order, so read it yourself.',
  sources: [
    understanding(SC_131),
    technique('html/H48', 'H48: Using ol, ul and dl for lists'),
    mdn('HTML/Element/li', 'MDN: The li element'),
    axeRule('listitem'),
  ],
};

const SELECT_NAME: GuideDetail = {
  rules: ['select-name'],
  summary:
    'A select (a drop-down list) needs a label that says what it is for. Without one, a screen reader reads only the option that is selected.',
  affected:
    'People who use a screen reader, who do not know what they are choosing, and people who use voice control, who cannot name the list.',
  criteria: [SC_412],
  steps: [
    'Find the select in the HTML snippet above.',
    'Write a short visible label, such as "Pickup time".',
    'Put it in a label element with for="" set to the id of the select.',
    'If a visible label is really not possible, add aria-label to the select.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'select-name',
      scope: 'fragment',
      bad: {
        markup:
          '<span>Pickup time</span>\n<select name="time">\n  <option>Morning</option>\n  <option>Afternoon</option>\n</select>',
        why: 'The text "Pickup time" is not connected to the select.',
      },
      good: {
        markup:
          '<label for="time">Pickup time</label>\n<select id="time" name="time">\n  <option>Morning</option>\n  <option>Afternoon</option>\n</select>',
        why: 'The label is connected through for and id.',
      },
    },
  ],
  mistakes: [
    'Using the first option as the label, such as "Choose a time". It is gone once something is chosen.',
    'Connecting the label to the wrong id.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: `${SR_NAME_CHECK} It should read the label before the selected option.`,
    },
  ],
  automationLimit:
    'axe checks that the list has a name, not that the name says what is being chosen, which the screen reader check shows.',
  sources: [
    understanding(SC_412),
    technique('html/H44', 'H44: Using label elements to associate text labels with form controls'),
    mdn('HTML/Element/select', 'MDN: The select element'),
    axeRule('select-name'),
  ],
};

const INPUT_IMAGE_ALT: GuideDetail = {
  rules: ['input-image-alt'],
  summary:
    'An input type="image" is a button drawn as a picture. It needs alt text that says what the button does, such as "Search".',
  affected:
    'People who use a screen reader, who otherwise hear only "button" or the file name of the picture.',
  criteria: [SC_111, SC_412],
  steps: [
    'Find the input type="image" in the HTML snippet above.',
    'Add alt with the action of the button, such as alt="Search" or alt="Place order".',
    'Describe the action, not the picture: "Search", not "Magnifying glass".',
    'Consider a normal button with text instead, which is easier to style and to read.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'input-image-alt',
      scope: 'fragment',
      bad: {
        markup:
          '<form action="/search">\n  <label for="q">Search the menu</label>\n  <input type="search" id="q" name="q">\n  <input type="image" src="magnifier.png" width="24" height="24">\n</form>',
        why: 'The image button has no alt, so it has no name.',
      },
      good: {
        markup:
          '<form action="/search">\n  <label for="q">Search the menu</label>\n  <input type="search" id="q" name="q">\n  <input type="image" src="magnifier.png" width="24" height="24" alt="Search">\n</form>',
        why: 'alt="Search" names the action of the button.',
      },
    },
  ],
  mistakes: ['Writing alt that describes the picture instead of what the button does.'],
  verify: [
    {
      method: 'screen-reader',
      text: `${SR_NAME_CHECK} It should read the action, then "button".`,
    },
  ],
  automationLimit:
    'axe checks that alt is present, not that it names the action, which the screen reader check shows.',
  sources: [
    understanding(SC_111),
    understanding(SC_412),
    technique('html/H36', 'H36: Using alt attributes on images used as submit buttons'),
    mdn('HTML/Element/input/image', 'MDN: input type="image"'),
    axeRule('input-image-alt'),
  ],
};

const FRAME_TITLE: GuideDetail = {
  rules: ['frame-title'],
  summary:
    'An iframe needs a title attribute that says what it holds, such as "Map to the bakery" or "Payment form". Screen readers read it when they reach the frame.',
  affected: 'People who use a screen reader, who otherwise do not know what the frame contains.',
  criteria: [SC_412],
  steps: [
    'Find the iframe in the HTML snippet above.',
    'Add a title attribute that says what is inside, in a few words.',
    'Give each frame on the page a different title.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'frame-title',
      scope: 'fragment',
      bad: {
        markup: '<iframe src="map.html" width="300" height="200"></iframe>',
        why: 'The frame has no title.',
      },
      good: {
        markup:
          '<iframe src="map.html" width="300" height="200" title="Map to the bakery"></iframe>',
        why: 'The title says what the frame shows.',
      },
    },
  ],
  mistakes: ['Using a generic title such as "iframe" or "frame 1".'],
  verify: [
    {
      method: 'screen-reader',
      text: 'Move into the frame with a screen reader. It should read the title of the frame before its content.',
    },
  ],
  automationLimit:
    'axe checks that a title exists, not that it describes the frame, so read it yourself.',
  sources: [
    understanding(SC_412),
    technique('html/H64', 'H64: Using the title attribute of the iframe element'),
    mdn('HTML/Element/iframe', 'MDN: The iframe element'),
    axeRule('frame-title'),
  ],
  browserOnly:
    'axe talks to every frame with postMessage, which jsdom frames cannot answer, so the run fails in jsdom.',
};

const ARIA_NAME_RULES = [
  'aria-command-name',
  'aria-dialog-name',
  'aria-input-field-name',
  'aria-meter-name',
  'aria-progressbar-name',
  'aria-tab-name',
  'aria-toggle-field-name',
  'aria-tooltip-name',
  'aria-treeitem-name',
] as const;

const ARIA_NAMES: GuideDetail = {
  rules: ARIA_NAME_RULES,
  summary:
    'This element has an ARIA role that needs a name, such as dialog, progressbar, tab or switch, and it has none. A screen reader says only the role, for example "dialog", without saying which one.',
  affected:
    'People who use a screen reader, who hear the kind of element but not what it is for, and people who use voice control, who cannot name it.',
  criteria: [SC_111, SC_412],
  steps: [
    'Find the element and its role in the HTML snippet above.',
    'Check whether a native HTML element does the same job, such as button, input type="checkbox" or progress. Native elements are easier to name and need no extra keyboard code.',
    'For roles that take their name from their content (button, link, tab, tree item, tooltip, menu item), put the text inside the element.',
    'For other roles, point at visible text with aria-labelledby="the id of that text".',
    'If there is no visible text to point at, add aria-label with a short name.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'aria-command-name',
      scope: 'fragment',
      bad: {
        markup: `<div role="button" tabindex="0">\n  ${ICON}\n</div>`,
        why: 'The custom button holds only a hidden icon, so it has no name.',
      },
      good: {
        markup: `<div role="button" tabindex="0" aria-label="Close">\n  ${ICON}\n</div>`,
        why: 'aria-label names the custom button.',
      },
    },
    {
      ruleId: 'aria-dialog-name',
      scope: 'fragment',
      bad: {
        markup: '<div role="dialog">\n  <p>Your order is saved.</p>\n</div>',
        why: 'The dialog has no name.',
      },
      good: {
        markup:
          '<div role="dialog" aria-labelledby="dialog-title">\n  <h2 id="dialog-title">Order saved</h2>\n  <p>Your order is saved.</p>\n</div>',
        why: 'aria-labelledby names the dialog after its visible heading.',
      },
    },
    {
      ruleId: 'aria-input-field-name',
      scope: 'fragment',
      bad: {
        markup: '<div role="textbox" contenteditable="true"></div>',
        why: 'The custom text field has no label.',
      },
      good: {
        markup:
          '<p id="note-label">Note for the baker</p>\n<div role="textbox" contenteditable="true" aria-labelledby="note-label"></div>',
        why: 'aria-labelledby connects the visible text to the field.',
      },
    },
    {
      ruleId: 'aria-meter-name',
      scope: 'fragment',
      bad: {
        markup: '<div role="meter" aria-valuenow="40" aria-valuemin="0" aria-valuemax="100"></div>',
        why: 'The meter gives a value but does not say what it measures.',
      },
      good: {
        markup:
          '<div role="meter" aria-valuenow="40" aria-valuemin="0" aria-valuemax="100"\n     aria-label="Oven heat"></div>',
        why: 'aria-label says what the meter measures.',
      },
    },
    {
      ruleId: 'aria-progressbar-name',
      scope: 'fragment',
      bad: {
        markup:
          '<div role="progressbar" aria-valuenow="60" aria-valuemin="0" aria-valuemax="100"></div>',
        why: 'The progress bar does not say what is in progress.',
      },
      good: {
        markup:
          '<div role="progressbar" aria-valuenow="60" aria-valuemin="0" aria-valuemax="100"\n     aria-label="Upload progress"></div>',
        why: 'aria-label says what the progress bar tracks.',
      },
    },
    {
      ruleId: 'aria-tab-name',
      scope: 'fragment',
      bad: {
        markup:
          '<div role="tablist" aria-label="Menu sections">\n  <div role="tab" aria-selected="true" tabindex="0"></div>\n</div>',
        why: 'The tab is empty, so it has no name.',
      },
      good: {
        markup:
          '<div role="tablist" aria-label="Menu sections">\n  <div role="tab" aria-selected="true" tabindex="0">Breads</div>\n</div>',
        why: 'The text inside the tab is its name.',
      },
    },
    {
      ruleId: 'aria-toggle-field-name',
      scope: 'fragment',
      bad: {
        markup: '<div role="switch" aria-checked="false" tabindex="0"></div>',
        why: 'The switch does not say what it turns on or off.',
      },
      good: {
        markup:
          '<div role="switch" aria-checked="false" tabindex="0">Email me when it is ready</div>',
        why: 'The text inside the switch is its name.',
      },
    },
    {
      ruleId: 'aria-tooltip-name',
      scope: 'fragment',
      bad: {
        markup:
          '<button type="button" aria-describedby="tip">Delivery</button>\n<div role="tooltip" id="tip"></div>',
        why: 'The tooltip is empty.',
      },
      good: {
        markup:
          '<button type="button" aria-describedby="tip">Delivery</button>\n<div role="tooltip" id="tip">Free above 20 euros</div>',
        why: 'The text inside the tooltip is its name.',
      },
    },
    {
      ruleId: 'aria-treeitem-name',
      scope: 'fragment',
      bad: {
        markup:
          '<ul role="tree" aria-label="Recipes">\n  <li role="treeitem" aria-selected="false"></li>\n</ul>',
        why: 'The tree item is empty.',
      },
      good: {
        markup:
          '<ul role="tree" aria-label="Recipes">\n  <li role="treeitem" aria-selected="false">Sourdough</li>\n</ul>',
        why: 'The text inside the tree item is its name.',
      },
    },
  ],
  mistakes: [
    'Adding a role without the keyboard behaviour it promises. A role="button" must also work with Enter and Space.',
    'Pointing aria-labelledby at an id that does not exist.',
    'Using aria-label on an element whose role takes its name from its content, while the visible text says something else.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: 'Move to the element with a screen reader. It should say a name and then the role, for example "Upload progress, progress bar, 60%".',
    },
    {
      method: 'keyboard',
      text: 'If the element can be used, reach it with Tab and use it with the keys its pattern in the ARIA Authoring Practices describes.',
    },
  ],
  automationLimit:
    'axe checks that a name exists, not that it fits or that the widget works with the keyboard, which the checks below cover.',
  sources: [
    understanding(SC_111),
    understanding(SC_412),
    apg(
      'practices/names-and-descriptions/',
      'ARIA Authoring Practices: Providing accessible names and descriptions',
    ),
    technique(
      'aria/ARIA16',
      'ARIA16: Using aria-labelledby to provide a name for user interface controls',
    ),
    technique('aria/ARIA6', 'ARIA6: Using aria-label to provide labels for objects'),
    ...ARIA_NAME_RULES.map(axeRule),
  ],
};

const TARGET_SIZE: GuideDetail = {
  rules: ['target-size'],
  summary:
    'Things people click or tap should be at least 24 by 24 CSS pixels, or have enough space around them that a 24 pixel circle on each does not touch the next one.',
  affected:
    'People with tremors or limited hand control, people using a phone with one hand, and anyone using a touch screen on the move.',
  criteria: [SC_258],
  steps: [
    'Find the control in the HTML snippet above and measure it in the browser developer tools.',
    'Make it at least 24 by 24 CSS pixels with padding, min-width or min-height. For main controls, 44 by 44 is better.',
    'If it must stay small, add space around it so that it is at least 24 pixels from the next target.',
    'Leave links inside a sentence as they are: they are an exception.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'target-size',
      scope: 'fragment',
      bad: {
        markup:
          '<p>\n  <button type="button" aria-label="One less" style="width: 16px; height: 16px; padding: 0">-</button><button type="button" aria-label="One more" style="width: 16px; height: 16px; padding: 0">+</button>\n</p>',
        why: 'Two 16 pixel buttons touch each other.',
      },
      good: {
        markup:
          '<p>\n  <button type="button" aria-label="One less" style="min-width: 24px; min-height: 24px">-</button>\n  <button type="button" aria-label="One more" style="min-width: 24px; min-height: 24px">+</button>\n</p>',
        why: 'Each button is at least 24 by 24 pixels.',
      },
    },
  ],
  mistakes: [
    'Making only the icon bigger while the clickable area stays small.',
    'Placing small icons right next to each other in a toolbar.',
  ],
  verify: [
    {
      method: 'visual',
      text: 'Hover the control in the browser developer tools. Its box should be at least 24 by 24 pixels, or stand that far from the next target.',
    },
    {
      method: 'zoom',
      text: 'Use the controls on a phone, or in the device mode of the developer tools, with a thumb or a finger-sized pointer.',
    },
  ],
  automationLimit:
    'axe measures the targets it can see, but not ones that appear on hover or after scrolling, so try the page by touch.',
  sources: [understanding(SC_258), axeRule('target-size')],
  browserOnly:
    'axe needs the layout to measure the size and spacing of targets, which jsdom does not have.',
};

const TAB_ORDER_CHECK =
  'Click at the very top of the page, then press Tab again and again. Focus should move in reading order and never jump back or skip around.';

const TABINDEX: GuideDetail = {
  rules: ['tabindex'],
  summary:
    'A tabindex above 0 moves the element to the front of the keyboard order, ahead of everything else. Keyboard users then jump around the page in an order that does not match what they see.',
  affected:
    'People who use the keyboard instead of a mouse, including people who use a screen reader or a switch device.',
  criteria: [],
  steps: [
    'Search your source for tabindex with a value above 0. Fix all of them, because the first one you leave still comes first.',
    'Remove the tabindex from links, buttons and form fields. They are in the keyboard order already.',
    'Use tabindex="0" on any other element that must take focus.',
    'If the order is wrong without tabindex, move the element in the source so that the source order matches the visual order.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'tabindex',
      scope: 'fragment',
      bad: {
        markup: '<p>Fresh bread every morning.</p>\n<a href="/order" tabindex="1">Order now</a>',
        why: 'tabindex="1" puts the link before everything else on the page.',
      },
      good: {
        markup: '<p>Fresh bread every morning.</p>\n<a href="/order">Order now</a>',
        why: 'Without tabindex, the link takes its place in the reading order.',
      },
    },
    {
      ruleId: 'tabindex',
      scope: 'fragment',
      bad: {
        markup:
          '<div role="region" aria-label="Recipe" tabindex="5"\n     style="height: 60px; overflow: auto">\n  <p>Flour, water, salt.</p>\n  <p>Starter, fed the night before.</p>\n  <p>Twelve hours of rest.</p>\n  <p>Forty minutes in a hot oven.</p>\n</div>',
        why: 'The scrolling box must take focus, but tabindex="5" also moves it ahead of the page.',
      },
      good: {
        markup:
          '<div role="region" aria-label="Recipe" tabindex="0"\n     style="height: 60px; overflow: auto">\n  <p>Flour, water, salt.</p>\n  <p>Starter, fed the night before.</p>\n  <p>Twelve hours of rest.</p>\n  <p>Forty minutes in a hot oven.</p>\n</div>',
        why: 'tabindex="0" lets the box take focus in its place in the reading order.',
      },
    },
  ],
  mistakes: [
    'Fixing one positive tabindex and leaving the others.',
    'Using tabindex="0" on text that is not interactive, which adds useless stops.',
  ],
  verify: [{ method: 'keyboard', text: TAB_ORDER_CHECK }],
  automationLimit:
    'axe finds positive tabindex values, not a confusing order caused by the layout, so tab through the page yourself.',
  sources: [
    technique(
      'failures/F44',
      'F44: Failure due to a tabindex that breaks the meaning of the order',
    ),
    mdn('HTML/Global_attributes/tabindex', 'MDN: The tabindex attribute'),
    axeRule('tabindex'),
  ],
};

const SCROLLABLE_REGION_FOCUSABLE: GuideDetail = {
  rules: ['scrollable-region-focusable'],
  summary:
    'This box has its own scroll bar, but keyboard users cannot reach it, so they cannot scroll it to read the rest.',
  affected:
    'People who use the keyboard instead of a mouse, including people who use a switch device.',
  criteria: [SC_211, SC_213],
  steps: [
    'Ask whether the box needs its own scroll bar. Often removing the fixed height and letting the page scroll is the best fix.',
    'If the box must scroll, add tabindex="0" so that it can take focus. The arrow keys then scroll it.',
    'Give it role="region" and an aria-label, so that screen readers say what the box is when it takes focus.',
    'Make sure it shows a focus outline.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'scrollable-region-focusable',
      scope: 'fragment',
      bad: {
        markup:
          '<div style="height: 60px; overflow: auto">\n  <p>Flour, water, salt.</p>\n  <p>Starter, fed the night before.</p>\n  <p>Twelve hours of rest.</p>\n  <p>Forty minutes in a hot oven.</p>\n</div>',
        why: 'The box scrolls, but nothing in it can take focus.',
      },
      good: {
        markup:
          '<div style="height: 60px; overflow: auto" tabindex="0" role="region" aria-label="Recipe">\n  <p>Flour, water, salt.</p>\n  <p>Starter, fed the night before.</p>\n  <p>Twelve hours of rest.</p>\n  <p>Forty minutes in a hot oven.</p>\n</div>',
        why: 'tabindex="0" lets the keyboard reach the box, and the label says what it is.',
      },
    },
  ],
  mistakes: ['Adding tabindex="0" but removing the focus outline, so nobody sees where focus is.'],
  verify: [
    {
      method: 'keyboard',
      text: 'Press Tab until the box has focus (you should see an outline), then press the arrow keys. The content should scroll.',
    },
  ],
  automationLimit:
    'axe finds boxes that scroll at the size it tests, not ones that only scroll at other sizes or zoom levels, so try a narrow window too.',
  sources: [
    understanding(SC_211),
    understanding(SC_213),
    mdn('HTML/Global_attributes/tabindex', 'MDN: The tabindex attribute'),
    axeRule('scrollable-region-focusable'),
  ],
  browserOnly: 'axe needs the layout to know that the box overflows, which jsdom does not have.',
};

const NESTED_INTERACTIVE: GuideDetail = {
  rules: ['nested-interactive'],
  summary:
    'A control sits inside another control, such as a link inside a button. Screen readers often read only the outer one, and the inner one may be impossible to reach.',
  affected: 'People who use a screen reader, and people who use the keyboard instead of a mouse.',
  criteria: [SC_412],
  steps: [
    'Find the outer control and the control inside it in the HTML snippet above.',
    'Decide what each one should do.',
    'Put the controls next to each other instead of one inside the other.',
    'For a clickable card, make the title the link and keep any buttons outside that link.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'nested-interactive',
      scope: 'fragment',
      bad: {
        markup:
          '<button type="button">\n  Add to basket\n  <a href="/sourdough">Details</a>\n</button>',
        why: 'The link is inside the button.',
      },
      good: {
        markup: '<button type="button">Add to basket</button>\n<a href="/sourdough">Details</a>',
        why: 'The button and the link are side by side.',
      },
    },
  ],
  mistakes: ['Making a whole card a button and putting links inside it.'],
  verify: [
    {
      method: 'keyboard',
      text: 'Press Tab through the area. Each control should get its own focus stop.',
    },
    {
      method: 'screen-reader',
      text: 'Move through the area with a screen reader. Each control should be read on its own, with its own name.',
    },
  ],
  automationLimit:
    'axe finds controls inside controls in the markup, not ones that overlap only on screen, so tab through the page yourself.',
  sources: [
    understanding(SC_412),
    mdn('HTML/Element/button', 'MDN: The button element'),
    axeRule('nested-interactive'),
  ],
};

const ARIA_HIDDEN_FOCUS: GuideDetail = {
  rules: ['aria-hidden-focus'],
  summary:
    'Something inside an aria-hidden area can still take keyboard focus. Keyboard users land on it, but screen readers say nothing about it.',
  affected:
    'People who use a screen reader with the keyboard, who land on something with no name and no role.',
  criteria: [SC_412],
  steps: [
    'Find the element with aria-hidden="true" and the focusable things inside it.',
    'If the content should be hidden from everyone, such as a closed menu, use the hidden attribute or display: none. That also takes it out of the keyboard order.',
    'If the content is shown but should be ignored, for example a copy of a link that is also elsewhere, add tabindex="-1" to each focusable element inside.',
    'If people need the content, remove aria-hidden.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'aria-hidden-focus',
      scope: 'fragment',
      bad: {
        markup:
          '<a href="/offers">See offers</a>\n<div aria-hidden="true">\n  <a href="/offers">See offers</a>\n</div>',
        why: 'The copy of the link is hidden from screen readers but still in the keyboard order.',
      },
      good: {
        markup:
          '<a href="/offers">See offers</a>\n<div aria-hidden="true">\n  <a href="/offers" tabindex="-1">See offers</a>\n</div>',
        why: 'tabindex="-1" takes the hidden copy out of the keyboard order.',
      },
    },
  ],
  mistakes: [
    'Hiding an open dialog’s background with aria-hidden but leaving its links focusable. The inert attribute does both at once.',
  ],
  verify: [
    {
      method: 'keyboard',
      text: 'Press Tab through the area. Focus should never land on something you cannot see.',
    },
    {
      method: 'screen-reader',
      text: 'Press Tab through the area with a screen reader. Everything that takes focus should be read.',
    },
  ],
  automationLimit:
    'axe checks the markup, not focus that scripts move into hidden content, so tab through the page yourself.',
  sources: [
    understanding(SC_412),
    mdn('Accessibility/ARIA/Attributes/aria-hidden', 'MDN: aria-hidden'),
    axeRule('aria-hidden-focus'),
  ],
  browserOnly:
    'In jsdom axe cannot tell whether the element is really focusable and reports the result as incomplete.',
};

const META_VIEWPORT: GuideDetail = {
  rules: ['meta-viewport'],
  summary:
    'The viewport meta element must not stop people from zooming. user-scalable=no, or a maximum-scale below 2, stops pinch zoom on many phones.',
  affected:
    'People with low vision who zoom in on their phone to read, and anyone reading small print.',
  criteria: [SC_144],
  steps: [
    'Find the meta element with name="viewport" in the head of the page.',
    'Remove user-scalable=no (and user-scalable=0) from its content.',
    'Remove maximum-scale, or set it to 5 or more.',
    'Keep width=device-width, initial-scale=1.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'meta-viewport',
      scope: 'document',
      bad: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n</main>\n</body>\n</html>',
        why: 'maximum-scale=1 and user-scalable=no block zoom.',
      },
      good: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n</main>\n</body>\n</html>',
        why: 'The viewport sets the width and leaves zoom alone.',
      },
    },
  ],
  mistakes: [
    'Testing only on an iPhone. Safari on iOS ignores user-scalable=no, so the problem shows on other phones.',
    'Blocking zoom to hide a layout that breaks when zoomed. Fix the layout instead.',
  ],
  verify: [
    {
      method: 'zoom',
      text: 'On a phone, pinch to zoom. The page should zoom to at least twice its size.',
    },
    {
      method: 'zoom',
      text: 'In a desktop browser, zoom to 200% with Control and + (Command and + on a Mac). All text should be readable and nothing cut off.',
    },
  ],
  automationLimit:
    'axe reads the viewport setting, not whether the page still works when zoomed, which the zoom check shows.',
  sources: [
    understanding(SC_144),
    mdn('HTML/Viewport_meta_tag', 'MDN: The viewport meta tag'),
    axeRule('meta-viewport'),
  ],
};

const LINK_IN_TEXT_BLOCK: GuideDetail = {
  rules: ['link-in-text-block'],
  summary:
    'A link inside a paragraph must stand out from the text around it by more than color. An underline is the simplest way.',
  affected:
    'People with color vision deficiencies or low vision, who may not see a difference in color.',
  criteria: [SC_141],
  steps: [
    'Find the link in the HTML snippet above.',
    'Underline links inside running text with text-decoration: underline.',
    'If the design cannot have underlines, give the link a contrast of at least 3:1 with the text around it, and add an underline or another cue that is not color on hover and focus.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'link-in-text-block',
      scope: 'fragment',
      bad: {
        markup:
          '<p style="color: #222222">Read our <a href="/allergens" style="color: #1a4fa0; text-decoration: none">allergen list</a> before you order.</p>',
        why: 'The link differs from the text only by a color with a contrast of about 2:1.',
      },
      good: {
        markup:
          '<p style="color: #222222">Read our <a href="/allergens" style="color: #1a4fa0; text-decoration: underline">allergen list</a> before you order.</p>',
        why: 'The underline marks the link without relying on color.',
      },
    },
  ],
  mistakes: [
    'Removing the underline in a CSS reset and forgetting to add it back for links in text.',
    'Showing the underline only on hover, which touch screens do not have.',
  ],
  verify: [
    {
      method: 'visual',
      text: 'Turn on a grayscale view (in Chrome developer tools: Rendering, Emulate vision deficiencies, Achromatopsia). Every link in the text should still be easy to find.',
    },
  ],
  automationLimit:
    'axe checks links in text blocks against the text around them, not links in other places, so scan the page in grayscale.',
  sources: [
    understanding(SC_141),
    technique(
      'general/G183',
      'G183: Using a contrast ratio of 3:1 with surrounding text and a visual cue on focus',
    ),
    technique(
      'failures/F73',
      'F73: Failure due to links that are not visually evident without color',
    ),
    axeRule('link-in-text-block'),
  ],
  browserOnly:
    'axe needs rendered colors to compare the link with its text, which jsdom does not have.',
};

// --- The rest of the cheatsheet ---------------------------------------------------------------

const LANG_RULES = ['html-lang-valid', 'valid-lang'] as const;

const LANG_VALID: GuideDetail = {
  rules: LANG_RULES,
  summary:
    'A lang attribute must hold a valid language code, such as en, fr or pt-BR. With an invalid code, screen readers cannot tell which voice to use.',
  affected:
    'People who use a screen reader or a braille display, who may hear the text with the wrong pronunciation.',
  criteria: [SC_311, SC_312],
  steps: [
    'Find the lang attribute in the HTML snippet above.',
    'Look up the code of the language: two or three letters, such as en, fr or nl, optionally followed by a region, such as en-GB or pt-BR.',
    'Replace the value with that code.',
    'Remove lang from elements that are in the same language as the page.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'html-lang-valid',
      scope: 'document',
      bad: {
        markup:
          '<!doctype html>\n<html lang="english">\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n</main>\n</body>\n</html>',
        why: '"english" is the name of a language, not its code.',
      },
      good: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n</main>\n</body>\n</html>',
        why: '"en" is the code for English.',
      },
    },
    {
      ruleId: 'valid-lang',
      scope: 'fragment',
      bad: {
        markup: '<p>Our <span lang="french">pain de campagne</span> is back.</p>',
        why: '"french" is the name of a language, not its code.',
      },
      good: {
        markup: '<p>Our <span lang="fr">pain de campagne</span> is back.</p>',
        why: '"fr" marks the phrase as French.',
      },
    },
  ],
  mistakes: [
    'Using an underscore, as in en_US. Language codes use a hyphen: en-US.',
    'Writing a country code where a language code belongs, such as lang="uk" for English in the United Kingdom (uk is Ukrainian).',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: 'Listen to the text with a screen reader. Each part should be spoken in its own language.',
    },
  ],
  automationLimit:
    'axe checks that the code is valid, not that it matches the language of the text, which only listening shows.',
  sources: [
    understanding(SC_311),
    understanding(SC_312),
    technique('html/H57', 'H57: Using the language attribute on the html element'),
    technique(
      'html/H58',
      'H58: Using language attributes to identify changes in the human language',
    ),
    mdn('HTML/Global_attributes/lang', 'MDN: The lang attribute'),
    ...LANG_RULES.map(axeRule),
  ],
};

const HTML_XML_LANG_MISMATCH: GuideDetail = {
  rules: ['html-xml-lang-mismatch'],
  summary:
    'The lang and xml:lang attributes on the html element name different languages, so tools may pick the wrong one.',
  affected: 'People who use a screen reader, who may hear the page in the wrong voice.',
  criteria: [SC_311],
  steps: [
    'Find the html element at the top of the page.',
    'Decide which language the page is in.',
    'Make lang and xml:lang name that same language, or remove xml:lang, which HTML pages do not need.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'html-xml-lang-mismatch',
      scope: 'document',
      bad: {
        markup:
          '<!doctype html>\n<html lang="en" xml:lang="fr">\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n</main>\n</body>\n</html>',
        why: 'lang says English and xml:lang says French.',
      },
      good: {
        markup:
          '<!doctype html>\n<html lang="en" xml:lang="en">\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n</main>\n</body>\n</html>',
        why: 'Both attributes name English.',
      },
    },
  ],
  mistakes: ['Changing lang when the page is translated and leaving xml:lang as it was.'],
  verify: [
    {
      method: 'screen-reader',
      text: 'Listen to the first paragraph with a screen reader. The voice should speak the language of the page.',
    },
  ],
  automationLimit:
    'axe checks that the two attributes agree, not that they name the language the page is in, which only listening shows.',
  sources: [
    understanding(SC_311),
    technique('html/H57', 'H57: Using the language attribute on the html element'),
    axeRule('html-xml-lang-mismatch'),
  ],
};

const META_VIEWPORT_LARGE: GuideDetail = {
  rules: ['meta-viewport-large'],
  summary:
    'The viewport meta element limits zoom to less than 5 times. Some people need to zoom further than that to read.',
  affected: 'People with low vision who zoom in a long way on a phone.',
  criteria: [],
  steps: [
    'Find the meta element with name="viewport" in the head of the page.',
    'Remove maximum-scale from its content, or set it to 5 or more.',
    'Keep width=device-width, initial-scale=1.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'meta-viewport-large',
      scope: 'document',
      bad: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=2">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n</main>\n</body>\n</html>',
        why: 'maximum-scale=2 stops zoom at twice the size.',
      },
      good: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n</main>\n</body>\n</html>',
        why: 'Without maximum-scale, people can zoom as far as the browser allows.',
      },
    },
  ],
  mistakes: ['Raising maximum-scale to 3 or 4, which still stops short of 5.'],
  verify: [
    {
      method: 'zoom',
      text: 'On a phone, pinch to zoom as far as you can. The page should zoom to at least five times its size.',
    },
  ],
  automationLimit:
    'axe reads the viewport setting, not whether the page is usable when zoomed that far, which the zoom check shows.',
  sources: [
    understanding(SC_144),
    mdn('HTML/Viewport_meta_tag', 'MDN: The viewport meta tag'),
    axeRule('meta-viewport-large'),
  ],
};

const ROLE_IMG_ALT: GuideDetail = {
  rules: ['role-img-alt'],
  summary:
    'An element with role="img" is announced as an image, so it needs a name that says what it shows, set with aria-label or aria-labelledby.',
  affected:
    'People who use a screen reader, who hear "image" with no description. Text inside a role="img" element is not read.',
  criteria: [SC_111],
  steps: [
    'Find the element with role="img" in the HTML snippet above.',
    'Decide what it tells the reader, for example "Rated 4 out of 5".',
    'Add aria-label with those words, or aria-labelledby pointing at visible text that says it.',
    'If it is only decoration, remove role="img" and add aria-hidden="true" instead.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'role-img-alt',
      scope: 'fragment',
      bad: {
        markup: '<span role="img">★★★★☆</span>',
        why: 'The stars are an image with no name, and their characters are not read.',
      },
      good: {
        markup: '<span role="img" aria-label="Rated 4 out of 5">★★★★☆</span>',
        why: 'aria-label says what the stars mean.',
      },
    },
  ],
  mistakes: ['Expecting the text inside the element to be read. role="img" hides it.'],
  verify: [
    {
      method: 'screen-reader',
      text: 'Move to the element with a screen reader. It should read the name, then "image".',
    },
  ],
  automationLimit:
    'axe checks that a name exists, not that it matches the image, which only a person reading the page can judge.',
  sources: [
    understanding(SC_111),
    technique('aria/ARIA6', 'ARIA6: Using aria-label to provide labels for objects'),
    mdn('Accessibility/ARIA/Roles/img_role', 'MDN: ARIA img role'),
    axeRule('role-img-alt'),
  ],
};

const SVG_IMG_ALT: GuideDetail = {
  rules: ['svg-img-alt'],
  summary:
    'An svg with role="img" needs a name that says what it shows: a title element as its first child, or aria-label.',
  affected: 'People who use a screen reader, who hear "image" with no description.',
  criteria: [SC_111],
  steps: [
    'Find the svg in the HTML snippet above.',
    'Decide what it tells the reader, for example "Open now".',
    'Add a title element with those words as the first child of the svg, or add aria-label to the svg.',
    'If the svg is only decoration, remove role="img" and add aria-hidden="true" instead.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'svg-img-alt',
      scope: 'fragment',
      bad: {
        markup:
          '<svg role="img" width="24" height="24">\n  <circle cx="12" cy="12" r="10"></circle>\n</svg>',
        why: 'The svg is announced as an image but has no name.',
      },
      good: {
        markup:
          '<svg role="img" width="24" height="24">\n  <title>Open now</title>\n  <circle cx="12" cy="12" r="10"></circle>\n</svg>',
        why: 'The title element names the image.',
      },
    },
  ],
  mistakes: ['Putting the title element last, or in a desc element only.'],
  verify: [
    {
      method: 'screen-reader',
      text: 'Move to the image with a screen reader. It should read the name, then "image".',
    },
  ],
  automationLimit:
    'axe checks that a name exists, not that it matches the image, which only a person reading the page can judge.',
  sources: [
    understanding(SC_111),
    mdn('SVG/Element/title', 'MDN: The SVG title element'),
    axeRule('svg-img-alt'),
  ],
};

const OBJECT_ALT: GuideDetail = {
  rules: ['object-alt'],
  summary:
    'An object element, such as an embedded PDF, needs a text alternative: aria-label, aria-labelledby or a title attribute.',
  affected: 'People who use a screen reader, who do not know what the embedded content is.',
  criteria: [SC_111],
  steps: [
    'Find the object element in the HTML snippet above.',
    'Add aria-label with what it holds, for example "Menu (PDF)".',
    'Offer a plain link to the same file too, for people whose browser cannot show it.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'object-alt',
      scope: 'fragment',
      bad: {
        markup: '<object data="menu.pdf" type="application/pdf" width="300" height="200"></object>',
        why: 'The embedded file has no text alternative.',
      },
      good: {
        markup:
          '<object data="menu.pdf" type="application/pdf" width="300" height="200"\n        aria-label="Menu (PDF)"></object>',
        why: 'aria-label says what the embedded file is.',
      },
    },
  ],
  mistakes: ['Relying on the file name in data to describe the content.'],
  verify: [
    {
      method: 'screen-reader',
      text: 'Move to the embedded content with a screen reader. It should read what the content is.',
    },
  ],
  automationLimit:
    'axe checks that a text alternative exists, not that the embedded content itself is accessible, so open it and check.',
  sources: [
    understanding(SC_111),
    mdn('HTML/Element/object', 'MDN: The object element'),
    axeRule('object-alt'),
  ],
  browserOnly:
    'axe measures the fallback content of the object to tell whether it loaded, and jsdom cannot measure it.',
};

const AREA_ALT: GuideDetail = {
  rules: ['area-alt'],
  summary:
    'Each clickable area of an image map is a link, so it needs alt text that says where it goes.',
  affected:
    'People who use a screen reader, who hear "link" with no destination, and people who use voice control.',
  criteria: [SC_244, SC_412],
  steps: [
    'Find the area elements in the HTML snippet above.',
    'Add alt to each area with its destination, for example alt="Ground floor".',
    'Keep alt on the img itself too, describing the whole image.',
    'Consider replacing the image map with ordinary links, which are easier to use on small screens.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'area-alt',
      scope: 'fragment',
      bad: {
        markup:
          '<img src="floors.png" usemap="#floors" alt="Floor plan" width="200" height="100">\n<map name="floors">\n  <area shape="rect" coords="0,0,100,100" href="/ground">\n</map>',
        why: 'The area is a link without a name.',
      },
      good: {
        markup:
          '<img src="floors.png" usemap="#floors" alt="Floor plan" width="200" height="100">\n<map name="floors">\n  <area shape="rect" coords="0,0,100,100" href="/ground" alt="Ground floor">\n</map>',
        why: 'alt names the destination of the area.',
      },
    },
  ],
  mistakes: ['Describing the shape of the area instead of where it goes.'],
  verify: [
    {
      method: 'screen-reader',
      text: 'Open the list of links of your screen reader. Each area should appear with its destination.',
    },
    {
      method: 'keyboard',
      text: 'Press Tab through the image map. Each area should take focus and open with Enter.',
    },
  ],
  automationLimit:
    'axe checks that each area has a name, not that the name is right, which the list of links shows.',
  sources: [
    understanding(SC_244),
    understanding(SC_412),
    technique('failures/F65', 'F65: Failure due to omitting the alt attribute'),
    mdn('HTML/Element/area', 'MDN: The area element'),
    axeRule('area-alt'),
  ],
};

const LANDMARK_UNIQUE: GuideDetail = {
  rules: ['landmark-unique'],
  summary:
    'Two landmarks of the same kind, such as two nav elements, need different names so that people can tell them apart.',
  affected:
    'People who use a screen reader, who hear "navigation" twice in the list of landmarks with nothing to tell them which is which.',
  criteria: [],
  steps: [
    'Find the landmarks of the same kind in the HTML snippet above.',
    'Give each a short name with aria-label, such as aria-label="Main" and aria-label="Footer".',
    'Leave out the kind in the name: "Main", not "Main navigation", because the screen reader already says "navigation".',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'landmark-unique',
      scope: 'fragment',
      bad: {
        markup:
          '<nav>\n  <ul>\n    <li><a href="/menu">Menu</a></li>\n  </ul>\n</nav>\n<nav>\n  <ul>\n    <li><a href="/terms">Terms</a></li>\n  </ul>\n</nav>',
        why: 'Two nav landmarks have no name, so they sound the same.',
      },
      good: {
        markup:
          '<nav aria-label="Main">\n  <ul>\n    <li><a href="/menu">Menu</a></li>\n  </ul>\n</nav>\n<nav aria-label="Footer">\n  <ul>\n    <li><a href="/terms">Terms</a></li>\n  </ul>\n</nav>',
        why: 'Each nav has its own name.',
      },
    },
  ],
  mistakes: ['Giving both landmarks the same aria-label.'],
  verify: [
    {
      method: 'screen-reader',
      text: `${LANDMARKS_LIST} Landmarks of the same kind should have different names.`,
    },
  ],
  automationLimit:
    'axe checks that the names differ, not that they are clear, so read the list of landmarks yourself.',
  sources: [
    apg('practices/landmark-regions/', 'ARIA Authoring Practices: Landmark regions'),
    technique('aria/ARIA11', 'ARIA11: Using ARIA landmarks to identify regions of a page'),
    axeRule('landmark-unique'),
  ],
};

const LANDMARK_NO_DUPLICATE_MAIN: GuideDetail = {
  rules: ['landmark-no-duplicate-main'],
  summary:
    'A page should have only one main landmark. With two, people who jump to the main content may land in the wrong place.',
  affected: 'People who use a screen reader and jump straight to the main content.',
  criteria: [],
  steps: [
    'Find the main elements of the page.',
    'Keep one main around all the main content.',
    'Turn the others into section or div elements inside it.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'landmark-no-duplicate-main',
      scope: 'document',
      bad: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n</main>\n<main>\n<h2>Opening hours</h2>\n</main>\n</body>\n</html>',
        why: 'The page has two main elements.',
      },
      good: {
        markup:
          '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Menu</title>\n</head>\n<body>\n<main>\n<h1>Menu</h1>\n<section>\n<h2>Opening hours</h2>\n</section>\n</main>\n</body>\n</html>',
        why: 'One main holds the content, with a section inside it.',
      },
    },
  ],
  mistakes: ['Using main for every card or article on a page.'],
  verify: [
    {
      method: 'screen-reader',
      text: `${LANDMARKS_LIST} There should be exactly one main landmark.`,
    },
  ],
  automationLimit:
    'axe counts the main landmarks, not whether the one you keep holds the right content, so look at what it wraps.',
  sources: [
    apg('practices/landmark-regions/', 'ARIA Authoring Practices: Landmark regions'),
    mdn('HTML/Element/main', 'MDN: The main element'),
    axeRule('landmark-no-duplicate-main'),
  ],
};

const DEFINITION_LIST: GuideDetail = {
  rules: ['definition-list'],
  summary:
    'A dl may contain only dt and dd elements, optionally grouped in div elements. Anything else breaks the pairs of terms and descriptions.',
  affected:
    'People who use a screen reader, who may not hear which description belongs to which term.',
  criteria: [SC_131],
  steps: [
    'Look at the direct children of the dl in the HTML snippet above.',
    'Move anything that is not a dt, a dd or a div around them out of the dl.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'definition-list',
      scope: 'fragment',
      bad: {
        markup:
          '<dl>\n  <dt>Sourdough</dt>\n  <dd>A long, slow rise.</dd>\n  <p>Ask us about rye.</p>\n</dl>',
        why: 'A paragraph sits directly inside the dl.',
      },
      good: {
        markup:
          '<dl>\n  <dt>Sourdough</dt>\n  <dd>A long, slow rise.</dd>\n</dl>\n<p>Ask us about rye.</p>',
        why: 'The paragraph is after the list.',
      },
    },
  ],
  mistakes: ['Wrapping a dt and its dd in a span or li instead of a div.'],
  verify: [
    {
      method: 'screen-reader',
      text: 'Move to the list with a screen reader. Each term should be followed by its description.',
    },
  ],
  automationLimit:
    'axe checks how the list is built, not whether each description matches its term, so read it yourself.',
  sources: [
    understanding(SC_131),
    technique('html/H40', 'H40: Using description lists'),
    mdn('HTML/Element/dl', 'MDN: The dl element'),
    axeRule('definition-list'),
  ],
};

const DLITEM: GuideDetail = {
  rules: ['dlitem'],
  summary: 'A dt or dd element must be inside a dl. On its own it is not part of a list of terms.',
  affected:
    'People who use a screen reader, who do not hear that the term and its description belong together.',
  criteria: [SC_131],
  steps: [
    'Find the dt or dd in the HTML snippet above and look at its parent.',
    'Wrap the terms and descriptions in a dl, or change the parent element into a dl.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'dlitem',
      scope: 'fragment',
      bad: {
        markup: '<div>\n  <dt>Sourdough</dt>\n  <dd>A long, slow rise.</dd>\n</div>',
        why: 'The dt and dd are inside a div, not a dl.',
      },
      good: {
        markup: '<dl>\n  <dt>Sourdough</dt>\n  <dd>A long, slow rise.</dd>\n</dl>',
        why: 'The dt and dd are inside a dl.',
      },
    },
  ],
  mistakes: ['Using dt and dd for layout without a dl around them.'],
  verify: [
    {
      method: 'screen-reader',
      text: 'Move to the terms with a screen reader. It should say that they are in a list.',
    },
  ],
  automationLimit:
    'axe checks where each dt and dd sits, not whether a description list is the right choice, so read the content yourself.',
  sources: [
    understanding(SC_131),
    technique('html/H40', 'H40: Using description lists'),
    mdn('HTML/Element/dl', 'MDN: The dl element'),
    axeRule('dlitem'),
  ],
};

const ARIA_USAGE_RULES = [
  'aria-allowed-attr',
  'aria-required-attr',
  'aria-roles',
  'aria-valid-attr',
] as const;

const ARIA_USAGE: GuideDetail = {
  rules: ARIA_USAGE_RULES,
  summary:
    'ARIA on this element breaks a rule of the ARIA specification: a misspelled role or attribute, an attribute the role does not allow, or a required attribute that is missing. Assistive technology may then report the element wrongly or not at all.',
  affected:
    'People who use a screen reader or other assistive technology, who may hear the wrong role, the wrong state, or nothing.',
  criteria: [SC_412],
  steps: [
    'Find the role and the ARIA attributes in the HTML snippet above.',
    'Check the spelling against the ARIA attribute and role lists on MDN, for example aria-labelledby, not aria-labeledby.',
    'Check that the role allows each attribute, for example aria-pressed on a button, not aria-checked.',
    'Add any attribute the role requires, for example aria-checked on role="checkbox".',
    'Consider a native element instead, such as input type="checkbox", which needs no ARIA at all.',
    'Run the audit again and check that this ghost is gone.',
  ],
  examples: [
    {
      ruleId: 'aria-allowed-attr',
      scope: 'fragment',
      bad: {
        markup: '<button type="button" aria-checked="true">Bold</button>',
        why: 'A button may not have aria-checked.',
      },
      good: {
        markup: '<button type="button" aria-pressed="true">Bold</button>',
        why: 'aria-pressed is the state a toggle button uses.',
      },
    },
    {
      ruleId: 'aria-required-attr',
      scope: 'fragment',
      bad: {
        markup: '<div role="checkbox" tabindex="0">Gluten free</div>',
        why: 'A checkbox role needs aria-checked to say whether it is checked.',
      },
      good: {
        markup: '<div role="checkbox" tabindex="0" aria-checked="false">Gluten free</div>',
        why: 'aria-checked gives the checkbox its state.',
      },
    },
    {
      ruleId: 'aria-roles',
      scope: 'fragment',
      bad: {
        markup: '<ul role="lsit" class="plain">\n  <li>Sourdough</li>\n  <li>Rye</li>\n</ul>',
        why: '"lsit" is not a role.',
      },
      good: {
        markup: '<ul role="list" class="plain">\n  <li>Sourdough</li>\n  <li>Rye</li>\n</ul>',
        why: '"list" is a valid role, and keeps list meaning when CSS removes the bullets.',
      },
    },
    {
      ruleId: 'aria-valid-attr',
      scope: 'fragment',
      bad: {
        markup:
          '<p id="help-text">Help with ordering</p>\n<button type="button" aria-labeledby="help-text">?</button>',
        why: 'aria-labeledby is misspelled, so the browser ignores it.',
      },
      good: {
        markup:
          '<p id="help-text">Help with ordering</p>\n<button type="button" aria-labelledby="help-text">?</button>',
        why: 'aria-labelledby is spelled with two letters l.',
      },
    },
  ],
  mistakes: [
    'Adding ARIA to a native element that already has the right role and state.',
    'Copying ARIA from another widget without checking that the role allows it.',
  ],
  verify: [
    {
      method: 'screen-reader',
      text: 'Move to the element with a screen reader. It should read the right role and state, for example "Gluten free, checkbox, not checked".',
    },
    {
      method: 'keyboard',
      text: 'If the element can be used, reach it with Tab and check that the keys of its role work.',
    },
  ],
  automationLimit:
    'axe checks ARIA against the specification, not whether the element behaves the way its role promises, which the checks below cover.',
  sources: [
    understanding(SC_412),
    apg('practices/read-me-first/', 'ARIA Authoring Practices: Read me first'),
    mdn('Accessibility/ARIA/Attributes', 'MDN: ARIA states and properties'),
    mdn('Accessibility/ARIA/Roles', 'MDN: ARIA roles'),
    ...ARIA_USAGE_RULES.map(axeRule),
  ],
};

/** Every guide, in the priority order of the request. */
export const GUIDE_DETAILS_LIST: readonly GuideDetail[] = Object.freeze([
  BUTTON_NAME,
  LINK_NAME,
  IMAGE_ALT,
  COLOR_CONTRAST,
  LABEL,
  HEADING_ORDER,
  EMPTY_HEADING,
  PAGE_HAS_HEADING_ONE,
  LANDMARK_ONE_MAIN,
  REGION,
  DOCUMENT_TITLE,
  HTML_HAS_LANG,
  LIST,
  LISTITEM,
  SELECT_NAME,
  INPUT_IMAGE_ALT,
  FRAME_TITLE,
  ARIA_NAMES,
  TARGET_SIZE,
  TABINDEX,
  SCROLLABLE_REGION_FOCUSABLE,
  NESTED_INTERACTIVE,
  ARIA_HIDDEN_FOCUS,
  META_VIEWPORT,
  LINK_IN_TEXT_BLOCK,
  LANG_VALID,
  HTML_XML_LANG_MISMATCH,
  META_VIEWPORT_LARGE,
  ROLE_IMG_ALT,
  SVG_IMG_ALT,
  OBJECT_ALT,
  AREA_ALT,
  LANDMARK_UNIQUE,
  LANDMARK_NO_DUPLICATE_MAIN,
  DEFINITION_LIST,
  DLITEM,
  ARIA_USAGE,
]);

/** The guide of each rule id. A rule id without a guide has no key here. */
export const GUIDE_DETAILS: Readonly<Record<string, GuideDetail>> = Object.freeze(
  Object.fromEntries(GUIDE_DETAILS_LIST.flatMap((d) => d.rules.map((rule) => [rule, d] as const))),
);

/** The guide for this exact rule id, or null. Never throws, for any string. */
export function detailFor(ruleId: string): GuideDetail | null {
  return Object.hasOwn(GUIDE_DETAILS, ruleId) ? (GUIDE_DETAILS[ruleId] ?? null) : null;
}

export interface GuideView {
  /** The short guidance of guidance.ts, always present (R4.1, R4.2). */
  readonly short: GuidanceView;
  /** The detailed guide, or null when none is written yet (R4.3). */
  readonly detail: GuideDetail | null;
}

/** The short guidance and, when written, the detailed guide for a rule. */
export function guideFor(ruleId: string, axeHelp: string, axeHelpUrl: string): GuideView {
  return { short: guidanceFor(ruleId, axeHelp, axeHelpUrl), detail: detailFor(ruleId) };
}

/** Every human-readable string of a guide; URLs of sources and criteria are left out. */
export function guideTexts(detail: GuideDetail): string[] {
  return [
    detail.summary,
    detail.affected,
    detail.automationLimit,
    ...detail.criteria.map((c) => c.name),
    ...detail.steps,
    ...detail.mistakes,
    ...detail.verify.map((v) => v.text),
    ...detail.examples.flatMap((e) => [e.bad.markup, e.bad.why, e.good.markup, e.good.why]),
    ...detail.sources.map((s) => s.title),
    ...(detail.browserOnly === undefined ? [] : [detail.browserOnly]),
  ];
}
