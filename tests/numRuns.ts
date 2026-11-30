/**
 * Property-test run counts (spec 01 design.md, Testing Strategy). CI leaves FC_NUM_RUNS unset,
 * so every property runs the count written at its call site. Set FC_NUM_RUNS to a positive
 * integer to replace every count for a quick local run: `FC_NUM_RUNS=100 npm run test`.
 * Any other non-empty value fails the run instead of silently falling back.
 */
function parseOverride(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return null;
  const value = raw.trim();
  const runs = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(runs) || runs < 1) {
    throw new Error(`FC_NUM_RUNS must be a positive integer, got ${JSON.stringify(raw)}`);
  }
  return runs;
}

const override = parseOverride(process.env['FC_NUM_RUNS']);

/** `specRuns` unless FC_NUM_RUNS is set. */
export function numRuns(specRuns: number): number {
  return override ?? specRuns;
}
