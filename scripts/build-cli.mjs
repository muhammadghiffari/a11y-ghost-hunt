// Bundles the CLI (cli/index.ts) into dist-cli/index.js, the file `bin` and `npm run cli` run.
// Packages stay external and resolve from node_modules; src/core and the rest are bundled.
// Optional first argument: another output file. It has to stay inside dist-cli/, because
// cli/audit.ts finds its sources relative to the bundle (../cli/browserEntry.ts).
import { build } from 'esbuild';

const outfile = process.argv[2] ?? 'dist-cli/index.js';
if (!/^dist-cli\/[\w.-]+\.js$/.test(outfile)) {
  console.error(`build-cli: the output must be dist-cli/<name>.js, got ${outfile}`);
  process.exit(2);
}

await build({
  entryPoints: ['cli/index.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  banner: { js: '#!/usr/bin/env node' },
  legalComments: 'none',
  logLevel: 'warning',
});
