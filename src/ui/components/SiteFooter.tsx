const REPO_URL = 'https://github.com/muhammadghiffari/a11y-ghost-hunt';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>Pages are processed only in your browser; nothing is uploaded.</p>
      <ul className="site-footer__links">
        <li>
          <a href={REPO_URL}>Source on GitHub</a>
        </li>
        <li>
          <a href={`${REPO_URL}/blob/main/CREDITS.md`}>Credits and licenses</a>
        </li>
      </ul>
    </footer>
  );
}
