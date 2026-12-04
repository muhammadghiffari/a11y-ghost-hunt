// Spec 07 task 6.4: the honest limits and the copy's claims (Property 11, example-based over the
// real files). The limits of Requirement 9.1 are read from requirements.md itself, so a change
// to the requirement that the code does not follow fails here.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/extension/limitsText';
import { buildManifest } from '../../src/extension/manifest';
import { listItems, readRepoFile, ROOT, section } from './readmeSections';

const README = readRepoFile('README.md');
const REQUIREMENTS = readRepoFile('.kiro/specs/07-browser-extension/requirements.md');

/** The bullet list under criterion 1 of "Requirement 9: Honest limits". */
function requirement91(): string[] {
  const lines = REQUIREMENTS.split('\n');
  const start = lines.findIndex((line) => line.startsWith('### Requirement 9:'));
  const first = lines.findIndex((line, i) => i > start && line.startsWith('1. '));
  if (start === -1 || first === -1) throw new Error('Requirement 9.1 not found');
  const limits: string[] = [];
  for (const line of lines.slice(first + 1)) {
    const bullet = /^ {3}- (.+)$/.exec(line);
    if (bullet?.[1] === undefined) break;
    limits.push(bullet[1]);
  }
  return limits;
}

/** Phrases the copy must never use (07-R9.2; product steering adds "compliant"). */
const CLAIMS = ['is accessible', 'complies', 'passes WCAG', 'is certified', 'compliant'];

const PANEL_COMPONENTS = 'src/extension/panel/components';

function copies(): Array<[string, string]> {
  const manifest = buildManifest('release');
  return [
    ['README.md', README],
    ['src/extension/privacyText.ts', readRepoFile('src/extension/privacyText.ts')],
    ['src/extension/limitsText.ts', readRepoFile('src/extension/limitsText.ts')],
    ...readdirSync(join(ROOT, PANEL_COMPONENTS))
      .filter((name) => name.endsWith('.tsx'))
      .sort()
      .map((name): [string, string] => [
        `${PANEL_COMPONENTS}/${name}`,
        readRepoFile(`${PANEL_COMPONENTS}/${name}`),
      ]),
    [
      'manifest (release)',
      [manifest.name, manifest.description, manifest.action.default_title].join('\n'),
    ],
  ];
}

describe('honest limits', () => {
  it('Property 11: The copy states the limits and claims no compliance', () => {
    // Feature: 07-browser-extension, Property 11
    // Validates: Requirements 9.1, 9.2
    const required = requirement91();
    expect(required).toHaveLength(7);
    for (const limit of required) expect(LIMITS).toContain(limit);
    // The README's section holds every line of LIMITS, in order, and nothing else.
    expect(listItems(section(README, "What the extension can't do"))).toEqual([...LIMITS]);
    for (const [where, text] of copies()) {
      for (const claim of CLAIMS) {
        expect(text.toLowerCase().includes(claim.toLowerCase()), `${where}: "${claim}"`).toBe(
          false,
        );
      }
    }
  });

  it('calls the extension an alpha and names what is not measured', () => {
    const alpha = LIMITS.find((line) => line.startsWith('This is an alpha.'));
    expect(alpha).toBeDefined();
    for (const part of ['toolbar click', 'Microsoft Edge', 'Chrome 116', 'not been measured']) {
      expect(alpha, part).toContain(part);
    }
    expect(section(README, 'Browser extension (alpha)')).toContain('**Status: alpha.**');
  });

  it('finds a claim when one is there (the scan can fail)', () => {
    const planted = 'After the fix the page is accessible.';
    expect(CLAIMS.some((claim) => planted.toLowerCase().includes(claim.toLowerCase()))).toBe(true);
  });
});
