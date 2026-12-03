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
 * the same number and label as visible text, and the change after an Exorcism as text. The
 * number is the display figure of the results, with the verdict word beneath it (design pass).
 * The fill grows from the previous level (or from 0) by transform only, and not at all under
 * reduced motion (ledger.css).
 */
export function HauntMeter(props: HauntMeterProps) {
  const { change } = props;
  const text = meterText(props.level);
  const level = Number(text.number);
  // levelSentence, "Haunting level 62 of 100: Haunted", cut into its parts so the number can be
  // the display figure and the label the verdict beneath it. The text content stays the
  // sentence, character for character (R4.2): the ": " is only hidden from view.
  const at = text.visible.indexOf(text.number);
  const lead = text.visible.slice(0, at);
  const rest = text.visible.slice(at + text.number.length);
  const labelAt = rest.lastIndexOf(text.label);
  const ofPart = labelAt < 0 ? rest : rest.slice(0, labelAt);
  const colon = ofPart.lastIndexOf(':');
  const scaleText = colon < 0 ? ofPart : ofPart.slice(0, colon);
  const separator = colon < 0 ? '' : ofPart.slice(colon);
  const verdict = labelAt < 0 ? '' : rest.slice(labelAt);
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
        <span className="haunt-meter__lead">{lead}</span>
        <span className="haunt-meter__figure">
          <span className="haunt-meter__number">{text.number}</span>
          <span className="haunt-meter__scale">{scaleText}</span>
        </span>
        {separator !== '' && <span className="visually-hidden">{separator}</span>}
        <span className="haunt-meter__verdict">{verdict}</span>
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
