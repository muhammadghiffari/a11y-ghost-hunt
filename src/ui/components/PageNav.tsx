/** Which sections of the results exist right now; the Séance Table and Haunted Page always do. */
export interface PageSections {
  ledger: boolean;
  exorcism: boolean;
}

const LINKS = [
  { href: '#seance-table', label: 'Séance Table', when: () => true },
  { href: '#haunted-page', label: 'Haunted Page', when: () => true },
  { href: '#ledger', label: 'Ledger', when: (s: PageSections) => s.ledger },
  { href: '#exorcism', label: 'Exorcism', when: (s: PageSections) => s.exorcism },
] as const;

/**
 * The in-page links of spec 04 R1.2, in page order. A link is shown only while its section is on
 * the page (the Ledger after a finished audit, Exorcism once a page is being exorcised), so no
 * link ever points at nothing.
 */
export function PageNav(props: { sections: PageSections }) {
  return (
    <nav className="page-nav" aria-label="On this page">
      <ul className="page-nav__list">
        {LINKS.filter((link) => link.when(props.sections)).map((link) => (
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
