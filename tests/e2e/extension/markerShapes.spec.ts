// Spec 07 tasks 13 and 14: markers you can tell apart. The real Overlay (through overlayHarness.ts,
// in the extension's isolated world) on fixture pages served on 127.0.0.1:
// - every species draws its own glyph, so ten minor markers give ten different pictures;
// - markers that would sit on top of each other (a list of six small links, a row of five 10 px
//   carousel dots) are spread so none overlaps another, all stay inside the page, and a second
//   audit puts them in the same places.
// The shadow root is closed, so the marker boxes come from Overlay.markerBoxes(), which measures
// the drawn boxes with getBoundingClientRect, and the glyphs from the screenshot's pixels. Each
// test prints what it measured on a line that starts with "[marker-shapes ...]".
// Validates: Requirements 15.1, 15.2, 15.3, 15.4 (spec 07)
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { SPECIES } from '../../../src/core/constants';
import type { MarkerBox } from '../../../src/extension/content/overlay';
import { MARKER_STYLE } from '../../../src/ui/state/markers';
import { HOST_A, type FixturePage } from './browser';
import type { HarnessHaunt } from './overlayHarnessApi';
import { buildHarness, call, openHarnessSession, type Session } from './overlayHarnessSession';

const OUT = resolve('node_modules/.cache/ext-marker-shapes');
const GRAY = '#777777';

function record(what: string, data: unknown): void {
  console.log(`[marker-shapes ${what}] ${JSON.stringify(data)}`);
}

function html(title: string, body: string, style: string): string {
  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>${title}</title><style>${style}</style></head>
  <body><main><h1>${title}</h1>${body}</main></body>
</html>`;
}

const SPECIES_URL = `${HOST_A}/marker-species.html`;
// One spot per species, 120 px apart, on a gray page; no violation of its own matters here.
const SPECIES_PAGE = html(
  'One spot per species',
  SPECIES.map((s, i) => `<div class="spot" id="spot-${String(i)}" data-species="${s}"></div>`).join(
    '',
  ),
  `body { margin: 0; background: ${GRAY}; }
   h1 { color: #000; margin: 16px; font-size: 20px; }
   .spot { position: absolute; top: 200px; width: 20px; height: 20px; }
   ${SPECIES.map((_, i) => `#spot-${String(i)} { left: ${String(60 + i * 120)}px; }`).join('\n')}`,
);

// The owner's two cases (Brave on w3.org and president.ac.id): a vertical list of six small
// links, 16 px apart, whose text fails color contrast (six serious ghosts, 36 px markers), and a
// row of five 10 px carousel dots, 16 px apart, with no name (button-name, critical, 40 px) and
// too small to hit (target-size, serious), so two ghosts share each dot.
const STACK_URL = `${HOST_A}/marker-stack.html`;
const STACK_PAGE = html(
  'Stacked small elements',
  `<nav aria-label="Small links"><ul class="links">${Array.from(
    { length: 6 },
    (_, i) => `<li><a id="link-${String(i)}" href="#l${String(i)}">Link ${String(i + 1)}</a></li>`,
  ).join('')}</ul></nav>
   <div class="dots">${Array.from(
     { length: 5 },
     (_, i) => `<button type="button" class="dot" id="dot-${String(i)}"></button>`,
   ).join('')}</div>`,
  `body { margin: 0; background: #ffffff; min-height: 900px; }
   h1 { color: #000; margin: 16px; font-size: 20px; }
   .links { position: absolute; left: 200px; top: 120px; margin: 0; padding: 0; list-style: none; }
   .links li { margin: 0; height: 16px; }
   .links a { display: block; font-size: 12px; line-height: 16px; color: #c8c8c8; }
   .dots { position: absolute; left: 600px; top: 200px; display: flex; gap: 6px; }
   .dot { width: 10px; height: 10px; padding: 0; border: 0; border-radius: 50%; background: #888; }`,
);

type Box = Pick<MarkerBox, 'left' | 'top' | 'width' | 'height'>;

/** The area two boxes share, in CSS px squared; 0 when they only touch or are apart. */
function sharedArea(a: Box, b: Box): number {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

interface Overlaps {
  markers: number;
  overlappingPairs: number;
  /** The largest share of the smaller box that another box covers, 0 to 1. */
  worstShare: number;
}

function overlaps(boxes: readonly Box[]): Overlaps {
  let pairs = 0;
  let worst = 0;
  boxes.forEach((a, i) => {
    boxes.slice(i + 1).forEach((b) => {
      const area = sharedArea(a, b);
      if (area > 0) pairs += 1;
      const smaller = Math.min(a.width * a.height, b.width * b.height);
      worst = Math.max(worst, area / smaller);
    });
  });
  return {
    markers: boxes.length,
    overlappingPairs: pairs,
    worstShare: Math.round(worst * 1000) / 1000,
  };
}

const rounded = (boxes: readonly MarkerBox[]) =>
  boxes.map((b) => ({
    id: b.ghostId,
    left: Math.round(b.left * 100) / 100,
    top: Math.round(b.top * 100) / 100,
    size: Math.round(b.width * 100) / 100,
  }));

const open = (url: string, pages: Record<string, FixturePage>): Promise<Session> =>
  openHarnessSession(OUT, url, pages);

test.describe('spec 07 markers you can tell apart', () => {
  test.beforeAll(async () => {
    await buildHarness(OUT);
  });

  test('each species draws its own glyph, readable at the smallest marker', async () => {
    const info = test.info();
    const s = await open(SPECIES_URL, { [SPECIES_URL]: { body: SPECIES_PAGE } });
    try {
      const counts = await call(
        s,
        'drawSynthetic',
        SPECIES.map((species, i) => ({
          selector: `#spot-${String(i)}`,
          species,
          impact: 'minor' as const,
        })),
      );
      expect(counts.drawn).toBe(SPECIES.length);
      const boxes = await call(s, 'boxes');
      const shot = await s.page.screenshot();
      await info.attach('species-minor', { body: shot, contentType: 'image/png' });
      // Each marker's impact box inside its rings, as RGBA bytes, read back in the browser.
      const crops = await s.page.evaluate(
        async ({ png, list }) => {
          const image = await createImageBitmap(
            new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' }),
          );
          const canvas = new OffscreenCanvas(image.width, image.height);
          const ctx = canvas.getContext('2d');
          if (ctx === null) throw new Error('no 2d context');
          ctx.drawImage(image, 0, 0);
          return list.map((b) => {
            // The two 2 px rings and the impact border, so only the fill and the glyph are left.
            const inset = 6;
            const data = ctx.getImageData(
              Math.round(b.left - scrollX) + inset,
              Math.round(b.top - scrollY) + inset,
              Math.round(b.width) - 2 * inset,
              Math.round(b.height) - 2 * inset,
            ).data;
            let light = 0;
            let hash = 0;
            // The glyph's light lines on the dark fill, as a black and white picture.
            for (let i = 0; i < data.length; i += 4) {
              const on = (data[i] ?? 0) > 160 ? 1 : 0;
              light += on;
              hash = (hash * 31 + on * 7 + 1) >>> 0;
            }
            return { light, hash };
          });
        },
        { png: shot.toString('base64'), list: boxes },
      );
      const distinct = new Set(crops.map((c) => c.hash)).size;
      record('species', {
        impact: 'minor',
        markerPx: MARKER_STYLE.minor.size,
        glyphPx: Math.round(MARKER_STYLE.minor.size * 0.62),
        boxes: rounded(boxes),
        lightPixels: Object.fromEntries(SPECIES.map((sp, i) => [sp, crops[i]?.light ?? 0])),
        distinctPictures: distinct,
      });
      expect(boxes.map((b) => Math.round(b.width))).toEqual(
        SPECIES.map(() => MARKER_STYLE.minor.size + 8),
      );
      // Ten species, ten different pictures; and every glyph draws light lines.
      expect(distinct).toBe(SPECIES.length);
      for (const crop of crops) expect(crop.light).toBeGreaterThan(20);
    } finally {
      await s.context.close();
    }
  });

  test('stacked small elements get markers that do not overlap, in the same places twice', async () => {
    const info = test.info();
    const s = await open(STACK_URL, { [STACK_URL]: { body: STACK_PAGE } });
    try {
      const first: HarnessHaunt = await call(s, 'haunt');
      const boxes = await call(s, 'boxes');
      await info.attach('stack', { body: await s.page.screenshot(), contentType: 'image/png' });
      const page = await s.page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
      }));
      const byGroup = (prefix: string) => boxes.filter((b) => b.ghostId.includes(`#${prefix}`));
      const links = byGroup('link-');
      const dots = byGroup('dot-');
      const elementCenters = await s.page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll('a[id], button[id]')].map((el) => {
            const r = el.getBoundingClientRect();
            return [el.id, [r.left + scrollX + r.width / 2, r.top + scrollY + r.height / 2]];
          }),
        ),
      );
      const moved = boxes.map((b) => {
        const id = /#([\w-]+)$/.exec(b.ghostId)?.[1] ?? '';
        const [cx = 0, cy = 0] = elementCenters[id] ?? [];
        return Math.round(Math.hypot(b.left + b.width / 2 - cx, b.top + b.height / 2 - cy));
      });

      const second = await call(s, 'haunt');
      const again = await call(s, 'boxes');
      record('stack', {
        ghosts: first.ghosts.map((g) => `${g.ruleId} ${g.target.join(' ')}`),
        page,
        links: overlaps(links),
        dots: overlaps(dots),
        all: overlaps(boxes),
        movedFromElementCenterPx: { max: Math.max(...moved), each: moved },
        boxes: rounded(boxes),
        sameOnSecondAudit: JSON.stringify(again) === JSON.stringify(boxes),
      });

      expect(first.ghosts.filter((g) => g.ruleId === 'color-contrast')).toHaveLength(6);
      expect(first.ghosts.filter((g) => g.ruleId === 'button-name')).toHaveLength(5);
      // target-size also finds each link and dot too small: two ghosts per element.
      expect(links).toHaveLength(12);
      expect(dots).toHaveLength(10);
      expect(overlaps(boxes).overlappingPairs).toBe(0);
      for (const b of boxes) {
        expect(b.left).toBeGreaterThanOrEqual(0);
        expect(b.top).toBeGreaterThanOrEqual(0);
        expect(b.left + b.width).toBeLessThanOrEqual(page.width);
        expect(b.top + b.height).toBeLessThanOrEqual(page.height);
      }
      expect(second.ghosts).toEqual(first.ghosts);
      expect(again).toEqual(boxes);
    } finally {
      await s.context.close();
    }
  });
});
