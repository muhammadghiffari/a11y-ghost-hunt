import type { SanitizeReport } from '../../core/sanitize';

const REMOVED_LABELS: Record<keyof SanitizeReport['removed'], readonly [string, string]> = {
  script: ['script', 'scripts'],
  iframe: ['frame', 'frames'],
  object: ['object', 'objects'],
  embed: ['embed', 'embeds'],
  base: ['base tag', 'base tags'],
  noscript: ['noscript block', 'noscript blocks'],
  metaRefresh: ['meta refresh', 'meta refreshes'],
  link: ['link tag', 'link tags'],
  eventHandler: ['inline event handler', 'inline event handlers'],
  scriptUrl: ['script link', 'script links'],
  smilHref: ['animated link', 'animated links'],
};

/** What the Sanitizer did, as plain sentences (spec 01 R1.8, spec 04 R9.6). Never empty. */
export function noticeLines(report: SanitizeReport): string[] {
  const lines: string[] = [];
  const removed = (Object.keys(REMOVED_LABELS) as (keyof SanitizeReport['removed'])[])
    .filter((key) => report.removed[key] > 0)
    .map((key) => {
      const count = report.removed[key];
      const [one, many] = REMOVED_LABELS[key];
      return `${String(count)} ${count === 1 ? one : many}`;
    });
  if (removed.length > 0) {
    lines.push(`Removed before auditing, for safety: ${removed.join(', ')}.`);
  }
  if (report.externalResources > 0) {
    const n = report.externalResources;
    lines.push(
      `${String(n)} external ${n === 1 ? 'resource' : 'resources'} can't load here; results reflect the page without ${n === 1 ? 'it' : 'them'}.`,
    );
  }
  if (lines.length === 0) {
    lines.push('Nothing was removed and no external resources were found.');
  }
  return lines;
}
