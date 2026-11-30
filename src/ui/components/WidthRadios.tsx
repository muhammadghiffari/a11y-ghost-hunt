import { WIDTHS } from '../../core/constants';

const WIDTH_NAMES: Record<(typeof WIDTHS)[number], string> = {
  375: 'Phone',
  768: 'Tablet',
  1280: 'Desktop',
};

export interface WidthRadiosProps {
  value: number;
  onChange: (width: number) => void;
}

export function WidthRadios(props: WidthRadiosProps) {
  return (
    <fieldset className="field">
      <legend className="field__label">Viewport width</legend>
      <div className="button-row">
        {WIDTHS.map((width) => (
          <label key={width} className="radio">
            <input
              type="radio"
              name="viewport-width"
              className="radio__input"
              value={width}
              checked={props.value === width}
              onChange={() => {
                props.onChange(width);
              }}
            />
            <span>
              {width} px <span className="caption">{WIDTH_NAMES[width]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
