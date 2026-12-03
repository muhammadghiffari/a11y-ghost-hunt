/**
 * Stage px per page px for an audited page `pageWidth` wide in a Stage `available` px wide
 * (spec 04 R1.4, design pass): the page is scaled down to fit, never up. Until the Stage has
 * been measured (null), or for a width that is not a positive number, the page keeps its size.
 */
export function fitScale(available: number | null, pageWidth: number): number {
  if (available === null || !(available > 0) || !(pageWidth > 0)) return 1;
  return Math.min(1, available / pageWidth);
}
