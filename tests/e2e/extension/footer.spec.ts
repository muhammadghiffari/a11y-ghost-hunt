// Spec 07 task 6.2, the panel's part: the side panel's one footer holds "Privacy and permissions"
// and "What Ghost Hunt can't do" (07-R4.2), each a heading and a disclosure that opens from the
// keyboard, with every line of PRIVACY_STATEMENT and LIMITS. The line "[footer]" prints what was
// measured.
// Validates: Requirements 4.2, 6.3, 6.4, 9.1 (spec 07)
import { expect, test } from '@playwright/test';
import { LIMITS } from '../../../src/extension/limitsText';
import { PERMISSIONS_INTRO, privacyLines } from '../../../src/extension/privacyText';
import { HOST_A, servePages } from './browser';
import { finished, html, launchE2E, openPanel, openTab, record, tabIdOf } from './panelSession';

const URL_FOOTER = `${HOST_A}/footer.html`;
const PAGE = html('Footer', '<p>A page with nothing to find.</p>');

test.describe('spec 07 task 6.2: the panel footer', () => {
  test('holds the privacy statement and the limits, each behind a heading and a disclosure', async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [URL_FOOTER]: { body: PAGE } });
      await openTab(ext.context, URL_FOOTER);
      const panel = await openPanel(ext, await tabIdOf(ext.worker, URL_FOOTER));
      await finished(panel);
      const footer = panel.getByRole('contentinfo');
      await expect(footer).toHaveCount(1);
      const headings = await footer.getByRole('heading', { level: 2 }).allInnerTexts();

      const privacy = footer.getByRole('region', { name: 'Privacy and permissions' });
      const limits = footer.getByRole('region', { name: "What Ghost Hunt can't do" });
      await expect(privacy.getByRole('listitem').first()).toBeHidden();
      // From the keyboard: focus the summary and press Enter.
      await privacy.getByText('Read the statement').focus();
      await panel.keyboard.press('Enter');
      await limits.getByText('Read the limits').focus();
      await panel.keyboard.press('Enter');
      const privacyItems = await privacy.getByRole('listitem').allInnerTexts();
      const limitItems = await limits.getByRole('listitem').allInnerTexts();
      record('footer', {
        headings,
        privacyItems: privacyItems.length,
        limitItems: limitItems.length,
      });

      expect(headings.map((h) => h.toLowerCase())).toEqual([
        'privacy and permissions',
        "what ghost hunt can't do",
      ]);
      await expect(privacy).toContainText(PERMISSIONS_INTRO);
      expect(privacyItems).toEqual(privacyLines());
      expect(limitItems).toEqual([...LIMITS]);
    } finally {
      await ext.context.close();
    }
  });
});
