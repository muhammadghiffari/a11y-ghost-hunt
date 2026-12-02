/**
 * `cursed-bakery.html` becomes `cursed-bakery-report.json`. Characters that file systems dislike
 * become `-`; an empty result falls back to `page`.
 */
export function reportFileName(targetName: string, extension: 'json' | 'md'): string {
  return `${fileBase(targetName)}-report.${extension}`;
}

/** `cursed-bakery.html` becomes `cursed-bakery-exorcised.html` (spec 03 R7.3). */
export function exorcisedFileName(targetName: string): string {
  return `${fileBase(targetName)}-exorcised.html`;
}

function fileBase(targetName: string): string {
  const base = targetName
    .replace(/\.html?$/i, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|-+$/g, '');
  return base === '' ? 'page' : base;
}

/** Saves text as a file, created in the browser from a Blob; nothing is uploaded (spec 04 R10.3). */
export function downloadText(fileName: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoked on the next task: the download has started by then.
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}
