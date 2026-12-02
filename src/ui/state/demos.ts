export type DemoId = 'cursed-bakery' | 'haunted-hotel' | 'seance-blog';

export interface DemoInfo {
  id: DemoId;
  name: string;
}

export const DEMOS: readonly DemoInfo[] = [
  { id: 'cursed-bakery', name: 'Cursed Bakery' },
  { id: 'haunted-hotel', name: 'Haunted Hotel' },
  { id: 'seance-blog', name: 'Séance Blog' },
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
