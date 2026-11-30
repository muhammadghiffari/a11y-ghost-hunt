import type { ChangeEvent, Ref } from 'react';
import { ALLOWED_FILE_EXTENSIONS } from '../../core/constants';
import { FieldMessage } from './FieldMessage';

export interface FileInputProps {
  onFile: (file: File | null) => void;
  error: string | null;
  inputRef: Ref<HTMLInputElement>;
}

export const FILE_ID = 'file-input';
export const FILE_HELP_ID = 'file-help';
export const FILE_ERROR_ID = 'file-error';

export function FileInput(props: FileInputProps) {
  const invalid = props.error !== null;
  return (
    <div className="field">
      <label className="field__label" htmlFor={FILE_ID}>
        Or upload an HTML file
      </label>
      <p id={FILE_HELP_ID} className="field__help">
        .html or .htm files only.
      </p>
      <input
        id={FILE_ID}
        ref={props.inputRef}
        type="file"
        className="control control--file"
        accept={ALLOWED_FILE_EXTENSIONS.join(',')}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? `${FILE_HELP_ID} ${FILE_ERROR_ID}` : FILE_HELP_ID}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          props.onFile(event.target.files?.[0] ?? null);
        }}
      />
      {invalid && <FieldMessage id={FILE_ERROR_ID}>{props.error}</FieldMessage>}
    </div>
  );
}
