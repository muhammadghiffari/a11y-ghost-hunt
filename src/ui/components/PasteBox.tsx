import type { Ref } from 'react';
import { FieldMessage } from './FieldMessage';

export interface PasteBoxProps {
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  textareaRef: Ref<HTMLTextAreaElement>;
}

export const PASTE_ID = 'paste-input';
export const PASTE_HELP_ID = 'paste-help';
export const PASTE_ERROR_ID = 'paste-error';

export function PasteBox(props: PasteBoxProps) {
  const invalid = props.error !== null;
  return (
    <div className="field field--grow">
      <label className="field__label" htmlFor={PASTE_ID}>
        Paste your HTML
      </label>
      <p id={PASTE_HELP_ID} className="field__help">
        A whole page or a snippet, up to 512 KB. It never leaves your browser.
      </p>
      <textarea
        id={PASTE_ID}
        ref={props.textareaRef}
        className="control control--paste"
        rows={8}
        spellCheck={false}
        autoComplete="off"
        value={props.value}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? `${PASTE_HELP_ID} ${PASTE_ERROR_ID}` : PASTE_HELP_ID}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      />
      {invalid && <FieldMessage id={PASTE_ERROR_ID}>{props.error}</FieldMessage>}
    </div>
  );
}
