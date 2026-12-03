import { useId, useMemo, useState } from 'react';
import { Glyph } from '../../ui/glyphs/Glyph';
import { ASSISTED_TEXT_MAX } from '../../core/constants';
import { ALT_TRIAL_PICTURE, runAltTrial } from '../trials/altTrial';
import { wcagLine } from '../wcagNames';

/**
 * Trial (a): write the alt text and watch the Nameless ghost leave. Every keystroke goes through
 * the tool's own alt-text recipe and validator (spec 03 R3); the result below is the HTML the
 * recipe wrote, shown as text.
 */
export function AltTrial() {
  const id = useId();
  const [text, setText] = useState('');
  const [decorative, setDecorative] = useState(false);
  const parser = useMemo(() => new DOMParser(), []);
  const result = useMemo(
    () => runAltTrial(decorative ? { decorative: true } : { text }, parser),
    [decorative, text, parser],
  );
  const inputId = `${id}-alt`;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const status = result.banished
    ? decorative
      ? 'Banished: the image is marked decorative, so screen readers skip it.'
      : 'Banished: the image has a text alternative.'
    : 'Haunted: the image has no text alternative.';

  return (
    <article id="trial-alt" className="lp-trial" aria-labelledby={`${id}-title`}>
      <p className="lp-trial__number">Trial 1 · {wcagLine('1.1.1')}</p>
      <h3 id={`${id}-title`} className="lp-trial__title">
        Name the image
      </h3>
      <p className="lp-trial__lead">
        {ALT_TRIAL_PICTURE} Describe it as you would for someone who cannot see it.
      </p>
      <div className="lp-trial__body">
        <div className="lp-trial__stage lp-loaf" aria-hidden="true">
          <svg className="lp-loaf__art" viewBox="0 0 200 120" focusable="false">
            <rect className="lp-loaf__board" width="200" height="120" rx="8" />
            <ellipse className="lp-loaf__bread" cx="100" cy="66" rx="64" ry="30" />
            <path
              className="lp-loaf__cut"
              d="M62 58q10-10 20 0M90 52q10-10 20 0M118 58q10-10 20 0"
            />
          </svg>
          <span
            className={
              result.banished ? 'lp-trial__ghost lp-trial__ghost--gone' : 'lp-trial__ghost'
            }
          >
            <Glyph species="Nameless" />
          </span>
        </div>
        <div className="lp-trial__controls">
          <div className="field">
            <label className="field__label" htmlFor={inputId}>
              Alternative text
            </label>
            <input
              id={inputId}
              className="control control--text"
              type="text"
              value={text}
              disabled={decorative}
              aria-invalid={result.error === null ? undefined : true}
              aria-describedby={result.error === null ? helpId : `${helpId} ${errorId}`}
              onChange={(e) => {
                setText(e.target.value);
              }}
            />
            <p id={helpId} className="field__help">
              Up to {String(ASSISTED_TEXT_MAX)} characters. The tool never writes alt text for you.
            </p>
            {result.error !== null && (
              <p id={errorId} className="field-message">
                {result.error}
              </p>
            )}
          </div>
          <label className="check">
            <input
              className="check__box"
              type="checkbox"
              checked={decorative}
              onChange={(e) => {
                setDecorative(e.target.checked);
              }}
            />
            <span>Decorative image (an empty alt)</span>
          </label>
          <p
            className={
              result.banished ? 'lp-verdict lp-verdict--banished' : 'lp-verdict lp-verdict--haunted'
            }
            role="status"
          >
            {status}
          </p>
          <p className="lp-snippet__label">The image’s HTML after the recipe</p>
          <pre className="lp-snippet__code">
            <code>{result.html}</code>
          </pre>
          <p className="caption">
            In the tool, a re-audit with axe-core then checks that the ghost is gone.
          </p>
        </div>
      </div>
    </article>
  );
}
