import { appendFile } from 'node:fs/promises';

export const STEP_SUMMARY_VARIABLE = 'GITHUB_STEP_SUMMARY';

/**
 * R4.5: appends the Markdown report to the file named by `GITHUB_STEP_SUMMARY`, when that is
 * set. Appends, never truncates: other steps of the job write to the same file. Returns whether
 * it wrote anything.
 */
export async function appendStepSummary(
  markdown: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<boolean> {
  const file = env[STEP_SUMMARY_VARIABLE];
  if (file === undefined || file === '') return false;
  await appendFile(file, markdown.endsWith('\n') ? markdown : `${markdown}\n`, 'utf8');
  return true;
}
