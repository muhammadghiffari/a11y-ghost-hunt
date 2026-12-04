// Spec 07 task 1.2: the release check and the deterministic zip (design.md, "Release check and
// build"). The zip is read back with a small reader written here and a CRC-32 table written
// here, so the test does not trust the code under test to check itself.
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { buildManifest } from '../../src/extension/manifest';
import {
  FORBIDDEN_BUNDLE_TEXT,
  FORBIDDEN_MANIFEST_KEYS,
  SCRIPT_BUILD_OPTIONS,
  ZIP_DOS_DATE,
  ZIP_DOS_TIME,
  checkReleaseBundle,
  zipFiles,
  type ZipEntry,
} from '../../src/extension/release';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function referenceCrc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC_TABLE[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

interface ReadEntry {
  name: string;
  madeBy: number;
  versionNeeded: number;
  flags: number;
  method: number;
  time: number;
  date: number;
  crc: number;
  size: number;
  mode: number;
  data: Buffer;
}

/** Reads a zip without a comment, checking that each local header agrees with the directory. */
function readZip(zip: Uint8Array): ReadEntry[] {
  const buf = Buffer.from(zip);
  const end = buf.length - 22;
  expect(buf.readUInt32LE(end)).toBe(0x06054b50);
  const count = buf.readUInt16LE(end + 10);
  expect(buf.readUInt16LE(end + 8)).toBe(count);
  const size = buf.readUInt32LE(end + 12);
  const start = buf.readUInt32LE(end + 16);
  expect(start + size).toBe(end);
  expect(buf.readUInt16LE(end + 20)).toBe(0);

  const entries: ReadEntry[] = [];
  let at = start;
  for (let i = 0; i < count; i += 1) {
    expect(buf.readUInt32LE(at)).toBe(0x02014b50);
    const nameLength = buf.readUInt16LE(at + 28);
    const extraLength = buf.readUInt16LE(at + 30);
    const commentLength = buf.readUInt16LE(at + 32);
    const compressed = buf.readUInt32LE(at + 20);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    const entry = {
      name,
      madeBy: buf.readUInt16LE(at + 4),
      versionNeeded: buf.readUInt16LE(at + 6),
      flags: buf.readUInt16LE(at + 8),
      method: buf.readUInt16LE(at + 10),
      time: buf.readUInt16LE(at + 12),
      date: buf.readUInt16LE(at + 14),
      crc: buf.readUInt32LE(at + 16),
      size: buf.readUInt32LE(at + 24),
      mode: buf.readUInt32LE(at + 38) >>> 16,
    };
    expect(extraLength).toBe(0);
    expect(commentLength).toBe(0);

    expect(buf.readUInt32LE(local)).toBe(0x04034b50);
    expect(buf.readUInt16LE(local + 4)).toBe(entry.versionNeeded);
    expect(buf.readUInt16LE(local + 6)).toBe(entry.flags);
    expect(buf.readUInt16LE(local + 8)).toBe(entry.method);
    expect(buf.readUInt16LE(local + 10)).toBe(entry.time);
    expect(buf.readUInt16LE(local + 12)).toBe(entry.date);
    expect(buf.readUInt32LE(local + 14)).toBe(entry.crc);
    expect(buf.readUInt32LE(local + 18)).toBe(compressed);
    expect(buf.readUInt32LE(local + 22)).toBe(entry.size);
    expect(buf.readUInt16LE(local + 26)).toBe(nameLength);
    expect(buf.subarray(local + 30, local + 30 + nameLength).toString('utf8')).toBe(name);
    const localExtra = buf.readUInt16LE(local + 28);
    const dataStart = local + 30 + nameLength + localExtra;
    entries.push({ ...entry, data: buf.subarray(dataStart, dataStart + compressed) });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

const text = (s: string): Uint8Array => new TextEncoder().encode(s);

const FILES: ZipEntry[] = [
  { path: 'panel.html', data: text('<!doctype html><title>Panel</title>\n') },
  { path: 'assets/panel-abc.js', data: text('console.log("panel");\n'.repeat(50)) },
  { path: 'LICENSE', data: text('MIT License\n') },
  { path: 'empty.txt', data: new Uint8Array(0) },
  { path: 'fonts/ünïcode.woff2', data: Uint8Array.from({ length: 300 }, (_, i) => (i * 37) % 256) },
];

function zipped(entries: readonly ZipEntry[]): Uint8Array {
  const result = zipFiles(entries);
  if (!result.ok) throw new Error(`zipFiles failed: ${JSON.stringify(result.error)}`);
  return result.value;
}

describe('zipFiles', () => {
  it('has a reference CRC-32 that gives the standard check value', () => {
    expect(referenceCrc32(text('123456789'))).toBe(0xcbf43926);
  });

  it('writes every file once, sorted by path, with its bytes, CRC-32 and the fixed timestamp', () => {
    const entries = readZip(zipped(FILES));
    const byName = new Map(FILES.map((f) => [f.path, f.data]));
    expect(entries.map((e) => e.name)).toEqual([
      'LICENSE',
      'assets/panel-abc.js',
      'empty.txt',
      'fonts/ünïcode.woff2',
      'panel.html',
    ]);
    for (const entry of entries) {
      const original = byName.get(entry.name);
      if (original === undefined) throw new Error(`unexpected entry ${entry.name}`);
      expect(entry.method).toBe(8);
      expect(Buffer.from(inflateRawSync(entry.data)).equals(Buffer.from(original))).toBe(true);
      expect(entry.size).toBe(original.length);
      expect(entry.crc).toBe(referenceCrc32(original));
      expect(entry.time).toBe(ZIP_DOS_TIME);
      expect(entry.date).toBe(ZIP_DOS_DATE);
      expect(entry.flags & 0x0800).toBe(0x0800); // names are UTF-8
      expect(entry.versionNeeded).toBe(20);
      expect(entry.madeBy >> 8).toBe(3); // Unix, so the mode below means something
      expect(entry.mode).toBe(0o100644);
    }
  });

  it('stores 1980-01-01 00:00:00 as the timestamp', () => {
    expect(ZIP_DOS_TIME).toBe(0);
    expect({
      year: 1980 + (ZIP_DOS_DATE >> 9),
      month: (ZIP_DOS_DATE >> 5) & 0x0f,
      day: ZIP_DOS_DATE & 0x1f,
    }).toEqual({ year: 1980, month: 1, day: 1 });
  });

  it('gives the same bytes for the same files in any order', () => {
    const first = Buffer.from(zipped(FILES));
    expect(Buffer.from(zipped([...FILES].reverse())).equals(first)).toBe(true);
    const shuffled = [FILES[2], FILES[0], FILES[4], FILES[1], FILES[3]].filter(
      (f): f is ZipEntry => f !== undefined,
    );
    expect(Buffer.from(zipped(shuffled)).equals(first)).toBe(true);
    expect(Buffer.from(zipped(FILES)).equals(first)).toBe(true);
  });

  it('changes when a byte of a file changes', () => {
    const changed = FILES.map((f) =>
      f.path === 'LICENSE' ? { path: f.path, data: text('MIT License!\n') } : f,
    );
    expect(Buffer.from(zipped(changed)).equals(Buffer.from(zipped(FILES)))).toBe(false);
  });

  it('refuses an empty list, unsafe or malformed paths and duplicates', () => {
    const one = (path: string): ZipEntry[] => [{ path, data: text('x') }];
    expect(zipFiles([])).toEqual({ ok: false, error: { code: 'EMPTY' } });
    for (const path of [
      '',
      '/etc/passwd',
      'a\\b',
      'a//b',
      './a',
      'a/../b',
      '..',
      'a/',
      'tab\tname',
    ]) {
      expect(zipFiles(one(path))).toEqual({ ok: false, error: { code: 'BAD_PATH', path } });
    }
    expect(zipFiles([...one('a.txt'), ...one('b.txt'), ...one('a.txt')])).toEqual({
      ok: false,
      error: { code: 'DUPLICATE_PATH', path: 'a.txt' },
    });
  });
});

describe('checkReleaseBundle', () => {
  const clean = [
    { path: 'background.js', text: 'chrome.action.onClicked.addListener(() => {});' },
    { path: 'axe.min.js', text: 'var axe = { helpUrl: "https://dequeuniversity.com/rules" };' },
  ];

  it('finds nothing in the release manifest with ordinary files', () => {
    expect(checkReleaseBundle(buildManifest('release'), clean)).toEqual([]);
  });

  it('finds the host permission, the name and the URL in the e2e manifest', () => {
    const problems = checkReleaseBundle(buildManifest('e2e'), clean);
    expect(problems).toEqual([
      'the manifest has host_permissions: ["http://127.0.0.1/*"]',
      'the name is "A11y Ghost Hunt (e2e)"',
      'the manifest holds a URL at host_permissions[0]: http://127.0.0.1/*',
    ]);
  });

  it('finds every forbidden manifest key', () => {
    for (const key of FORBIDDEN_MANIFEST_KEYS) {
      const manifest = { ...buildManifest('release'), [key]: [] };
      expect(checkReleaseBundle(manifest, clean)).toEqual([`the manifest has ${key}: []`]);
    }
  });

  it('wants exactly activeTab, scripting and sidePanel', () => {
    const release = buildManifest('release');
    const wrong: unknown[] = [
      ['activeTab', 'scripting', 'sidePanel', 'storage'],
      ['activeTab', 'scripting'],
      ['activeTab', 'scripting', 'scripting'],
      ['activeTab', 'scripting', 'sidePanel', 'activeTab'],
      ['tabs', 'scripting', 'sidePanel'],
      'activeTab',
      undefined,
    ];
    for (const permissions of wrong) {
      const problems = checkReleaseBundle({ ...release, permissions }, clean);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(
        /^permissions must be exactly \["activeTab","scripting","sidePanel"\]/,
      );
    }
    // The order does not matter: it is a set.
    const reordered = { ...release, permissions: ['sidePanel', 'activeTab', 'scripting'] };
    expect(checkReleaseBundle(reordered, clean)).toEqual([]);
  });

  it('finds an e2e name, a missing name, and a URL anywhere in the manifest', () => {
    const release = buildManifest('release');
    expect(checkReleaseBundle({ ...release, name: 'Ghost Hunt (e2e) build' }, clean)).toEqual([
      'the name is "Ghost Hunt (e2e) build"',
    ]);
    const nameless: Record<string, unknown> = { ...release };
    delete nameless['name'];
    expect(checkReleaseBundle(nameless, clean)).toEqual(['the name is null']);
    expect(checkReleaseBundle({ ...release, homepage_url: 'https://example.com' }, clean)).toEqual([
      'the manifest holds a URL at homepage_url: https://example.com',
    ]);
    expect(
      checkReleaseBundle({ ...release, action: { default_title: 'See HTTP://x.example' } }, clean),
    ).toEqual(['the manifest holds a URL at action.default_title: See HTTP://x.example']);
    expect(checkReleaseBundle({ ...release, 'https://key.example': 1 }, clean)).toEqual([
      'the manifest holds a URL at https://key.example (key): https://key.example',
    ]);
  });

  it('finds the e2e host, the e2e flag and external messaging in any file', () => {
    for (const forbidden of FORBIDDEN_BUNDLE_TEXT) {
      const files = [
        ...clean,
        { path: 'assets/panel.js', text: `x(${JSON.stringify(forbidden)})` },
      ];
      expect(checkReleaseBundle(buildManifest('release'), files)).toEqual([
        `assets/panel.js contains ${forbidden}`,
      ]);
    }
  });

  it('refuses a manifest that is not a JSON object', () => {
    for (const manifest of [null, [], 'manifest', 3]) {
      expect(checkReleaseBundle(manifest, clean)).toEqual(['manifest.json is not a JSON object']);
    }
  });
});

// The options build-ext.mjs gives esbuild for background.js and content.js. Minifying must never
// hide a forbidden text from the release check, so the check stays able to fail on a real build.
const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** Printed only by React's development builds (react, react/jsx-runtime and react-dom 18.3.1). */
const REACT_DEV_MARKER = 'Each child in a list should have a unique';

/** Bundles `contents` the way build-ext.mjs bundles content.js. */
async function bundleScript(contents: string, define?: Record<string, string>): Promise<string> {
  const result = await build({
    ...SCRIPT_BUILD_OPTIONS,
    ...(define === undefined ? {} : { define }),
    stdin: { contents, resolveDir: ROOT, loader: 'ts', sourcefile: 'planted.ts' },
    format: 'iife',
    write: false,
    logLevel: 'silent',
  });
  return result.outputFiles[0]?.text ?? '';
}

describe('SCRIPT_BUILD_OPTIONS', () => {
  it('minify, and give process.env.NODE_ENV the value "production"', () => {
    expect(SCRIPT_BUILD_OPTIONS.minify).toBe(true);
    expect(SCRIPT_BUILD_OPTIONS.define).toEqual({ 'process.env.NODE_ENV': '"production"' });
  });

  it('leave every forbidden text in minified code, where the release check finds it', async () => {
    // Each forbidden text as real code would carry it: listeners for outside messaging, the e2e
    // host imported from manifest.ts into a bundled file, and an e2e flag the define missed.
    const planted = await bundleScript(`
      import { E2E_HOST_PERMISSION } from './src/extension/manifest';
      chrome.runtime.onMessageExternal.addListener(() => true);
      chrome.runtime.onConnectExternal.addListener((port) => { port.disconnect(); });
      void fetch(E2E_HOST_PERMISSION.replace('*', 'hook'));
      if ((globalThis as { __GHOST_HUNT_E2E__?: boolean }).__GHOST_HUNT_E2E__) console.log('hook');
    `);
    expect(planted.split('\n').length).toBeLessThanOrEqual(2); // minified: one line and an end
    expect(
      checkReleaseBundle(buildManifest('release'), [{ path: 'content.js', text: planted }]),
    ).toEqual(FORBIDDEN_BUNDLE_TEXT.map((text) => `content.js contains ${text}`));
  });

  it('bundle React as its production build', async () => {
    const code = `
      import { jsx } from 'react/jsx-runtime';
      import { createRoot } from 'react-dom/client';
      (globalThis as Record<string, unknown>)['keep'] = [jsx, createRoot];
    `;
    // Positive control: the marker is there when the development build is chosen.
    expect(await bundleScript(code, { 'process.env.NODE_ENV': '"development"' })).toContain(
      REACT_DEV_MARKER,
    );
    const production = await bundleScript(code);
    expect(production).not.toContain(REACT_DEV_MARKER);
    expect(production).not.toContain('process.env.NODE_ENV');
  }, 30_000);
});
