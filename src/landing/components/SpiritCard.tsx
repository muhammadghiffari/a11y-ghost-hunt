import { Glyph } from '../../ui/glyphs/Glyph';
import type { SpeciesExample } from '../speciesExamples';
import { criterionText } from '../wcagNames';

export interface SpiritCardProps {
  /** The card's id, which the spirit buttons name in aria-controls. */
  id: string;
  example: SpeciesExample;
}

/**
 * The selected spirit's card: its glyph and name (never renamed), the WCAG criterion of its
 * example rule, the defect in plain words, the axe-core rules, the Haunted snippet, and either
 * the Banished snippet the real recipe wrote or the guidance the Ledger shows when there is no
 * automatic fix. Haunted and Banished differ by their labels and edges (dashed against solid),
 * never by color alone.
 */
export function SpiritCard({ id, example }: SpiritCardProps) {
  const { fix } = example;
  return (
    <article id={id} className="lp-spirit-card" aria-labelledby={`${id}-name`}>
      <p className="lp-eyebrow">Selected spirit</p>
      <h3 id={`${id}-name`} className="lp-spirit-card__name">
        <Glyph species={example.species} className="lp-spirit-card__glyph" />
        {example.species}
      </h3>
      <p className="lp-spirit-card__wcag">{criterionText(example.criterion)}</p>
      <p className="lp-spirit-card__defect">{example.defect}</p>
      <p className="lp-spirit-card__rules">
        <span className="visually-hidden">axe-core rules: </span>
        {example.rules.map((rule) => (
          <code key={rule} className="lp-chip">
            {rule}
          </code>
        ))}
      </p>
      <div className="lp-snippet lp-snippet--haunted">
        <p className="lp-snippet__label">Haunted</p>
        <pre className="lp-snippet__code">
          <code>{example.haunted}</code>
        </pre>
      </div>
      {fix.kind === 'recipe' ? (
        <div className="lp-snippet lp-snippet--banished">
          <p className="lp-snippet__label">
            Banished by the {fix.mode === 'auto' ? 'automatic' : 'assisted'} recipe
          </p>
          <pre className="lp-snippet__code">
            <code>{fix.banished}</code>
          </pre>
          <p className="lp-snippet__note">{fix.note}</p>
        </div>
      ) : (
        <div className="lp-snippet lp-snippet--manual">
          <p className="lp-snippet__label">No automatic fix. The Ledger explains:</p>
          {fix.axe !== undefined && <p className="lp-snippet__note">{fix.axe.help}.</p>}
          <p className="lp-snippet__note">{fix.how}</p>
          {fix.axe !== undefined && (
            <p className="lp-snippet__note">
              <a href={fix.axe.helpUrl}>axe-core’s rule page for {example.rules[0]}</a>
            </p>
          )}
        </div>
      )}
    </article>
  );
}
