// Builds the browser extension (spec 07 design.md, "Release check and build"). No new dependency:
// Vite builds the side panel, esbuild the service worker and the content script, node:zlib the zip.
//
//   node scripts/build-ext.mjs                release build: dist-ext/ and dist-ext.zip, written only
//                                             when the release check finds no problem
//   node scripts/build-ext.mjs --e2e          e2e build: node_modules/.cache/ext-e2e/, never zipped
//   ... --out node_modules/.cache/<name>      another output folder, for tests; a release build then
//                                             writes node_modules/.cache/<name>.zip
//
// The e2e build is the release build plus the test host's permission and " (e2e)" in its name
// (src/extension/manifest.ts). Every other file is the same, byte for byte (Property 12).
// background.js and content.js are minified production builds (SCRIPT_BUILD_OPTIONS in
// release.ts), and the build fails without src/extension/content/main.ts. Each build prints the
// raw and gzip sizes of the scripts, the panel's files and the zip.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build as esbuild } from 'esbuild';

// Before Vite loads: a production build (React's production bundle) whoever calls this script,
// Vitest included, which sets NODE_ENV=test.
process.env.NODE_ENV = 'production';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cache = join(root, 'node_modules', '.cache');
const rel = (path) => relative(root, path).split(sep).join('/');

function fail(message) {
  console.error(`build-ext: ${message}`);
  process.exit(1);
}

// ---- arguments ----
let e2e = false;
let outArg = null;
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--e2e') e2e = true;
  else if (argv[i] === '--out' && i + 1 < argv.length) outArg = argv[++i];
  else fail(`unknown argument ${JSON.stringify(argv[i])} (use --e2e and --out <dir>)`);
}
const out = resolve(root, outArg ?? (e2e ? 'node_modules/.cache/ext-e2e' : 'dist-ext'));
// The folder is emptied first, so only these places are allowed.
if (outArg !== null && !out.startsWith(cache + sep)) {
  fail(`--out must be a folder under node_modules/.cache/, got ${outArg}`);
}
const zipPath = e2e ? null : outArg === null ? join(root, 'dist-ext.zip') : `${out}.zip`;

// ---- the typed parts of the build: manifest.ts and release.ts, bundled for Node ----
const tools = await esbuild({
  stdin: {
    contents: "export * from './src/extension/manifest.ts';\nexport * from './src/extension/release.ts';\n",
    resolveDir: root,
    loader: 'ts',
    sourcefile: 'build-ext-tools.ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  write: false,
  logLevel: 'warning',
});
const { SCRIPT_BUILD_OPTIONS, buildManifest, checkReleaseBundle, zipFiles } = await import(
  `data:text/javascript;base64,${Buffer.from(tools.outputFiles[0].contents).toString('base64')}`
);

// content.js is required: an extension without it cannot audit, so there is nothing to ship.
const contentEntry = join(root, 'src', 'extension', 'content', 'main.ts');
if (!existsSync(contentEntry)) {
  fail(`${rel(contentEntry)} is missing, so there is no content.js to build (spec 07 task 2.6)`);
}

// ---- clean ----
rmSync(out, { recursive: true, force: true });
if (zipPath !== null) rmSync(zipPath, { force: true });
mkdirSync(out, { recursive: true });

// ---- 1. the side panel, with Vite ----
const panelRoot = join(root, 'src', 'extension', 'panel');
const { build: viteBuild } = await import('vite');
const panelOutput = await viteBuild({
  configFile: false,
  root: panelRoot,
  base: './',
  publicDir: false,
  envDir: false,
  logLevel: 'warn',
  build: {
    outDir: out,
    emptyOutDir: false,
    reportCompressedSize: false,
    modulePreload: { polyfill: false },
    rolldownOptions: { input: join(panelRoot, 'panel.html') },
  },
});

// ---- 2. the service worker and the content script, with esbuild ----
// SCRIPT_BUILD_OPTIONS (release.ts): minified, with process.env.NODE_ENV "production", so React's
// development build never ships. __GHOST_HUNT_E2E__ is 'true' only in the e2e build. No code
// reads it (spike S3: the host permission is enough), and the release check fails a file that
// still names it.
const scriptOptions = {
  ...SCRIPT_BUILD_OPTIONS,
  logLevel: 'warning',
  metafile: true,
  define: { ...SCRIPT_BUILD_OPTIONS.define, __GHOST_HUNT_E2E__: e2e ? 'true' : 'false' },
};
const scripts = [
  await esbuild({
    ...scriptOptions,
    entryPoints: [join(root, 'src', 'extension', 'background.ts')],
    outfile: join(out, 'background.js'),
    format: 'esm',
  }),
  await esbuild({
    ...scriptOptions,
    entryPoints: [contentEntry],
    outfile: join(out, 'content.js'),
    format: 'iife',
  }),
];

// ---- 3. axe-core, NOTICES.txt and LICENSE ----
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const axePkg = JSON.parse(readFileSync(join(root, 'node_modules', 'axe-core', 'package.json'), 'utf8'));
if (pkg.dependencies['axe-core'] !== axePkg.version) {
  fail(`node_modules has axe-core ${axePkg.version}, package.json pins ${pkg.dependencies['axe-core']}; run npm ci`);
}
copyFileSync(join(root, 'node_modules', 'axe-core', 'axe.min.js'), join(out, 'axe.min.js'));

// Third-party code and files the extension ships, with their licenses. A bundled package that is
// not listed here fails the build, so nothing ships without its notice.
const NOTICES = [
  {
    pkg: 'axe-core',
    license: 'MPL-2.0',
    use: 'axe.min.js, copied unchanged from the package',
    source: `https://github.com/dequelabs/axe-core/tree/v${axePkg.version}`,
    files: ['LICENSE', 'LICENSE-3RD-PARTY.txt'],
  },
  { pkg: '@fontsource/barlow-condensed', license: 'OFL-1.1', use: 'font files in assets/', files: ['LICENSE'] },
  { pkg: '@fontsource-variable/geist', license: 'OFL-1.1', use: 'a font file in assets/', files: ['LICENSE'] },
  { pkg: '@fontsource-variable/geist-mono', license: 'OFL-1.1', use: 'a font file in assets/', files: ['LICENSE'] },
  { pkg: 'lucide-react', license: 'ISC', use: 'icons in the side panel bundle', files: ['LICENSE'] },
  { pkg: 'react', license: 'MIT', use: 'the side panel bundle', files: ['LICENSE'] },
  { pkg: 'react-dom', license: 'MIT', use: 'the side panel bundle', files: ['LICENSE'] },
  { pkg: 'scheduler', license: 'MIT', use: 'the side panel bundle (a dependency of react-dom)', files: ['LICENSE'] },
  { pkg: 'zod', license: 'MIT', use: 'message and report schemas', files: ['LICENSE'] },
];

function packageOf(path) {
  const parts = path.split(/[\\/]/);
  const at = parts.lastIndexOf('node_modules');
  if (at < 0 || at + 1 >= parts.length) return null;
  const first = parts[at + 1];
  return first.startsWith('@') ? `${first}/${parts[at + 2]}` : first;
}

const shipped = new Set(['axe-core']);
for (const output of [panelOutput].flat()) {
  for (const item of output.output) {
    for (const id of item.type === 'chunk' ? item.moduleIds : (item.originalFileNames ?? [])) {
      const name = packageOf(id);
      if (name !== null) shipped.add(name);
    }
  }
}
for (const result of scripts) {
  for (const input of Object.keys(result.metafile.inputs)) {
    const name = packageOf(input);
    if (name !== null) shipped.add(name);
  }
}
const unlisted = [...shipped].filter((name) => !NOTICES.some((n) => n.pkg === name)).sort();
if (unlisted.length > 0) fail(`no notice for bundled package(s): ${unlisted.join(', ')} (add them to NOTICES)`);

const notices = NOTICES.filter((n) => shipped.has(n.pkg)).map((n) => {
  const version = JSON.parse(readFileSync(join(root, 'node_modules', n.pkg, 'package.json'), 'utf8')).version;
  const texts = n.files.map((file) => readFileSync(join(root, 'node_modules', n.pkg, file), 'utf8').trim());
  const head = [`${n.pkg} ${version} (${n.license})`, `Used for: ${n.use}`];
  if (n.source) head.push(`Source code: ${n.source}`);
  return [...head, '', ...texts].join('\n');
});
writeFileSync(
  join(out, 'NOTICES.txt'),
  [
    'A11y Ghost Hunt browser extension: third-party notices',
    '',
    'The extension is MIT-licensed (LICENSE). It includes the following third-party software and fonts.',
    ...notices.map((text) => `\n${'='.repeat(72)}\n${text}`),
    '',
  ].join('\n'),
);
copyFileSync(join(root, 'LICENSE'), join(out, 'LICENSE'));

// ---- 4. manifest.json ----
const manifest = buildManifest(e2e ? 'e2e' : 'release');
writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

// ---- 5. release only: the release check, then the deterministic zip ----
function listFiles(dir, prefix = '') {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((entry) =>
      entry.isDirectory()
        ? listFiles(join(dir, entry.name), `${prefix}${entry.name}/`)
        : [`${prefix}${entry.name}`],
    );
}
const files = listFiles(out);

// ---- sizes: the scripts, the panel's files and the zip, raw and gzip -9 (printed only) ----
const sizeRows = [
  'content.js',
  'background.js',
  'panel.html',
  ...files.filter((path) => path.startsWith('assets/')),
].map((path) => ({ name: path, data: readFileSync(join(out, path)) }));

function printSizes(rows) {
  const width = Math.max(...rows.map((row) => row.name.length));
  const lines = rows.map(({ name, data }) => {
    const raw = String(data.length).padStart(9);
    const gzip = String(gzipSync(data, { level: 9 }).length).padStart(9);
    return `  ${name.padEnd(width)} ${raw} ${gzip}`;
  });
  console.log([`build-ext: sizes in bytes (raw, gzip -9)`, ...lines].join('\n'));
}

if (zipPath === null) {
  printSizes(sizeRows);
  console.log(`build-ext: e2e build in ${rel(out)}/ (${files.length} files, not zipped)`);
} else {
  const problems = checkReleaseBundle(
    JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8')),
    files.map((path) => ({ path, text: readFileSync(join(out, path), 'latin1') })),
  );
  if (problems.length > 0) {
    fail(`the release check failed, so no zip was written:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }
  const zipped = zipFiles(files.map((path) => ({ path, data: readFileSync(join(out, path)) })));
  if (!zipped.ok) fail(`could not zip the build: ${JSON.stringify(zipped.error)}`);
  writeFileSync(zipPath, zipped.value);
  const sha256 = createHash('sha256').update(zipped.value).digest('hex');
  printSizes([...sizeRows, { name: rel(zipPath), data: Buffer.from(zipped.value) }]);
  console.log(
    `build-ext: release build in ${rel(out)}/ (${files.length} files); release check passed; ` +
      `${rel(zipPath)} is ${zipped.value.length} bytes, sha256 ${sha256}`,
  );
}
