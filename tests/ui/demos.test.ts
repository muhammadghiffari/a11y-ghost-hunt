// @vitest-environment jsdom
// Validates: Requirements 8.1, 8.2, 8.5 (spec 04)
import { describe, expect, it } from 'vitest';
import { sanitizeHtml } from '../../src/core/sanitize';
import { DEMOS, loadDemo } from '../../src/ui/state/demos';

const MAX_DEMO_BYTES = 20 * 1024;

describe('demo pages (spec 04 R8)', () => {
  for (const demo of DEMOS) {
    describe(demo.name, () => {
      const html = loadDemo(demo.id);

      it('is bundled with the app', () => {
        expect(html).not.toBeNull();
      });

      it('is one self-contained file under 20 KB with no script and no external URL', () => {
        const text = html ?? '';
        expect(new TextEncoder().encode(text).length).toBeLessThan(MAX_DEMO_BYTES);
        expect(text).toMatch(/<style>/);
        expect(text).not.toMatch(/<script|<link|<iframe|\son[a-z]+=|javascript:/i);
        // The only absolute URL is the SVG namespace inside data: images, which loads nothing.
        const urls = [...text.matchAll(/(?:[a-z]+:)?\/\/[^\s'"<>)]+/gi)].map((m) => m[0]);
        expect(urls.filter((url) => url !== 'http://www.w3.org/2000/svg')).toEqual([]);
      });

      it('passes the Sanitizer with zero removals and zero external resources', () => {
        const result = sanitizeHtml(html ?? '', new DOMParser());
        if (!result.ok) throw new Error(result.error.message);
        expect(Object.values(result.value.report.removed).every((n) => n === 0)).toBe(true);
        expect(result.value.report.externalResources).toBe(0);
      });

      it('says that its brand is made up', () => {
        expect(html).toMatch(/is a made-up (shop|hotel|blog) for a demo/);
      });
    });
  }
});
