import { FileUp } from 'lucide-react';
import { useState, type ChangeEvent, type DragEvent, type Ref } from 'react';
import { ALLOWED_FILE_EXTENSIONS } from '../../core/constants';
import { ICON_PROPS } from '../iconProps';
import { FieldMessage } from './FieldMessage';

export interface FileInputProps {
  onFile: (file: File | null) => void;
  error: string | null;
  inputRef: Ref<HTMLInputElement>;
  /** Name of the file whose text is in the paste box, if any. */
  loadedName: string | undefined;
}

export const FILE_ID = 'file-input';
export const FILE_HELP_ID = 'file-help';
export const FILE_ERROR_ID = 'file-error';
export const FILE_STATUS_ID = 'file-status';

function hasFiles(event: DragEvent<HTMLElement>): boolean {
  return [...event.dataTransfer.types].includes('Files');
}

/**
 * A drop zone for pointer users around a real file input for everyone else. The input is
 * visually hidden but stays focusable and named by its label, which shows the focus ring.
 * Dropped and chosen files go through the same `onFile` path, so validation is identical.
 */
export function FileInput(props: FileInputProps) {
  const [over, setOver] = useState(false);
  const invalid = props.error !== null;
  const describedBy = [
    FILE_HELP_ID,
    ...(props.loadedName === undefined ? [] : [FILE_STATUS_ID]),
    ...(invalid ? [FILE_ERROR_ID] : []),
  ].join(' ');

  const onDragOver = (event: DragEvent<HTMLDivElement>): void => {
    if (!hasFiles(event)) return;
    event.preventDefault(); // allows the drop
    event.dataTransfer.dropEffect = 'copy';
    setOver(true);
  };

  const onDragLeave = (event: DragEvent<HTMLDivElement>): void => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setOver(false);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault(); // the browser would otherwise open the file and leave the app
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file !== undefined) props.onFile(file);
  };

  const className = ['dropzone', over && 'dropzone--over', invalid && 'dropzone--invalid']
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={className}
      onDragEnter={onDragOver}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <FileUp {...ICON_PROPS} size={28} className="dropzone__icon" />
      <p className="dropzone__title">
        {over ? 'Release to load the file' : 'Drop an HTML file here'}
      </p>
      <p id={FILE_HELP_ID} className="dropzone__help">
        .html or .htm files only.
      </p>
      <input
        id={FILE_ID}
        ref={props.inputRef}
        type="file"
        className="visually-hidden dropzone__input"
        accept={ALLOWED_FILE_EXTENSIONS.join(',')}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          props.onFile(event.target.files?.[0] ?? null);
        }}
      />
      <label className="button dropzone__choose" htmlFor={FILE_ID}>
        Or choose an HTML file
      </label>
      {props.loadedName !== undefined && (
        <p id={FILE_STATUS_ID} className="dropzone__status">
          Loaded {props.loadedName} into the paste box.
        </p>
      )}
      {invalid && <FieldMessage id={FILE_ERROR_ID}>{props.error}</FieldMessage>}
    </div>
  );
}
