// The release check, the release zip and the scripts' build options (spec 07 design.md, "Release
// check and build"). scripts/build-ext.mjs runs the check and the zip on the built folder. Pure
// apart from node:zlib's deflate and checksum: no chrome.*, no DOM, no file system. Only the
// build (and its tests) import this file.
import { crc32, deflateRawSync } from 'node:zlib';
import type { Result } from '../core/types';
import { E2E_HOST_PERMISSION, E2E_NAME_SUFFIX, EXTENSION_PERMISSIONS } from './manifest';

/** One file of a built extension. Binary files are read as latin1, one character per byte. */
export interface BundleFile {
  path: string;
  text: string;
}

/** Manifest keys the release never has (07-R1.1, R6.1). */
export const FORBIDDEN_MANIFEST_KEYS = [
  'host_permissions',
  'optional_host_permissions',
  'optional_permissions',
  'content_scripts',
  'web_accessible_resources',
  'externally_connectable',
  'content_security_policy',
] as const;

/** Text no release file holds: the e2e host, the e2e build flag, and messaging from outside. */
export const FORBIDDEN_BUNDLE_TEXT = [
  E2E_HOST_PERMISSION,
  '__GHOST_HUNT_E2E__',
  'onMessageExternal',
  'onConnectExternal',
] as const;

/**
 * The esbuild options of background.js and content.js (07 design.md, build step 2), apart from
 * the entry, the format, the output file and `__GHOST_HUNT_E2E__`, which scripts/build-ext.mjs
 * adds. Both scripts are minified, and `process.env.NODE_ENV` is "production", so a bundled
 * React or any other package that checks it ships its production build. A unit test bundles
 * code holding every FORBIDDEN_BUNDLE_TEXT with these options, so minifying can never hide one
 * from checkReleaseBundle.
 */
export const SCRIPT_BUILD_OPTIONS = {
  bundle: true,
  minify: true,
  platform: 'browser',
  target: 'chrome116',
  charset: 'utf8',
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
} as const;

const URL_PATTERN = /https?:\/\//i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Every key and string value in the manifest, with where it is. */
function manifestText(value: unknown, at: string, out: Array<{ at: string; text: string }>): void {
  if (typeof value === 'string') {
    out.push({ at, text: value });
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => {
      manifestText(item, `${at}[${String(i)}]`, out);
    });
  } else if (isRecord(value)) {
    for (const [key, item] of Object.entries(value)) {
      const path = at === '' ? key : `${at}.${key}`;
      out.push({ at: `${path} (key)`, text: key });
      manifestText(item, path, out);
    }
  }
}

function hasExactPermissions(permissions: unknown): boolean {
  if (!Array.isArray(permissions)) return false;
  const allowed: readonly unknown[] = EXTENSION_PERMISSIONS;
  return (
    permissions.length === allowed.length &&
    new Set(permissions).size === permissions.length &&
    permissions.every((p) => allowed.includes(p))
  );
}

/**
 * Problems that make a built extension unfit for release, or [] when there are none: a
 * `permissions` set other than EXTENSION_PERMISSIONS, a forbidden manifest key, a name with
 * "(e2e)", any http(s) URL in the manifest, and any file holding the e2e host pattern, the e2e
 * build flag or an external messaging listener (Properties 1 and 12).
 */
export function checkReleaseBundle(manifest: unknown, files: readonly BundleFile[]): string[] {
  if (!isRecord(manifest)) return ['manifest.json is not a JSON object'];
  const problems: string[] = [];
  const permissions = manifest['permissions'];
  if (!hasExactPermissions(permissions)) {
    problems.push(
      `permissions must be exactly ${JSON.stringify(EXTENSION_PERMISSIONS)}, found ${JSON.stringify(permissions ?? null)}`,
    );
  }
  for (const key of FORBIDDEN_MANIFEST_KEYS) {
    if (Object.hasOwn(manifest, key)) {
      problems.push(`the manifest has ${key}: ${JSON.stringify(manifest[key])}`);
    }
  }
  const name = manifest['name'];
  if (typeof name !== 'string' || name.includes(E2E_NAME_SUFFIX.trim())) {
    problems.push(`the name is ${JSON.stringify(name ?? null)}`);
  }
  const text: Array<{ at: string; text: string }> = [];
  manifestText(manifest, '', text);
  for (const { at, text: value } of text) {
    if (URL_PATTERN.test(value)) problems.push(`the manifest holds a URL at ${at}: ${value}`);
  }
  for (const file of files) {
    for (const forbidden of FORBIDDEN_BUNDLE_TEXT) {
      if (file.text.includes(forbidden)) problems.push(`${file.path} contains ${forbidden}`);
    }
  }
  return problems;
}

/** One file to put in the zip, by its path inside the extension folder. */
export interface ZipEntry {
  path: string;
  data: Uint8Array;
}

export type ZipError =
  | { code: 'EMPTY' }
  | { code: 'BAD_PATH'; path: string }
  | { code: 'DUPLICATE_PATH'; path: string }
  | { code: 'TOO_LARGE'; path: string };

/** 1980-01-01 00:00:00, the earliest MS-DOS date a zip can hold; every entry gets it. */
export const ZIP_DOS_TIME = 0;
export const ZIP_DOS_DATE = (0 << 9) | (1 << 5) | 1;

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;
const VERSION = 20; // 2.0, the first version with deflate
const MADE_BY_UNIX = (3 << 8) | VERSION;
const FLAG_UTF8 = 0x0800;
const METHOD_DEFLATE = 8;
const FILE_MODE = 0o100644; // a regular file, rw-r--r--
const MAX_32 = 0xffffffff;
const MAX_ENTRIES = 0xffff;

function validPath(path: string): boolean {
  if (path === '' || path.startsWith('/') || path.includes('\\')) return false;
  if ([...path].some((c) => c.charCodeAt(0) < 0x20 || c === '\u007f')) return false;
  return path.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

/**
 * A zip of `entries` that depends on nothing but their paths and bytes: entries sorted by path,
 * every timestamp ZIP_DOS_DATE and ZIP_DOS_TIME, deflate at level 9, no extra fields and no
 * comment. With the same Node.js version (and so the same zlib), the same files give the same
 * bytes. Paths are relative with "/" separators; no empty, "." or ".." part.
 */
export function zipFiles(entries: readonly ZipEntry[]): Result<Uint8Array, ZipError> {
  if (entries.length === 0) return { ok: false, error: { code: 'EMPTY' } };
  if (entries.length > MAX_ENTRIES) {
    return { ok: false, error: { code: 'TOO_LARGE', path: entries[MAX_ENTRIES]?.path ?? '' } };
  }
  for (const entry of entries) {
    if (!validPath(entry.path)) return { ok: false, error: { code: 'BAD_PATH', path: entry.path } };
  }
  const sorted = entries
    .map((entry) => ({ entry, name: Buffer.from(entry.path, 'utf8') }))
    .sort((a, b) => Buffer.compare(a.name, b.name));
  for (let i = 1; i < sorted.length; i += 1) {
    const here = sorted[i];
    const before = sorted[i - 1];
    if (here !== undefined && before !== undefined && here.name.equals(before.name)) {
      return { ok: false, error: { code: 'DUPLICATE_PATH', path: here.entry.path } };
    }
  }

  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const { entry, name } of sorted) {
    const data = Buffer.from(entry.data.buffer, entry.data.byteOffset, entry.data.byteLength);
    const packed = deflateRawSync(data, { level: 9 });
    const crc = crc32(data) >>> 0;
    if (data.length > MAX_32 || packed.length > MAX_32 || offset > MAX_32) {
      return { ok: false, error: { code: 'TOO_LARGE', path: entry.path } };
    }

    const local = Buffer.alloc(30);
    local.writeUInt32LE(LOCAL_SIGNATURE, 0);
    local.writeUInt16LE(VERSION, 4);
    local.writeUInt16LE(FLAG_UTF8, 6);
    local.writeUInt16LE(METHOD_DEFLATE, 8);
    local.writeUInt16LE(ZIP_DOS_TIME, 10);
    local.writeUInt16LE(ZIP_DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28); // no extra field
    locals.push(local, name, packed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(CENTRAL_SIGNATURE, 0);
    central.writeUInt16LE(MADE_BY_UNIX, 4);
    central.writeUInt16LE(VERSION, 6);
    central.writeUInt16LE(FLAG_UTF8, 8);
    central.writeUInt16LE(METHOD_DEFLATE, 10);
    central.writeUInt16LE(ZIP_DOS_TIME, 12);
    central.writeUInt16LE(ZIP_DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30); // no extra field
    central.writeUInt16LE(0, 32); // no comment
    central.writeUInt16LE(0, 34); // disk 0
    central.writeUInt16LE(0, 36); // no internal attributes
    central.writeUInt32LE((FILE_MODE << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);

    offset += local.length + name.length + packed.length;
  }

  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  if (offset > MAX_32 || centralSize > MAX_32) {
    return { ok: false, error: { code: 'TOO_LARGE', path: '' } };
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END_SIGNATURE, 0);
  end.writeUInt16LE(0, 4); // this disk
  end.writeUInt16LE(0, 6); // disk with the central directory
  end.writeUInt16LE(sorted.length, 8);
  end.writeUInt16LE(sorted.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20); // no comment
  return { ok: true, value: Buffer.concat([...locals, ...centrals, end]) };
}
