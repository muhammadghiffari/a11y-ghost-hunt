import { WandSparkles } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import type { Change, InputSpec, UserInput } from '../../exorcism/types';
import { validateInput } from '../../exorcism/validate';
import { ICON_PROPS } from '../iconProps';
import { FieldMessage } from './FieldMessage';
import { FixPreview } from './FixPreview';

export interface AssistedFormProps {
  spec: InputSpec;
  /** The Changes this input would make, for the preview (R7.5). */
  preview: (input: UserInput) => Change[];
  /** Keeps the answer in the Exorcism state, so "Exorcise all ready fixes" can use it. */
  onInput: (input: UserInput | null) => void;
  /** Applies this one fix with the validated answer. */
  onExorcise: () => void;
  busy: boolean;
}

const HELP: Record<InputSpec['kind'], string> = {
  alt: 'Say what the image shows or does. Nothing is filled in for you.',
  lang: 'A language code such as en, fr or pt-BR.',
  title: 'A few words that name the page.',
  label: 'The words a screen reader should say for this control.',
};

/**
 * One assisted fix (R3.1 to R3.4): a labelled field, the "Decorative image" choice for images,
 * an inline error linked with aria-describedby after a failed Exorcise, and the preview of the
 * Changes once the answer is valid. Nothing is applied until the user presses Exorcise.
 */
export function AssistedForm(props: AssistedFormProps) {
  const { spec, preview, onInput, onExorcise, busy } = props;
  const id = useId();
  const inputId = `${id}-input`;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const [text, setText] = useState('');
  const [decorative, setDecorative] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const answer: UserInput = decorative ? { decorative: true } : { text };
  const result = validateInput(spec, answer);
  const error = attempted && !result.ok ? result.error : null;
  // The preview is the real apply on the current source, run for this answer only.
  const changes = result.ok ? preview(answer) : null;

  const update = (nextText: string, nextDecorative: boolean): void => {
    setText(nextText);
    setDecorative(nextDecorative);
    onInput(nextDecorative ? { decorative: true } : nextText === '' ? null : { text: nextText });
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (busy) return;
    setAttempted(true);
    if (!result.ok) {
      inputRef.current?.focus();
      return;
    }
    onExorcise();
  };

  const describedBy = error === null ? helpId : `${helpId} ${errorId}`;
  return (
    <form className="assisted" onSubmit={onSubmit} noValidate>
      <div className="field">
        <label className="field__label" htmlFor={inputId}>
          {spec.label}
        </label>
        <p id={helpId} className="field__help">
          {HELP[spec.kind]} Up to {spec.maxLength} characters.
        </p>
        <input
          id={inputId}
          ref={inputRef}
          type="text"
          className="control control--text"
          value={text}
          disabled={decorative}
          autoComplete="off"
          aria-invalid={error === null ? undefined : true}
          aria-describedby={describedBy}
          onChange={(event) => {
            update(event.target.value, decorative);
          }}
        />
        {error !== null && <FieldMessage id={errorId}>{error}</FieldMessage>}
      </div>
      {spec.allowDecorative && (
        <label className="check">
          <input
            type="checkbox"
            className="check__box"
            checked={decorative}
            onChange={(event) => {
              update(text, event.target.checked);
            }}
          />
          <span>Decorative image: it carries no meaning, so it gets alt=&quot;&quot;</span>
        </label>
      )}
      {changes !== null && <FixPreview changes={changes} />}
      <div className="button-row">
        <button type="submit" className="button" aria-disabled={busy ? true : undefined}>
          <WandSparkles {...ICON_PROPS} />
          <span>Exorcise</span>
        </button>
      </div>
    </form>
  );
}
