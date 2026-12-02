// Helpers for the tests that run the real CLI as a child process (spec 05 tasks 5.3 and 6).
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export interface CliRun {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Bundles the CLI into its own file under dist-cli/, so test files that run in parallel workers
 * never rewrite a bundle another worker is executing. Returns the absolute path of the bundle.
 */
export async function buildCli(name: string): Promise<string> {
  const outfile = `dist-cli/${name}.js`;
  await new Promise<void>((done, fail) => {
    execFile(
      process.execPath,
      ['scripts/build-cli.mjs', outfile],
      { cwd: ROOT },
      (error, _o, stderr) => {
        if (error) fail(new Error(`build-cli failed: ${stderr}`));
        else done();
      },
    );
  });
  return join(ROOT, outfile);
}

/**
 * Runs the bundle. `GITHUB_STEP_SUMMARY` is always set explicitly (empty unless given), so a test
 * run inside GitHub Actions never writes to the job summary of the pipeline that runs it.
 */
export function runCli(
  bundle: string,
  args: string[],
  options: { cwd: string; summary?: string },
): Promise<CliRun> {
  return new Promise((done) => {
    execFile(
      process.execPath,
      [bundle, ...args],
      {
        cwd: options.cwd,
        env: { ...process.env, GITHUB_STEP_SUMMARY: options.summary ?? '', GHOST_HUNT_DEBUG: '' },
        maxBuffer: 64 * 1024 * 1024,
        timeout: 120_000,
      },
      (error, stdout, stderr) => {
        const code = error === null ? 0 : typeof error.code === 'number' ? error.code : -1;
        done({ code, stdout, stderr });
      },
    );
  });
}

/** A scratch folder with the given files, removed by `dispose`. */
export function scratch(files: Record<string, string> = {}): {
  dir: string;
  write: (name: string, text: string) => void;
  dispose: () => void;
} {
  const dir = mkdtempSync(join(tmpdir(), 'ghost-hunt-cli-'));
  const write = (name: string, text: string): void => {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  };
  for (const [name, text] of Object.entries(files)) write(name, text);
  return {
    dir,
    write,
    dispose: () => {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** A small page in a valid shell, so the only ghosts are the ones in `body`. */
export function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head>
<body><main><h1>${title}</h1>${body}</main></body>
</html>
`;
}

export const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
/** One critical ghost each: image-alt, button-name. */
export const IMG_NO_ALT = `<img src="${PIXEL}">`;
export const EMPTY_BUTTON = '<button type="button"></button>';
