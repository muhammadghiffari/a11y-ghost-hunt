import { FOOTER_PRIVACY } from '../copy';
import { CREDITS_URL, DOCS_URL, LICENSE_URL, README_URL, REPO_URL } from '../links';

/**
 * Spec 06 R6: the privacy sentence and the project links. The same markup is static in
 * index.html, so it is there without JavaScript too.
 */
export function LandingFooter() {
  return (
    <footer className="lp-footer">
      <p className="lp-footer__privacy">{FOOTER_PRIVACY}</p>
      <nav className="lp-footer__nav" aria-label="Project">
        <ul className="lp-footer__links">
          <li>
            <a href={REPO_URL}>Source code</a>
          </li>
          <li>
            <a href={README_URL}>About the project</a>
          </li>
          <li>
            <a href={DOCS_URL}>Documentation</a>
          </li>
          <li>
            <a href={CREDITS_URL}>
              Credits and licenses: fonts (SIL OFL), icons (ISC), axe-core (MPL 2.0)
            </a>
          </li>
          <li>
            <a href={LICENSE_URL}>Code license (MIT)</a>
          </li>
        </ul>
      </nav>
    </footer>
  );
}
