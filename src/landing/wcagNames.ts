/**
 * The names of the WCAG 2.2 success criteria the landing page cites, as W3C writes them. Only
 * the criteria of the species examples and the trials are here; a new one is added with its
 * W3C name, and tests/landing/speciesExamples.test.ts checks every cited number against
 * axe-core's own rule tags.
 */
export const WCAG_NAMES = {
  '1.1.1': 'Non-text Content',
  '1.4.3': 'Contrast (Minimum)',
  '1.4.4': 'Resize Text',
  '2.2.2': 'Pause, Stop, Hide',
  '2.5.8': 'Target Size (Minimum)',
  '3.1.1': 'Language of Page',
  '4.1.2': 'Name, Role, Value',
} as const;

export type WcagId = keyof typeof WCAG_NAMES;

/** "WCAG 1.4.3 Contrast (Minimum)", or the plain best-practice wording when there is none. */
export function criterionText(criterion: { id: WcagId; name: string } | null): string {
  return criterion === null
    ? 'No WCAG criterion: an axe-core best practice'
    : `WCAG ${criterion.id} ${criterion.name}`;
}

/** "WCAG 1.4.3 Contrast (Minimum)" for a criterion number, or "WCAG 9.9.9" for one not listed. */
export function wcagLine(id: string): string {
  const name = Object.hasOwn(WCAG_NAMES, id) ? WCAG_NAMES[id as WcagId] : undefined;
  return name === undefined ? `WCAG ${id}` : `WCAG ${id} ${name}`;
}
