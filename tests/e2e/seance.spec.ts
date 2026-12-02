import { expect, test, type Page } from '@playwright/test';

// Must match BASE in playwright.config.ts (the production base path).
const APP = '/a11y-ghost-hunt/app/';
const AMBIENT = ['.atmosphere__fog', '.hero-art__ghost', '.hero-art__shadow'] as const;

async function open(page: Page, width: number, height = 900): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(APP);
  await expect(page.locator('main#main')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/**
 * Every console error and warning, and every uncaught page error, from now on. Messages from
 * the audited page (the sandboxed `about:srcdoc` frame) are kept apart: that page is the
 * user's document, not the app, and its CSP blocks every network request on purpose.
 */
function captureConsole(page: Page): { app: string[]; auditedPage: string[] } {
  const app: string[] = [];
  const auditedPage: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      const fromAuditedPage = message.location().url === 'about:srcdoc';
      (fromAuditedPage ? auditedPage : app).push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => app.push(`pageerror: ${error.message}`));
  return { app, auditedPage };
}

/** Drags a file over the drop zone and drops it, as a pointer user would. */
async function dropFile(page: Page, name: string, content: string, type: string): Promise<void> {
  const dataTransfer = await page.evaluateHandle(
    (file) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([file.content], file.name, { type: file.type }));
      return transfer;
    },
    { name, content, type },
  );
  const zone = page.locator('.dropzone');
  await zone.dispatchEvent('dragenter', { dataTransfer });
  await zone.dispatchEvent('dragover', { dataTransfer });
  await expect(zone).toHaveClass(/dropzone--over/);
  await expect(zone).toContainText('Release to load the file');
  await zone.dispatchEvent('drop', { dataTransfer });
  await expect(zone).not.toHaveClass(/dropzone--over/);
}

function ambientAnimations(page: Page): Promise<string[]> {
  return page.evaluate(
    (selectors) =>
      selectors.map((selector) => {
        const element = document.querySelector(selector);
        return element === null ? 'missing' : getComputedStyle(element).animationName;
      }),
    [...AMBIENT],
  );
}

test.describe('drop zone', () => {
  test('a dropped .html file fills the paste box and can be haunted', async ({ page }) => {
    await open(page, 1280);
    const html = '<!doctype html><title>Shop</title><p onclick="x()">Fresh bread</p>';
    await dropFile(page, 'shop.html', html, 'text/html');

    await expect(page.locator('#paste-input')).toHaveValue(html);
    await expect(page.locator('#file-status')).toHaveText('Loaded shop.html into the paste box.');
    await expect(page.locator('#file-input')).toHaveAttribute(
      'aria-describedby',
      'file-help file-status',
    );
    await expect(page.locator('#file-input')).not.toHaveAttribute('aria-invalid', 'true');

    await page.getByRole('button', { name: 'Haunt', exact: true }).click();
    await expect(page.getByRole('complementary', { name: 'Notices' })).toContainText(
      '1 inline event handler',
    );
  });

  test('a dropped file of the wrong type is refused beside the file input', async ({ page }) => {
    await open(page, 1280);
    await dropFile(page, 'notes.txt', '<p>x</p>', 'text/plain');

    const input = page.locator('#file-input');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAttribute('aria-describedby', /file-error/);
    await expect(page.locator('#file-error')).toHaveText('Upload an .html or .htm file.');
    await expect(input).toBeFocused();
    await expect(page.locator('.dropzone')).toHaveClass(/dropzone--invalid/);
    await expect(page.locator('#paste-input')).toHaveValue('');
  });

  test('the hidden file input shows the standard focus ring on its label', async ({ page }) => {
    await open(page, 1280);
    await page.locator('#paste-input').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('#file-input')).toBeFocused();
    const ring = await page.locator('label[for="file-input"]').evaluate((label) => {
      const style = getComputedStyle(label);
      return [style.outlineStyle, style.outlineWidth, style.outlineOffset];
    });
    expect(ring).toEqual(['solid', '3px', '3px']);
  });
});

test.describe('viewport width control', () => {
  for (const width of [375, 768, 1280] as const) {
    test(`stays on one row at ${String(width)} px`, async ({ page }) => {
      await open(page, width);
      const tops = await page
        .locator('.segmented__option')
        .evaluateAll((options) => options.map((o) => Math.round(o.getBoundingClientRect().top)));
      expect(tops).toHaveLength(3);
      expect(new Set(tops).size).toBe(1);
    });
  }
});

test.describe('ambient motion (R6.1, R6.2)', () => {
  test('the fog drifts and the ghost bobs only while motion is allowed', async ({ page }) => {
    await open(page, 1280);
    expect(await ambientAnimations(page)).toEqual(['fog-drift', 'ghost-bob', 'shadow-breathe']);

    await page.getByRole('button', { name: 'Reduce motion' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
    expect(await ambientAnimations(page)).toEqual(['none', 'none', 'none']);
    const fogTransform = await page
      .locator('.atmosphere__fog')
      .evaluate((fog) => getComputedStyle(fog).transform);
    expect(fogTransform).toBe('none'); // static, not frozen mid-drift
  });

  test('prefers-reduced-motion leaves the ambient layer static', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 1280);
    expect(await ambientAnimations(page)).toEqual(['none', 'none', 'none']);
  });
});

test.describe('console', () => {
  test('no errors or warnings: first screen, input error, drop, Haunt', async ({ page }) => {
    const messages = captureConsole(page);
    for (const width of [375, 768, 1280] as const) {
      await open(page, width);
      await page.getByRole('button', { name: 'Haunt', exact: true }).click();
      await expect(page.locator('#paste-error')).toBeVisible();
      await dropFile(page, 'page.html', '<h1>Hi</h1><img src="https://a.test/x.png">', 'text/html');
      await page.getByRole('button', { name: 'Haunt', exact: true }).click();
      await expect(page.getByRole('complementary', { name: 'Notices' })).toBeVisible();
      // A Haunt now audits the page in the sandbox; wait until its ghosts are listed.
      await expect(page.locator('#audit-status')).toContainText('Audit finished');
      await expect(page.getByRole('list', { name: 'Ghosts' })).toBeVisible();
    }
    console.log(`console errors and warnings: ${String(messages.app.length)}`);
    expect(messages.app).toEqual([]);
    // The only messages from the audited page: its CSP blocking the external image, once per run.
    expect(messages.auditedPage).toHaveLength(3);
    for (const message of messages.auditedPage) {
      expect(message).toMatch(
        /^error: Loading the image 'https:\/\/a\.test\/x\.png' violates the following Content Security Policy directive: "img-src data:"/,
      );
    }
  });
});
