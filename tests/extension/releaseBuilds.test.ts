// Feature: 07-browser-extension, Property 12
// Validates: Requirements 10.2, 10.4
// Example-based over real builds (design.md, Property 12): scripts/build-ext.mjs runs in a child
// process, as `npm run build:ext` and `npm run build:ext:e2e` do, into folders under
// node_modules/.cache/. The release check is the same function the build runs before it zips.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { checkReleaseBundle, type BundleFile } from '../../src/extension/release';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = join(ROOT, 'node_modules', '.cache', 'ext-property-12');

function build(name: string, e2e: boolean): string {
  const out = join(OUT, name);
  execFileSync(
    process.execPath,
    ['scripts/build-ext.mjs', ...(e2e ? ['--e2e'] : []), '--out', relative(ROOT, out)],
    { cwd: ROOT, stdio: 'pipe' },
  );
  return out;
}

function listFiles(dir: string, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((entry) =>
      entry.isDirectory()
        ? listFiles(join(dir, entry.name), `${prefix}${entry.name}/`)
        : [`${prefix}${entry.name}`],
    );
}

function bundle(dir: string): { manifest: unknown; files: BundleFile[] } {
  return {
    manifest: JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as unknown,
    files: listFiles(dir).map((path) => ({ path, text: readFileSync(join(dir, path), 'latin1') })),
  };
}

/** Entry names and contents of a zip without a comment (the central directory is the index). */
function unzip(zip: Buffer): Map<string, Buffer> {
  const end = zip.length - 22;
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const entries = new Map<string, Buffer>();
  for (let i = 0; i < count; i += 1) {
    const nameLength = zip.readUInt16LE(at + 28);
    const compressed = zip.readUInt32LE(at + 20);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    entries.set(name, inflateRawSync(zip.subarray(start, start + compressed)));
    at += 46 + nameLength;
  }
  return entries;
}

describe('Property 12: The release build carries no e2e hook', () => {
  let release = '';
  let releaseAgain = '';
  let e2e = '';

  beforeAll(() => {
    rmSync(OUT, { recursive: true, force: true });
    release = build('release', false);
    releaseAgain = build('release-again', false);
    e2e = build('e2e', true);
  }, 120_000);

  it('finds no problem in the release build', () => {
    const { manifest, files } = bundle(release);
    expect(checkReleaseBundle(manifest, files)).toEqual([]);
  });

  it('finds the host permission and the "(e2e)" name in the e2e build, so the check can fail', () => {
    const { manifest, files } = bundle(e2e);
    const problems = checkReleaseBundle(manifest, files);
    expect(problems).toContain('the manifest has host_permissions: ["http://127.0.0.1/*"]');
    expect(problems).toContain('the name is "A11y Ghost Hunt (e2e)"');
    expect(problems).toContain('manifest.json contains http://127.0.0.1/*');
  });

  it('gives the e2e build the same files as the release, byte for byte, except manifest.json', () => {
    expect(listFiles(e2e)).toEqual(listFiles(release));
    for (const path of listFiles(release).filter((p) => p !== 'manifest.json')) {
      const same = readFileSync(join(release, path)).equals(readFileSync(join(e2e, path)));
      expect({ path, same }).toEqual({ path, same: true });
    }
  });

  it('zips exactly the files of the release folder', () => {
    const entries = unzip(readFileSync(`${release}.zip`));
    expect([...entries.keys()]).toEqual(listFiles(release));
    for (const [path, data] of entries) {
      expect(data.equals(readFileSync(join(release, path)))).toBe(true);
    }
  });

  it('gives byte-identical zips for two builds of the same tree', () => {
    expect(readFileSync(`${releaseAgain}.zip`).equals(readFileSync(`${release}.zip`))).toBe(true);
  });

  it('writes no zip for the e2e build', () => {
    expect(() => readFileSync(`${e2e}.zip`)).toThrow();
  });

  it('ships content.js and background.js minified, with no development build in any script', () => {
    const scripts = listFiles(release).filter((path) => path.endsWith('.js'));
    expect(scripts).toEqual(expect.arrayContaining(['background.js', 'content.js']));
    for (const path of scripts) {
      const text = readFileSync(join(release, path), 'utf8');
      const found = {
        path,
        // esbuild writes "// src/..." and "// node_modules/..." module comments only when it
        // does not minify.
        moduleComments: /^\s*\/\/ (src|node_modules)\//m.test(text),
        nodeEnv: text.includes('process.env.NODE_ENV'),
        // Printed only by React's development builds.
        reactDevelopment: text.includes('Each child in a list should have a unique'),
      };
      expect(found).toEqual({
        path,
        moduleComments: false,
        nodeEnv: false,
        reactDevelopment: false,
      });
    }
  });
});
