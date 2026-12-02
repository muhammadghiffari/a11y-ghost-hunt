/** An axe success-criterion tag: `wcag143` is 1.4.3, `wcag1410` is 1.4.10. Level tags never match. */
const WCAG_TAG = /^wcag(\d)(\d)(\d{1,2})$/;

/**
 * The WCAG success criteria named by a rule's tags (R3.4), as `principle.guideline.criterion`,
 * sorted numerically and without duplicates. `wcag2aa`, `best-practice` and the like are ignored.
 */
export function extractWcag(tags: readonly string[]): string[] {
  const found = new Map<string, readonly [number, number, number]>();
  for (const tag of tags) {
    const match = WCAG_TAG.exec(tag);
    if (match === null) continue;
    const parts = [Number(match[1]), Number(match[2]), Number(match[3])] as const;
    found.set(parts.join('.'), parts);
  }
  return [...found.entries()]
    .sort(([, a], [, b]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
    .map(([criterion]) => criterion);
}
