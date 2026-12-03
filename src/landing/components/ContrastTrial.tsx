import { useId, useState, type CSSProperties } from 'react';
import { Glyph } from '../../ui/glyphs/Glyph';
import {
  TRIAL_BACKGROUND,
  TRIAL_START_LIGHTNESS,
  TRIAL_STEP,
  TRIAL_TARGET,
  criterion,
  exorcisedLightness,
  readContrast,
} from '../trials/contrastTrial';
import { wcagLine } from '../wcagNames';

/**
 * Trial (c): move the lightness of a line of text and watch the ratio cross 4.5:1. The ratio is
 * the tool's own WCAG 2.x formula; "Exorcise" asks the tool's contrast fix for the nearest
 * readable lightness. The verdict changes only when the ratio crosses the line, so the live
 * region speaks only then; the slider's own value text carries the ratio at every step.
 */
export function ContrastTrial() {
  const id = useId();
  const [lightness, setLightness] = useState(TRIAL_START_LIGHTNESS);
  const reading = readContrast(lightness);
  const wcag = criterion();
  const target = String(TRIAL_TARGET);
  const valueText = `Lightness ${String(lightness)} percent: contrast ${reading.shown} to 1, ${
    reading.passes ? 'passes' : 'fails'
  } ${target} to 1`;
  // Computed colors of the sample, like the marker positions: demo content, not brand tokens.
  const sample = {
    '--trial-fg': reading.color,
    '--trial-bg': TRIAL_BACKGROUND,
  } as CSSProperties;

  return (
    <article id="trial-contrast" className="lp-trial" aria-labelledby={`${id}-title`}>
      <p className="lp-trial__number">Trial 3 · {wcagLine(wcag)}</p>
      <h3 id={`${id}-title`} className="lp-trial__title">
        Find the line
      </h3>
      <p className="lp-trial__lead">
        Lighten the Cursed Bakery’s note until it fades. WCAG {wcag} asks for {target}:1 for text
        this size.
      </p>
      <div className="lp-trial__body">
        <div className="lp-trial__stage lp-contrast" style={sample}>
          <p className="lp-contrast__sample">Fog days may change our hours.</p>
          <span
            className={reading.passes ? 'lp-trial__ghost lp-trial__ghost--gone' : 'lp-trial__ghost'}
            aria-hidden="true"
          >
            <Glyph species="Faded" />
          </span>
        </div>
        <div className="lp-trial__controls">
          <div className="field">
            <label className="field__label" htmlFor={`${id}-range`}>
              Text lightness
            </label>
            <input
              id={`${id}-range`}
              className="lp-range"
              type="range"
              min={0}
              max={100}
              step={TRIAL_STEP}
              value={lightness}
              aria-valuetext={valueText}
              onChange={(e) => {
                setLightness(Number(e.target.value));
              }}
            />
          </div>
          <p className="lp-ratio">
            <span className="lp-ratio__number">{reading.shown}:1</span>
            <span className="lp-ratio__color">
              text <code>{reading.color}</code> on <code>{TRIAL_BACKGROUND}</code>
            </span>
          </p>
          <p
            className={
              reading.passes ? 'lp-verdict lp-verdict--banished' : 'lp-verdict lp-verdict--haunted'
            }
            role="status"
          >
            {reading.passes
              ? `Readable: at least ${target}:1, the WCAG ${wcag} minimum for this text.`
              : `Haunted by a Faded ghost: below ${target}:1, the WCAG ${wcag} minimum.`}
          </p>
          <button
            type="button"
            className="button button--primary"
            aria-disabled={reading.passes ? true : undefined}
            onClick={() => {
              if (reading.passes) return;
              const fixed = exorcisedLightness(lightness);
              if (fixed !== null) setLightness(fixed);
            }}
          >
            Exorcise: nearest readable lightness
          </button>
          <p className="caption">
            The ratio is shown rounded down, so it never reads {target} before it really is.
          </p>
        </div>
      </div>
    </article>
  );
}
