export type DemoId = 'cursed-bakery' | 'haunted-hotel' | 'seance-blog';

export interface DemoInfo {
  id: DemoId;
  name: string;
  /**
   * One line on what haunts the page, from spec 04 R8.1, matching the rules each page in
   * src/demo is written to break. No counts: the measured ranges live in
   * tests/e2e/budgets.json (R8.4).
   */
  haunts: string;
}

export const DEMOS: readonly DemoInfo[] = [
  {
    id: 'cursed-bakery',
    name: 'Cursed Bakery',
    haunts:
      'A small shop site with faint text, images without alt text and links lost in a paragraph.',
  },
  {
    id: 'haunted-hotel',
    name: 'Haunted Hotel',
    haunts: 'A booking form with unlabelled fields, nameless buttons and a tab order that jumps.',
  },
  {
    id: 'seance-blog',
    name: 'Séance Blog',
    haunts: 'An article with no language, no title, a skipped heading and zoom switched off.',
  },
];

// The demo pages in src/demo (spec 04 task 9), bundled as text. A build without one makes
// `loadDemo` return null, which the Séance Table reports to the user.
const DEMO_SOURCES = import.meta.glob<string>('../../demo/*.html', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** The bundled HTML of a demo, or null when this build does not contain it. */
export function loadDemo(id: DemoId): string | null {
  const entry = Object.entries(DEMO_SOURCES).find(([path]) => path.endsWith(`/${id}.html`));
  return entry?.[1] ?? null;
}
