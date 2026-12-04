/**
 * The longest report file name, in bytes: 255 is the limit of a file name on the common file
 * systems (ext4, APFS; NTFS counts 255 UTF-16 units). A name made here is ASCII only, so each
 * character is one byte and one UTF-16 unit.
 */
export const FILE_NAME_MAX_BYTES = 255;

/**
 * `cursed-bakery.html` becomes `cursed-bakery-report.json`. Characters that file systems dislike
 * become `-`; an empty result falls back to `page`. A long target (the extension names a page by
 * its origin and path) keeps its start, cut so the whole name has at most FILE_NAME_MAX_BYTES.
 */
export function reportFileName(targetName: string, extension: 'json' | 'md'): string {
  const suffix = `-report.${extension}`;
  return `${cutBase(fileBase(targetName), FILE_NAME_MAX_BYTES - suffix.length)}${suffix}`;
}

/**
 * The first `max` characters of a file base, without the `-` or `.` the cut may leave at its
 * end. A base never starts with either, so the cut keeps at least its first character.
 */
function cutBase(base: string, max: number): string {
  if (base.length <= max) return base;
  return base.slice(0, max).replace(/[-.]+$/, '');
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
