import { DEMO_ACTION } from '../copy';
import type { ExtensionCopy } from '../extension';
import { CI_URL, CLONE_COMMAND, KIRO_USAGE_URL, REPO_URL, demoHref } from '../links';
import { CopyCommand } from './CopyCommand';
import { SectionHead } from './SectionHead';

export interface SourceSectionProps {
  copy: ExtensionCopy;
}

/**
 * Section 7, the reference's "clone and hunt locally" panel: the code, how to get it, how it is
 * checked, how Kiro was used, and the two actions once more. The CI link is text, not a badge image: an image from GitHub would be a request to
 * another origin (spec 06 R9.5), and the page does not claim a result it cannot show live.
 */
export function SourceSection({ copy }: SourceSectionProps) {
  const demoFirst = copy.heroPrimary === 'demo';
  return (
    <section id="source" className="lp-section lp-source-section" aria-labelledby="source-title">
      <SectionHead id="source-title" eyebrow="Open source, MIT" title="Open source">
        <p className="lp-lead">
          The demo, the CLI and the shared engine are MIT-licensed, with their specs and tests, in
          one repository.
        </p>
      </SectionHead>
      <div className="lp-source">
        <div className="lp-source__get">
          <h3 className="lp-subhead">Get the code</h3>
          <CopyCommand command={CLONE_COMMAND} what="the clone command" />
          <ul className="lp-links">
            <li>
              <a href={REPO_URL}>The repository on GitHub</a>
            </li>
            <li>
              <a className="lp-badge" href={CI_URL}>
                <span className="lp-badge__key">CI</span>
                <span className="lp-badge__value">
                  gate workflow, latest runs on GitHub Actions
                </span>
              </a>
            </li>
          </ul>
        </div>
        <div className="lp-source__kiro">
          <h3 className="lp-subhead">Built with Kiro</h3>
          <p>
            Specs, steering files and hooks in the repository drove the work, and property tests
            check the core. <a href={KIRO_USAGE_URL}>How Kiro was used</a>
          </p>
        </div>
      </div>
      <div className="lp-final">
        <p className="lp-final__line">Start with the demo, or follow the extension.</p>
        <div className="lp-actions">
          {demoFirst ? (
            <>
              <a className="button button--primary" href={demoHref()}>
                {DEMO_ACTION}
              </a>
              <a className="button" href="#install">
                {copy.heroAction}
              </a>
            </>
          ) : (
            <>
              <a className="button button--primary" href="#install">
                {copy.heroAction}
              </a>
              <a className="button" href={demoHref()}>
                {DEMO_ACTION}
              </a>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
