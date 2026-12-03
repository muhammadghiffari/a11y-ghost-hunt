import { ghostId } from '../../core/ghosts';
import type { Ghost } from '../../core/types';
import {
  isNativelyFocusable,
  parseTabindex,
  tabindexFix,
} from '../../exorcism/recipes/tabindexFix';

/**
 * Trial (b): a small page with two positive tabindex values. Its tab order is computed the way
 * browsers do it (HTML, sequential focus navigation), before and after the tool's own
 * tabindex recipe (spec 03 R2.4) runs on each element. The landing page itself never carries a
 * positive tabindex (spec 06 R9.2): the small page is parsed into an inert document and drawn.
 */
export const TAB_TRIAL_PAGE = [
  '<header>',
  '  <a href="/">Home</a>',
  '  <a href="#menu">Menu</a>',
  '  <a href="#order" tabindex="2">Order</a>',
  '</header>',
  '<main>',
  '  <input type="search" aria-label="Search the menu" tabindex="1">',
  '  <button>Add to basket</button>',
  '</main>',
  '<footer>',
  '  <a href="#contact">Contact</a>',
  '</footer>',
].join('\n');

export interface Stop {
  /** What a screen reader would call it. */
  name: string;
  /** Its tabindex attribute as written, or null. */
  tabindex: string | null;
  /** Position in source order, from 0. */
  sourceIndex: number;
  /** The landmark it sits in. */
  region: 'header' | 'main' | 'footer';
}

export interface FocusCandidate {
  tabindex: number | null;
  focusable: boolean;
}

/**
 * Sequential focus navigation order (HTML): elements with a positive tabindex first, in
 * ascending order and source order among equals; then, in source order, every element with
 * tabindex 0 and every natively focusable element without a valid tabindex. A negative tabindex
 * leaves the sequence. Returns indices into `items`.
 */
export function focusOrder(items: readonly FocusCandidate[]): number[] {
  const positive: number[] = [];
  const natural: number[] = [];
  items.forEach((item, index) => {
    if (item.tabindex === null) {
      if (item.focusable) natural.push(index);
    } else if (item.tabindex > 0) {
      positive.push(index);
    } else if (item.tabindex === 0) {
      natural.push(index);
    }
  });
  positive.sort((a, b) => (items[a]?.tabindex ?? 0) - (items[b]?.tabindex ?? 0) || a - b);
  return [...positive, ...natural];
}

export interface TabTrial {
  before: Stop[];
  after: Stop[];
  /** How many elements the recipe changed. */
  changed: number;
}

function stopsOf(doc: Document): { elements: Element[]; stops: Stop[] } {
  const elements = [...doc.body.querySelectorAll('*')].filter(
    (el) => isNativelyFocusable(el) || el.hasAttribute('tabindex'),
  );
  const stops = elements.map((el, sourceIndex): Stop => {
    const region = el.closest('header') ? 'header' : el.closest('footer') ? 'footer' : 'main';
    return {
      name: el.getAttribute('aria-label') ?? el.textContent.trim(),
      tabindex: el.getAttribute('tabindex'),
      sourceIndex,
      region,
    };
  });
  return { elements, stops };
}

function ordered(elements: readonly Element[], stops: readonly Stop[]): Stop[] {
  const order = focusOrder(
    elements.map((el) => {
      const raw = el.getAttribute('tabindex');
      return {
        tabindex: raw === null ? null : parseTabindex(raw),
        focusable: isNativelyFocusable(el),
      };
    }),
  );
  return order.map((index) => stops[index]).filter((stop): stop is Stop => stop !== undefined);
}

export function runTabTrial(parser: DOMParser): TabTrial {
  const doc = parser.parseFromString(
    `<!doctype html><html lang="en"><head></head><body>${TAB_TRIAL_PAGE}</body></html>`,
    'text/html',
  );
  const first = stopsOf(doc);
  const before = ordered(first.elements, first.stops);
  let changed = 0;
  first.elements.forEach((el, index) => {
    const ghost: Ghost = {
      id: ghostId('tabindex', [`stop-${String(index)}`]),
      ruleId: 'tabindex',
      impact: 'serious',
      species: 'Poltergeist',
      wcag: [],
      target: [`stop-${String(index)}`],
      html: '',
      rect: null,
      help: '',
      helpUrl: '',
      summary: '',
    };
    if (tabindexFix.apply(el, { doc, ghost }).length > 0) changed += 1;
  });
  const second = stopsOf(doc);
  return { before, after: ordered(second.elements, second.stops), changed };
}
