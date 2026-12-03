// Where the landing page links to. Every URL here is a link the visitor follows; the page itself
// never requests anything from another origin (spec 06 R9.5).

export const REPO_URL = 'https://github.com/muhammadghiffari/a11y-ghost-hunt';
export const RELEASES_URL = `${REPO_URL}/releases`;
export const CI_URL = `${REPO_URL}/actions/workflows/gate.yml`;
export const README_URL = `${REPO_URL}#readme`;
export const DOCS_URL = `${REPO_URL}/tree/main/docs`;
export const KIRO_USAGE_URL = `${REPO_URL}/blob/main/docs/KIRO_USAGE.md`;
export const CREDITS_URL = `${REPO_URL}/blob/main/CREDITS.md`;
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`;
export const CLONE_COMMAND = `git clone ${REPO_URL}.git`;

/** The tool (spec 06 R1.3): a plain link built from Vite's base, so it works under any VITE_BASE. */
export function demoHref(base: string = import.meta.env.BASE_URL): string {
  return `${base}app/`;
}
