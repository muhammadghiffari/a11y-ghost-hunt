import type { CSSProperties } from 'react';
import { levelChangeText, meterText } from '../state/meterText';

export interface LevelChange {
  before: number;
  after: number;
}

export interface HauntMeterProps {
  level: number;
  /** The level before the last Exorcism move and after it, once its re-audit answered. */
  change: LevelChange | null;
}

/**
 * The Haunting Level (spec 04 R4): a `role="meter"` with its name, range, value and value text,
 * the same number and label as visible text, and the change after an Exorcism as text. The fill
 * grows from the previous level (or from 0) by transform only, and not at all under reduced
 * motion (ledger.css).
 */
export function HauntMeter(props: HauntMeterProps) {
  const { change } = props;
  const text = meterText(props.level);
  const level = Number(text.number);
  const at = text.visible.indexOf(text.number);
  const from = change === null ? 0 : Number(meterText(change.before).number);
  // The levels as fractions for the fill's scaleX. Like the marker positions, these computed
  // values are the only inline styles (spec 04 design, "Styles").
  const fill: CSSProperties & Record<'--meter-level' | '--meter-from', string> = {
    '--meter-level': String(level / 100),
    '--meter-from': String(from / 100),
  };
  return (
    <div className="haunt-meter">
      <p className="haunt-meter__text">
        {text.visible.slice(0, at)}
        <span className="haunt-meter__number">{text.number}</span>
        {text.visible.slice(at + text.number.length)}
      </p>
      <div
        className="haunt-meter__track"
        role="meter"
        aria-label="Haunting Level"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={level}
        aria-valuetext={text.valueText}
      >
        <span className="haunt-meter__fill" style={fill} />
      </div>
      {change !== null && (
        <p className="haunt-meter__change">
          <span className="haunt-meter__change-label">After the last change:</span>{' '}
          <span className="haunt-meter__change-value">
            {levelChangeText(change.before, change.after)}
          </span>
        </p>
      )}
    </div>
  );
}
