// @vitest-environment jsdom
// The Sanitizer needs a DOMParser, so this file runs in jsdom.
import { describe, expect, it } from 'vitest';
import { sanitizeHtml } from '../../src/core/sanitize';
import { noticeLines } from '../../src/ui/state/noticeText';

describe('noticeLines', () => {
  it('says so when nothing was removed', () => {
    const { report } = sanitizeHtml('<p>hi</p>', new DOMParser());
    expect(noticeLines(report)).toEqual([
      'Nothing was removed and no external resources were found.',
    ]);
  });

  it('counts removals and external resources in plain sentences', () => {
    const html =
      '<script>1</script><script>2</script><p onclick="x()">a</p><img src="https://example.test/a.png"><img src="https://example.test/b.png">';
    const { report } = sanitizeHtml(html, new DOMParser());
    const lines = noticeLines(report);
    expect(lines[0]).toBe(
      'Removed before auditing, for safety: 2 scripts, 1 inline event handler.',
    );
    expect(lines[1]).toBe(
      "2 external resources can't load here; results reflect the page without them.",
    );
  });
});
