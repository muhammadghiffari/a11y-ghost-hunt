import type { PanelTab } from '../state/usePanelTab';

/**
 * The Séance Table region of the side panel (spec 07 R4.3): the tool's markup pattern and
 * styles (`section.seance`, its heading), holding the live tab's controls. It never shows the
 * web app's intake controls, because a live page is audited at its own width. The Haunt button,
 * "Clear ghosts from the page" and the notices arrive with the audit (task 2.9).
 */
export function PanelSeance(props: { tab: PanelTab }) {
  const { tab } = props;
  return (
    <section className="seance" aria-labelledby="seance-heading">
      <h2 id="seance-heading">Séance Table</h2>
      {tab.status === 'invalid' && <p role="alert">Open Ghost Hunt from its toolbar button.</p>}
      {tab.status === 'ready' && tab.pageName !== null && (
        <p className="seance__page">
          Page: <span className="evidence">{tab.pageName}</span>
        </p>
      )}
    </section>
  );
}
