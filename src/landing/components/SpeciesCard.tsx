import { Glyph } from '../../ui/glyphs/Glyph';
import type { SpeciesExample } from '../speciesExamples';

export interface SpeciesCardProps {
  example: SpeciesExample;
}

/**
 * One species: its glyph and name (never renamed), the defect in plain words, its axe-core rules,
 * the Haunted snippet and either the Banished snippet the real recipe wrote or the guidance the
 * Ledger shows when there is no automatic fix. Haunted and Banished are told apart by their
 * labels and their edge (dashed against solid), never by color alone.
 */
export function SpeciesCard({ example }: SpeciesCardProps) {
  const { fix } = example;
  return (
    <li className="lp-species">
      <h3 className="lp-species__name">
        <Glyph species={example.species} className="lp-species__glyph" />
        {example.species}
      </h3>
      <p className="lp-species__defect">{example.defect}</p>
      <p className="lp-species__rules">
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
          <p className="lp-snippet__note">{fix.how}</p>
        </div>
      )}
    </li>
  );
}
