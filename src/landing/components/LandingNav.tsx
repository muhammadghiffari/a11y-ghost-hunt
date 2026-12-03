import { NAV_LINKS } from '../copy';

/** The header's in-page links (the reference's top navigation), in page order. */
export function LandingNav() {
  return (
    <nav className="lp-nav" aria-label="On this page">
      <ul className="lp-nav__list">
        {NAV_LINKS.map((link) => (
          <li key={link.href}>
            <a className="lp-nav__link" href={link.href}>
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
