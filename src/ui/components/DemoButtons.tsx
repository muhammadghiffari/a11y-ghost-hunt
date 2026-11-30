import { DEMOS, type DemoId } from '../state/demos';
import { FieldMessage } from './FieldMessage';

export interface DemoButtonsProps {
  onDemo: (id: DemoId) => void;
  error: string | null;
}

export const DEMO_ERROR_ID = 'demo-error';

export function DemoButtons(props: DemoButtonsProps) {
  return (
    <fieldset className="field" aria-describedby={props.error === null ? undefined : DEMO_ERROR_ID}>
      <legend className="field__label">Try a demo page</legend>
      <div className="button-row">
        {DEMOS.map((demo) => (
          <button
            key={demo.id}
            type="button"
            className="button"
            onClick={() => {
              props.onDemo(demo.id);
            }}
          >
            {demo.name}
          </button>
        ))}
      </div>
      {props.error !== null && <FieldMessage id={DEMO_ERROR_ID}>{props.error}</FieldMessage>}
    </fieldset>
  );
}
