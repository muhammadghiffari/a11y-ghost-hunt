// Spec 04 task 6: the Stage, the ghost markers, the cap notice, the sticky Haunted Page and the
// panel art, in the production build served under the real base path.
import { expect, test, type Page } from '@playwright/test';
import { IMPACTS, MAX_MARKERS } from '../../src/core/constants';
import type { Impact } from '../../src/core/types';
import { MARKER_STYLE } from '../../src/ui/state/markers';
import {
  APP_PATH,
  appAxeViolations,
  downloadReport,
  hauntBakery,
  waitForLedger,
} from './app-helpers';

const BASE = '/a11y-ghost-hunt/';
const markers = (page: Page) => page.locator('.ghost-overlay .ghost-marker');
const labels = (page: Page) => page.locator('.ghost-marker__label');

test.describe('ghost markers (R2.1, R2.2, R2.5)', () => {
  test('appear above the frame in an aria-hidden layer, one per positioned ghost, impact by size and border', async ({
    page,
  }) => {
    await hauntBakery(page, 1280);
    const overlay = page.locator('.stage .ghost-overlay');
    await expect(overlay).toHaveAttribute('aria-hidden', 'true');
    // A sibling above the iframe, never inside it.
    expect(await overlay.evaluate((el) => el.previousElementSibling?.tagName.toLowerCase())).toBe(
      'iframe',
    );
    expect(await overlay.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');

    const { report } = await downloadReport(page);
    await expect(markers(page)).toHaveCount(Math.min(report.counts.total, MAX_MARKERS));

    const drawn = await markers(page).evaluateAll((elements: HTMLElement[]) =>
      elements.map((el) => {
        const button = el.querySelector('button');
        const style = button === null ? null : getComputedStyle(button);
        return {
          impact: /ghost-marker--(\w+)/.exec(el.className)?.[1] ?? '',
          width: button?.offsetWidth ?? 0,
          height: button?.offsetHeight ?? 0,
          borderWidth: style?.borderTopWidth ?? '',
          borderStyle: style?.borderTopStyle ?? '',
          tabindex: button?.getAttribute('tabindex') ?? '',
          pointer: getComputedStyle(el).pointerEvents,
          glyph: button?.querySelector('use')?.getAttribute('href') ?? '',
        };
      }),
    );
    expect(new Set(drawn.map((d) => d.impact))).toEqual(new Set(['critical', 'serious']));
    for (const d of drawn) {
      const style = MARKER_STYLE[d.impact as Impact];
      expect(d).toMatchObject({
        width: style.size,
        height: style.size,
        borderWidth: `${String(style.borderPx)}px`,
        borderStyle: style.borderStyle,
        tabindex: '-1',
        pointer: 'auto',
      });
      expect(d.glyph).toMatch(/^#glyph-[a-z]+$/);
    }
    // Ghost order, most severe first (R2.4).
    const rank = drawn.map((d) => IMPACTS.indexOf(d.impact as Impact));
    expect(rank).toEqual([...rank].sort((a, b) => a - b));
  });

  test('a click selects the marker and opens its label; the label shows species, rule and impact', async ({
    page,
  }) => {
    await hauntBakery(page, 1280);
    const first = markers(page).first();
    await first.locator('button').click();
    await expect(first).toHaveClass(/ghost-marker--selected/);
    await expect(first.locator('.ghost-marker__label')).toHaveText(
      'Nameless: image-alt (Critical)',
    );
    await expect(page.locator('.ghost-marker--selected')).toHaveCount(1);
    // With a marker selected and its label open, the app itself has no axe violations.
    expect(await appAxeViolations(page)).toEqual([]);
  });

  test('Escape dismisses the hovered label without moving focus or the pointer (WCAG 1.4.13)', async ({
    page,
  }) => {
    await hauntBakery(page, 1280);
    const marker = markers(page).nth(3);
    await marker.scrollIntoViewIfNeeded();
    await marker.hover();
    await expect(labels(page)).toHaveCount(1);
    const label = marker.locator('.ghost-marker__label');
    await expect(label).toBeVisible();

    // The label can be hovered: moving the pointer onto it keeps it open.
    const box = await label.boundingBox();
    if (box === null) throw new Error('label has no box');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(label).toBeVisible();

    const focusedBefore = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 60));
    await page.keyboard.press('Escape');
    await expect(labels(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 60))).toBe(
      focusedBefore,
    );
    // Back on the marker, the label opens again.
    await page.mouse.move(0, 0);
    await marker.hover();
    await expect(marker.locator('.ghost-marker__label')).toBeVisible();
  });

  test('ghosts in <head> and on <html> get no marker; their rows say "No position on the page" (R2.7)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_PATH);
    await page.getByRole('button', { name: 'Haunt the Séance Blog', exact: true }).click();
    await waitForLedger(page);
    const rows = page.getByRole('list', { name: 'Ghosts' }).getByRole('listitem');
    // The viewport meta reports a 0 by 0 rect; the title and lang ghosts are on <html>.
    for (const heading of [
      'Nameless: document-title',
      'Babel: html-has-lang',
      'Shackle: meta-viewport',
    ]) {
      const row = rows.filter({ has: page.getByRole('heading', { level: 3, name: heading }) });
      await expect(row).toHaveCount(1);
      await expect(row).toContainText('No position on the page');
      await expect(row.getByRole('button', { name: 'Show on page' })).toHaveCount(0);
    }
    // Only the skipped heading has a spot on the page.
    await expect(markers(page)).toHaveCount(1);
    await expect(markers(page).first()).toHaveAttribute('data-ghost-id', /^heading-order::/);
  });

  test('draws at most 60 markers and says so next to the Stage (R2.4)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_PATH);
    const image = '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="12" height="12">';
    await page
      .locator('#paste-input')
      .fill(
        `<!doctype html><html lang="en"><head><title>Many</title></head><body><main><h1>Many</h1>${image.repeat(70)}</main></body></html>`,
      );
    await page.getByRole('button', { name: 'Haunt', exact: true }).click();
    await waitForLedger(page);
    await expect(markers(page)).toHaveCount(MAX_MARKERS);
    await expect(page.locator('#haunted-page .marker-notice')).toHaveText(
      'Showing 60 of 70 ghosts on the page. The Ledger lists all of them.',
    );
    await expect(page.getByRole('list', { name: 'Ghosts' }).getByRole('listitem')).toHaveCount(70);
    const centers = await markers(page).evaluateAll((els) =>
      els.map((el) => `${(el as HTMLElement).style.left},${(el as HTMLElement).style.top}`),
    );
    expect(new Set(centers).size).toBe(MAX_MARKERS);
  });
});

test.describe('Stage and sticky Haunted Page (R1.3, R1.4)', () => {
  test('at 1280 px the Haunted Page sticks while the Ledger scrolls, and the Stage scrolls inside it', async ({
    page,
  }) => {
    await hauntBakery(page, 1280, 800);
    const panel = page.locator('#haunted-page');
    expect(await panel.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');

    const results = page.locator('.results-column');
    const resultsTop = await results.evaluate((el) => el.getBoundingClientRect().top + scrollY);
    const tops: number[] = [];
    for (const offset of [40, 600, 1400]) {
      await page.evaluate((y) => {
        scrollTo(0, y);
      }, resultsTop + offset);
      tops.push(await panel.evaluate((el) => Math.round(el.getBoundingClientRect().top)));
    }
    expect(tops).toEqual([16, 16, 16]);
    const height = await panel.evaluate((el) => el.getBoundingClientRect().height);
    expect(height).toBeLessThanOrEqual(800 - 32 + 0.5);

    // The Stage is the scroller: it is shorter than the audited page and scrolls by itself.
    const stage = page.getByRole('region', { name: 'Haunted Page, scrollable' });
    const sizes = await stage.evaluate((el) => [el.clientHeight, el.scrollHeight]);
    expect(sizes[1] ?? 0).toBeGreaterThan(sizes[0] ?? 0);
    await stage.evaluate((el) => {
      el.scrollTop = 300;
    });
    expect(await stage.evaluate((el) => el.scrollTop)).toBe(300);

    // No ancestor clips: every ancestor up to <html> has overflow visible.
    const clipping = await panel.evaluate((el) => {
      const found: string[] = [];
      for (let node = el.parentElement; node !== null; node = node.parentElement) {
        const s = getComputedStyle(node);
        if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
          found.push(`${node.tagName}.${node.className}: ${s.overflowX} ${s.overflowY}`);
        }
      }
      return found;
    });
    expect(clipping).toEqual([]);

    // The Stage takes keyboard focus with the full ring, not clipped by the panel.
    await stage.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(stage).toBeFocused();
    const ring = await stage.evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.outlineStyle, s.outlineWidth, s.outlineOffset];
    });
    expect(ring).toEqual(['solid', '3px', '3px']);
  });

  for (const width of [375, 768] as const) {
    test(`below 1024 px nothing sticks and the page does not scroll sideways (${String(width)} px)`, async ({
      page,
    }) => {
      await hauntBakery(page, width);
      const panel = page.locator('#haunted-page');
      expect(await panel.evaluate((el) => getComputedStyle(el).position)).toBe('relative');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      // DOM order is the visual order: Haunted Page above the Ledger.
      const [hp, ledger] = await Promise.all([
        panel.boundingBox(),
        page.locator('#ledger').boundingBox(),
      ]);
      expect((hp?.y ?? 0) + (hp?.height ?? 0)).toBeLessThanOrEqual(ledger?.y ?? 0);
    });
  }

  test('at 320 px (400% zoom) the page reflows and only the Stage scrolls sideways', async ({
    page,
  }) => {
    await hauntBakery(page, 320, 640);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const stage = page.getByRole('region', { name: 'Haunted Page, scrollable' });
    expect(await stage.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  });
});

test.describe('panel art (docs/ART_ASSETS.md)', () => {
  test('cobweb and candle load from the base path, blend with screen and never catch the pointer', async ({
    page,
  }) => {
    const art: Array<{ url: string; status: number; type: string }> = [];
    page.on('response', (response) => {
      if (response.url().includes('/art/')) {
        art.push({
          url: new URL(response.url()).pathname,
          status: response.status(),
          type: response.headers()['content-type'] ?? '',
        });
      }
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_PATH);
    // Idle Haunted Page: cobweb in the corner, candle in the empty state.
    const cobweb = await page.locator('#haunted-page').evaluate((el) => {
      const s = getComputedStyle(el, '::before');
      return [s.backgroundImage, s.mixBlendMode, s.pointerEvents, s.width];
    });
    expect(cobweb).toEqual([
      expect.stringContaining(`${BASE}art/cobweb-corner.webp`),
      'screen',
      'none',
      '120px',
    ]);
    const candle = await page.locator('#haunted-page .empty-state').evaluate((el) => {
      const s = getComputedStyle(el, '::before');
      return [s.backgroundImage, s.mixBlendMode];
    });
    expect(candle).toEqual([expect.stringContaining(`${BASE}art/candle.webp`), 'screen']);
    // The first screen above the panels loads P18's hero art (art.css, the preload in
    // app/index.html), so the page loads exactly these four and nothing else.
    await expect
      .poll(() => art.map((a) => a.url).sort())
      .toEqual([
        `${BASE}art/candle.webp`,
        `${BASE}art/cobweb-corner.webp`,
        `${BASE}art/hero-ghost.webp`,
        `${BASE}art/hero-night.webp`,
      ]);
    for (const a of art) expect(a).toMatchObject({ status: 200, type: 'image/webp' });
    // P18's hero art is not used by the result panels: no box in the Haunted Page, and none of
    // their ::before or ::after, paints a hero image.
    const panelImages = await page
      .locator('#haunted-page')
      .evaluate((root) =>
        [root, ...Array.from(root.querySelectorAll('*'))].flatMap((el) =>
          [null, '::before', '::after'].map(
            (pseudo) => getComputedStyle(el, pseudo).backgroundImage,
          ),
        ),
      );
    expect(panelImages.some((image) => image.includes('cobweb-corner.webp'))).toBe(true);
    expect(panelImages.some((image) => image.includes('hero-'))).toBe(false);
  });

  test('the cobweb is hidden below 480 px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(APP_PATH);
    const content = await page
      .locator('#haunted-page')
      .evaluate((el) => getComputedStyle(el, '::before').content);
    expect(content).toBe('none');
  });
});
