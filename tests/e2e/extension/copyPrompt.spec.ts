// Spec 07 task 14: "Copy fix prompt" in the real panel (panel.html?tab=<id> opened as a page,
// the e2e build). The tab's address has a query and a fragment. The test clicks the buttons as a
// user would and reads the clipboard back by pasting into a text box in another tab, so what is
// measured is the browser's own clipboard (U19). A second test makes writeText refuse, from an
// init script in the panel page, to see the failure state; that refusal is a stand-in, not one
// the browser chose. Each test prints what it measured on a line that starts with "[copy ...]".
// Validates: Requirements 16.1, 16.2, 16.3, 16.5, 6.2 (spec 07)
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { FIX_PROMPT_CLOSING } from '../../../src/extension/fixPrompt';
import {
  COPIED_TEXT,
  COPY_BY_HAND_LABEL,
  COPY_FAILED_TEXT,
  COPY_ROW_LABEL,
  COPY_SEVERE_LABEL,
  PROMPT_NOTE,
} from '../../../src/extension/panel/state/panelText';
import { HOST_A, servePages } from './browser';
import {
  finished,
  html,
  launchE2E,
  openPanel,
  openTab,
  record,
  rowFor,
  statusLog,
  tabIdOf,
} from './panelSession';

const QUERY_TOKEN = 'qtoken7f3a';
const FRAGMENT_TOKEN = 'ftoken91c2';
const PATH = `${HOST_A}/shop/cart.html`;
const TAB_URL = `${PATH}?session=${QUERY_TOKEN}#${FRAGMENT_TOKEN}`;
const REQUEST_URL = `${PATH}?session=${QUERY_TOKEN}`;
const PAGE = html(
  'Your cart',
  `<p>An image without a text alternative and a button without a name.</p>
   <img id="item" width="40" height="40">
   <button type="button" id="buy"></button>`,
);
const PASTE_URL = `${HOST_A}/paste.html`;
const PASTE_PAGE = html(
  'Paste here',
  '<label for="box">Pasted text</label><textarea id="box" rows="20" cols="80"></textarea>',
);

/** Pastes the clipboard into a text box of another tab and returns what arrived. */
async function pasted(context: BrowserContext): Promise<string> {
  const page = await context.newPage();
  try {
    await page.goto(PASTE_URL);
    const box = page.getByLabel('Pasted text');
    await box.focus();
    await page.keyboard.press('ControlOrMeta+V');
    return await box.inputValue();
  } finally {
    await page.close();
  }
}

/** Every request a page or worker of the context makes from now on. */
function requestLog(context: BrowserContext): string[] {
  const log: string[] = [];
  context.on('request', (request) => {
    log.push(request.url());
  });
  return log;
}

test.describe('spec 07 task 14: Copy fix prompt', () => {
  test('the row and the serious-and-critical buttons write the prompt to the clipboard', async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, {
        [REQUEST_URL]: { body: PAGE },
        [PASTE_URL]: { body: PASTE_PAGE },
      });
      await openTab(ext.context, TAB_URL);
      const panel: Page = await openPanel(ext, await tabIdOf(ext.worker, TAB_URL));
      await finished(panel);
      await expect(panel.locator('.panel-copy__note')).toHaveText(PROMPT_NOTE);
      const permission = await panel.evaluate(async () => {
        try {
          const name = 'clipboard-write' as PermissionName;
          return (await navigator.permissions.query({ name })).state;
        } catch (error) {
          return `query failed: ${String(error)}`;
        }
      });

      const read = await statusLog(panel);
      const requests = requestLog(ext.context);
      await rowFor(panel, '#item').getByRole('button', { name: COPY_ROW_LABEL }).click();
      await expect(panel.locator('.panel-copy__done')).toHaveText(
        'Copied the prompt for image-alt on #item.',
      );
      const requestsDuringCopy = [...requests];
      const row = await pasted(ext.context);

      await panel.getByRole('button', { name: COPY_SEVERE_LABEL }).click();
      await expect(panel.locator('.panel-copy__done').first()).toHaveText(
        'Copied the prompt for 2 serious and critical ghosts.',
      );
      const severe = await pasted(ext.context);
      const announced = await read();
      record('copy clipboard', {
        permission,
        announced,
        requestsDuringCopy,
        rowLines: row.split('\n').length,
        rowHead: row.split('\n').slice(0, 3),
        severeSections: severe.match(/^## \d+\. .*$/gm),
        tokens: [row, severe].map((t) => [t.includes(QUERY_TOKEN), t.includes(FRAGMENT_TOKEN)]),
      });

      expect(announced.filter((t) => t === COPIED_TEXT)).toHaveLength(2);
      expect(requestsDuringCopy).toEqual([]);
      expect(row.startsWith(`# Accessibility fix for \`${PATH}\``)).toBe(true);
      expect(row).toContain('- Selector: `#item`');
      expect(row).toContain('```html\n<img id="item" width="40" height="40">\n```');
      expect(row).toContain('https://dequeuniversity.com/rules/axe/');
      expect(row.endsWith(FIX_PROMPT_CLOSING)).toBe(true);
      expect(severe.match(/^## \d+\. /gm)).toHaveLength(2);
      expect(severe).toContain('`#buy`');
      for (const text of [row, severe]) {
        expect(text).not.toContain(QUERY_TOKEN);
        expect(text).not.toContain(FRAGMENT_TOKEN);
      }
      await expect(panel.getByRole('alert').filter({ hasText: COPY_FAILED_TEXT })).toHaveCount(0);
    } finally {
      await ext.context.close();
    }
  });

  test('a refused write shows the failure text and the prompt to copy by hand', async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [REQUEST_URL]: { body: PAGE } });
      // Only in the extension's pages: writeText refuses as a denied permission would.
      await ext.context.addInitScript(() => {
        if (location.protocol !== 'chrome-extension:') return;
        Object.defineProperty(Clipboard.prototype, 'writeText', {
          configurable: true,
          value: () =>
            Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError')),
        });
      });
      await openTab(ext.context, TAB_URL);
      const panel = await openPanel(ext, await tabIdOf(ext.worker, TAB_URL));
      await finished(panel);
      const read = await statusLog(panel);
      await rowFor(panel, '#item').getByRole('button', { name: COPY_ROW_LABEL }).click();
      const alert = panel.getByRole('alert').filter({ hasText: COPY_FAILED_TEXT });
      await expect(alert).toBeVisible();
      const box = panel.getByLabel(COPY_BY_HAND_LABEL);
      const text = await box.inputValue();
      record('copy refused', {
        alert: await alert.textContent(),
        readOnly: await box.evaluate((el) => (el as HTMLTextAreaElement).readOnly),
        promptHead: text.split('\n')[0],
        announced: await read(),
      });
      expect(await box.evaluate((el) => (el as HTMLTextAreaElement).readOnly)).toBe(true);
      expect(text.startsWith(`# Accessibility fix for \`${PATH}\``)).toBe(true);
      expect(text).not.toContain(QUERY_TOKEN);
      expect(await read()).not.toContain(COPIED_TEXT);
    } finally {
      await ext.context.close();
    }
  });
});
