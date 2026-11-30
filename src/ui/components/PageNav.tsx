// Spec 04 R1.2 lists four links. Only the Séance Table exists so far; the Haunted Page, Ledger
// and Exorcism links are added with their sections (tasks 6, 7 and spec 03) so no link is broken.
const LINKS = [{ href: '#seance-table', label: 'Séance Table' }] as const;

export function PageNav() {
  return (
    <nav className="page-nav" aria-label="On this page">
      <ul className="page-nav__list">
        {LINKS.map((link) => (
          <li key={link.href}>
            <a className="page-nav__link" href={link.href}>
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
