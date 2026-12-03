import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AXE_LIMITS,
  DEMO_ACTION,
  FOOTER_PRIVACY,
  HERO_CUE,
  HERO_EYEBROW,
  HERO_HEADLINE,
  HERO_SUPPORT,
  HERO_TRIALS,
  NAV_LINKS,
  SOURCE_ACTION,
} from '../../src/landing/copy';
import { EXTENSION_COPY } from '../../src/landing/extension';
import { REPO_URL } from '../../src/landing/links';

// Spec 06 task 10.1 (the copy scan) and task 5.1 (the static markup says what the page says).
// Validates: Requirements 8.1, 8.2, 6.2, 1.4

const ROOT = new URL('../../', import.meta.url).pathname;
const INDEX = readFileSync(join(ROOT, 'index.html'), 'utf8');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const SOURCES = walk(join(ROOT, 'src/landing')).filter((f) => /\.(ts|tsx)$/.test(f));
/** Every word the landing page can show: its sources and the static markup. */
const TEXTS = [
  ...SOURCES.map((file) => ({ file, text: readFileSync(file, 'utf8') })),
  { file: 'index.html', text: INDEX },
];

/** Text content of the static markup, whitespace collapsed (what a reader of the HTML sees). */
function staticText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('honest content (R8)', () => {
  // Claims the page must not make, in any file it is built from. Comments count too: the scan
  // is simple on purpose, so a claim cannot hide in a constant built from a comment.
  const FORBIDDEN: { pattern: RegExp; why: string }[] = [
    { pattern: /is accessible/i, why: 'R8.2: no page "is accessible"' },
    { pattern: /\bcomplies\b|\bcompliant\b/i, why: 'R8.2: no compliance claims' },
    { pattern: /passes WCAG/i, why: 'R8.2: no "passes WCAG"' },
    { pattern: /trusted by/i, why: 'R8.1' },
    { pattern: /\b(testimonials?|awards?|pricing|downloads|stars)\b/i, why: 'R8.1 and R5.3' },
    { pattern: /zero false positives/i, why: 'the brief' },
    { pattern: /100\s?%/, why: 'the brief: no "100%"' },
    { pattern: /\bdeterministic\b/i, why: 'the brief: not claimed for the landing page' },
    { pattern: /\blens(es)?\b/i, why: 'lenses are not built (R4.3)' },
    {
      pattern: /blindfold|\bchained\b|\bshackled\b|suffer|victim|confined to/i,
      why: 'no disability metaphors',
    },
    // Round 2: the owner's reference is the base, but not its names, its horror or its claims.
    { pattern: /\b(Alty|Tabby|Dimmy|Wraith)\b/, why: 'the species keep their own names' },
    { pattern: /jump ?scare|\bblood\b|lightning/i, why: 'no scares and no flashes' },
    { pattern: /100\s?% verifiable|zero[- ]false/i, why: 'the brief: no false claims' },
  ];

  for (const { pattern, why } of FORBIDDEN) {
    it(`never says ${String(pattern)} (${why})`, () => {
      const hits = TEXTS.filter(({ text }) => pattern.test(text)).map(({ file }) =>
        file.replace(ROOT, ''),
      );
      expect(hits).toEqual([]);
    });
  }

  it('says once, plainly, that automated checks find only part of the problems', () => {
    expect(AXE_LIMITS).toMatch(/find only part of the WCAG problems/);
    expect(AXE_LIMITS).toMatch(/Shadows/);
    const uses = SOURCES.filter((f) => /\bAXE_LIMITS\b/.test(readFileSync(f, 'utf8')));
    // Defined in copy.ts and shown in exactly one component.
    expect(uses.map((f) => f.replace(ROOT, '')).sort()).toEqual([
      'src/landing/components/HauntSection.tsx',
      'src/landing/copy.ts',
    ]);
  });

  it('does not describe the extension as available while it is planned', () => {
    const planned = JSON.stringify(EXTENSION_COPY.planned);
    expect(planned).not.toMatch(/Download the alpha|available now|is available/i);
    expect(planned).toMatch(/planned/);
    expect(planned).toMatch(/coming/);
    // Every planned sentence about the extension's behavior is in the future tense.
    for (const sentence of EXTENSION_COPY.planned.haunt)
      expect(sentence).toMatch(/\bwill\b|planned/);
    expect(EXTENSION_COPY.planned.privacy).toMatch(/designed to|will/);
  });
});

describe('the static markup in index.html (works without JavaScript, R1.4, R6.2)', () => {
  const text = staticText(INDEX);

  it('has the same headline, support line, actions and privacy sentence as the page', () => {
    expect(text).toContain(HERO_EYEBROW);
    expect(text).toContain(HERO_HEADLINE);
    expect(text).toContain(HERO_SUPPORT);
    expect(text).toContain(DEMO_ACTION);
    expect(text).toContain(SOURCE_ACTION);
    expect(text).toContain(HERO_CUE);
    expect(text).toContain(FOOTER_PRIVACY);
  });

  it('has the same section links and trial cards as the page, so nothing moves when it swaps', () => {
    for (const link of NAV_LINKS) {
      expect(INDEX).toContain(`<a class="lp-nav__link" href="${link.href}">${link.label}</a>`);
    }
    for (const [index, trial] of HERO_TRIALS.entries()) {
      expect(INDEX).toContain(`href="#${trial.id}"`);
      expect(INDEX).toContain(`#glyph-${trial.species.toLowerCase()}`);
      expect(text).toContain(`Trial ${String(index + 1)} ${trial.title}`);
    }
  });

  it('gives the hero image its three widths, its size and the high priority', () => {
    const img = /<img\b[^>]*class="lp-hero__image"[^>]*>/.exec(INDEX)?.[0] ?? '';
    expect(img).toContain('fetchpriority="high"');
    expect(img).toContain('width="1376"');
    expect(img).toContain('height="768"');
    expect(img).toContain('alt=""');
    expect(img).not.toContain('loading="lazy"');
    for (const w of ['small.webp   640w', 'medium.webp  960w', 'large.webp  1376w']) {
      expect(img).toContain(w);
    }
  });

  it('links to the tool from the base path and to the repository', () => {
    expect(INDEX).toContain('href="%BASE_URL%app/"');
    expect(INDEX).toContain(`href="${REPO_URL}"`);
  });

  it('has one h1, lang="en", a title, a skip link and a viewport that allows zoom', () => {
    expect(INDEX.match(/<h1\b/g)).toHaveLength(1);
    expect(INDEX).toMatch(/<html lang="en">/);
    expect(INDEX).toMatch(/<title>[^<]+<\/title>/);
    expect(INDEX).toContain('<a class="skip-link" href="#main">');
    const viewport = /<meta name="viewport" content="([^"]+)"/.exec(INDEX)?.[1] ?? '';
    expect(viewport).not.toMatch(/user-scalable|maximum-scale/);
  });

  it('says nothing about the extension, whose words depend on extensionStatus', () => {
    expect(text).not.toMatch(/alpha|planned/i);
  });

  it('loads nothing from another origin', () => {
    const urls = [...INDEX.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? '');
    const loaded = [...INDEX.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"/g)].map(
      (m) => m[1] ?? '',
    );
    expect(urls.length).toBeGreaterThan(0);
    for (const url of loaded) expect(url, url).not.toMatch(/^(https?:)?\/\//);
  });
});
