import { contrastRatio, parseColor, toHex, type Rgb } from '../../core/color';
import { inlineDeclarationValue } from '../../exorcism/recipes/inlineStyle';
import type { Change } from '../../exorcism/types';
import { ratioText } from '../state/exorcismText';

export interface FixPreviewProps {
  changes: readonly Change[];
  /** The ghost's axe colors, for the contrast swatches and ratios. */
  contrast?: { fg: Rgb; bg: Rgb; target: number } | undefined;
}

/** The color a contrast Change writes, read from its own `after` value. */
function writtenColor(changes: readonly Change[]): { text: string; rgb: Rgb } | null {
  for (const change of changes) {
    if (change.kind !== 'attr' || change.name !== 'style' || change.after === null) continue;
    const text = inlineDeclarationValue(change.after, 'color');
    const rgb = text === null ? null : parseColor(text);
    if (text !== null && rgb?.ok === true) return { text, rgb: rgb.value };
  }
  return null;
}

/** A color sample. Decorative: the value is always written beside it as text. */
function swatch(rgb: Rgb) {
  return <span className="swatch" style={{ background: toHex(rgb) }} aria-hidden="true" />;
}

function shown(value: string | null, missing: string): string {
  return value === null ? missing : value === '' ? '(empty)' : value;
}

/**
 * Before/after preview of exactly the Changes an "Exorcise" would make (R7.5). For contrast it
 * also shows both colors as swatches with their values and both ratios; the "after" color is
 * read from the Change itself, so the swatch is the color that gets written.
 */
export function FixPreview(props: FixPreviewProps) {
  const { changes, contrast } = props;
  if (changes.length === 0) {
    return (
      <p className="fix-preview fix-preview--empty">
        Nothing to change: the page already has this fix.
      </p>
    );
  }
  const after = contrast === undefined ? null : writtenColor(changes);
  return (
    <div className="fix-preview">
      <p className="fix-preview__title">Preview: what Exorcise will change</p>
      <ul className="fix-preview__list">
        {changes.map((change, index) => (
          <li key={index} className="fix-preview__change">
            <span>
              {change.kind === 'attr' ? (
                <>
                  Attribute <code>{change.name}</code>
                </>
              ) : (
                <>Page title</>
              )}
            </span>
            <span className="fix-preview__value">
              <span className="fix-preview__label">Before</span>{' '}
              <code>{shown(change.before, '(not set)')}</code>
            </span>
            <span className="fix-preview__value">
              <span className="fix-preview__label">After</span>{' '}
              <code>{shown(change.after, '(removed)')}</code>
            </span>
          </li>
        ))}
      </ul>
      {contrast !== undefined && after !== null && (
        <dl className="fix-preview__contrast">
          <dt>Text color before</dt>
          <dd>
            {swatch(contrast.fg)}
            <code>{toHex(contrast.fg)}</code>, {ratioText(contrastRatio(contrast.fg, contrast.bg))}{' '}
            on {swatch(contrast.bg)}
            <code>{toHex(contrast.bg)}</code>
          </dd>
          <dt>Text color after</dt>
          <dd>
            {swatch(after.rgb)}
            <code>{after.text}</code>, {ratioText(contrastRatio(after.rgb, contrast.bg))} on{' '}
            {swatch(contrast.bg)}
            <code>{toHex(contrast.bg)}</code>
          </dd>
          <dt>Needed</dt>
          <dd>{ratioText(contrast.target)} or more</dd>
        </dl>
      )}
    </div>
  );
}
