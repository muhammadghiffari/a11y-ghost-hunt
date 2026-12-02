// Spec 04 R1.2 lists four links: Séance Table, Haunted Page, Ledger and Exorcism. Only the
// Séance Table exists so far, so the nav links to it and to its "Your own HTML" part. The other
// three are added with their sections (tasks 6, 7 and spec 03) so no link is ever broken.
const LINKS = [
  { href: '#seance-table', label: 'Séance Table' },
  { href: '#own-html', label: 'Your own HTML' },
] as const;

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
