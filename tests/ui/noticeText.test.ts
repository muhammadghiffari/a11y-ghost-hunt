// @vitest-environment jsdom
// The Sanitizer needs a DOMParser, so this file runs in jsdom.
import { describe, expect, it } from 'vitest';
import { noticeLines } from '../../src/ui/state/noticeText';
import { sanitizedOrThrow } from '../sanitizeHelpers';

describe('noticeLines', () => {
  it('says so when nothing was removed', () => {
    const { report } = sanitizedOrThrow('<p>hi</p>', new DOMParser());
    expect(noticeLines(report)).toEqual([
      'Nothing was removed and no external resources were found.',
    ]);
  });

  it('counts removals and external resources in plain sentences', () => {
    const html =
      '<script>1</script><script>2</script><p onclick="x()">a</p><img src="https://example.test/a.png"><img src="https://example.test/b.png">';
    const { report } = sanitizedOrThrow(html, new DOMParser());
    const lines = noticeLines(report);
    expect(lines[0]).toBe(
      'Removed before auditing, for safety: 2 scripts, 1 inline event handler.',
    );
    expect(lines[1]).toBe(
      "2 external resources can't load here; results reflect the page without them.",
    );
  });

  it('counts removed link tags, singular and plural', () => {
    const one = sanitizedOrThrow(
      '<link rel="prefetch" href="/next.html"><p>hi</p>',
      new DOMParser(),
    );
    expect(noticeLines(one.report)[0]).toBe('Removed before auditing, for safety: 1 link tag.');

    const two = sanitizedOrThrow(
      '<link rel="prefetch" href="/a.html"><link rel="preload" href="/b.css"><p>hi</p>',
      new DOMParser(),
    );
    expect(noticeLines(two.report)[0]).toBe('Removed before auditing, for safety: 2 link tags.');
  });
});
