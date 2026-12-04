// Spec 07 task 6.1: the side panel exports the Report of a live page. The tab's address has a
// query and a fragment; both downloads leave them out of the Report target (07-R5.2), the JSON
// file passes spec 01's parseReport and both carry the disclaimer (07-R5.3). The line
// "[export]" prints what was measured.
// Validates: Requirements 5.1, 5.2, 5.3 (spec 07)
import { expect, test } from '@playwright/test';
import { DISCLAIMER } from '../../../src/core/constants';
import { mdCell } from '../../../src/core/report';
import { REPORT_NOTE } from '../../../src/extension/panel/state/panelText';
import { reportFileName } from '../../../src/ui/state/download';
import { HOST_A, servePages } from './browser';
import {
  download,
  finished,
  ghostRows,
  html,
  launchE2E,
  openPanel,
  openTab,
  parsed,
  record,
  tabIdOf,
} from './panelSession';

const QUERY_TOKEN = 'qtoken7f3a';
const FRAGMENT_TOKEN = 'ftoken91c2';
const PATH = `${HOST_A}/shop/cart.html`;
/** What the tab shows: the path, a query with a token, and a fragment with another. */
const TAB_URL = `${PATH}?session=${QUERY_TOKEN}&step=2#${FRAGMENT_TOKEN}`;
/** What the browser asks the server for: no fragment. */
const REQUEST_URL = `${PATH}?session=${QUERY_TOKEN}&step=2`;
const PAGE = html(
  'Your cart',
  `<p>One image without a text alternative.</p><img id="item" width="40" height="40">`,
);

test.describe('spec 07 task 6.1: export from the side panel', () => {
  test('both downloads name the page by origin and path, without its query or fragment, and the JSON parses', async () => {
    const ext = await launchE2E();
    try {
      await servePages(ext.context, { [REQUEST_URL]: { body: PAGE } });
      const tab = await openTab(ext.context, TAB_URL);
      const panel = await openPanel(ext, await tabIdOf(ext.worker, TAB_URL));
      await finished(panel);
      const json = await download(panel, 'JSON');
      const markdown = await download(panel, 'Markdown');
      const report = parsed(json.text);
      const rows = await ghostRows(panel).count();
      record('export', {
        tabUrl: tab.url(),
        target: report.target,
        files: [json.name, markdown.name],
        counts: report.counts,
        rows,
        markdownHead: markdown.text.split('\n').slice(0, 4),
        tokensInJson: [json.text.includes(QUERY_TOKEN), json.text.includes(FRAGMENT_TOKEN)],
        tokensInMarkdown: [
          markdown.text.includes(QUERY_TOKEN),
          markdown.text.includes(FRAGMENT_TOKEN),
        ],
      });

      expect(tab.url()).toBe(TAB_URL);
      expect(report.target.name).toBe(PATH);
      expect(report.target.name).not.toMatch(/[?#]/);
      expect(report.target.width).toBe(await tab.evaluate(() => window.innerWidth));
      expect(report.counts.total).toBe(rows);
      expect(report.ghosts.map((g) => [g.ruleId, g.target])).toContainEqual([
        'image-alt',
        ['#item'],
      ]);
      expect(report.disclaimer).toBe(DISCLAIMER);
      // The file names come from the target name, so they carry neither token either.
      expect(json.name).toBe(reportFileName(PATH, 'json'));
      expect(markdown.name).toBe(reportFileName(PATH, 'md'));
      for (const text of [json.text, markdown.text, json.name, markdown.name]) {
        expect(text).not.toContain(QUERY_TOKEN);
        expect(text).not.toContain(FRAGMENT_TOKEN);
      }
      expect(markdown.text).toContain(`# A11y Ghost Hunt report: ${mdCell(PATH)}`);
      expect(markdown.text).toContain(mdCell(DISCLAIMER));
      await expect(panel.locator('.ledger__summary')).toContainText(REPORT_NOTE);
    } finally {
      await ext.context.close();
    }
  });
});
