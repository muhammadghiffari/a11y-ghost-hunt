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

/**
 * The viewport width as one segmented control: a native radio group whose inputs cover their
 * segment, so the standard focus ring and the 44 px target belong to the input itself. The
 * checked segment gets a ring, a raised surface and a bar under its label (never color alone).
 */
export function WidthRadios(props: WidthRadiosProps) {
  return (
    <fieldset className="field">
      <legend className="field__label">Viewport width</legend>
      <div className="segmented">
        {WIDTHS.map((width) => (
          <label key={width} className="segmented__option">
            <input
              type="radio"
              name="viewport-width"
              className="segmented__input"
              value={width}
              checked={props.value === width}
              onChange={() => {
                props.onChange(width);
              }}
            />
            <span className="segmented__name">{WIDTH_NAMES[width]}</span>
            <span className="segmented__px"> {width} px</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
