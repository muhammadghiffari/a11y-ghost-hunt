import { useRef, useState, type FormEvent } from 'react';
import { DEFAULT_WIDTH } from '../../core/constants';
import { validateInput, type InputError } from '../../core/sanitize';
import { DEMOS, loadDemo as defaultLoadDemo, type DemoId } from '../state/demos';
import { inputErrorText } from '../state/inputErrorText';
import { DemoButtons } from './DemoButtons';
import { FileInput } from './FileInput';
import { FirstRun } from './FirstRun';
import { HauntButton } from './HauntButton';
import { Notices } from './Notices';
import { PasteBox } from './PasteBox';
import { WidthRadios } from './WidthRadios';

/** The report's target name for pasted text (a demo is `<id>.html`, an upload its file name). */
export const PASTED_NAME = 'pasted.html';

export interface SeanceTableProps {
  /**
   * Called only with input that passed `validateInput`, with the name the report gives the
   * page. Returns the reason the page cannot be audited (shown beside the paste box), or null
   * when the Haunt went ahead.
   */
  onHaunt: (source: string, width: number, name: string) => string | null;
  /** Notice sentences from the last Haunt; null before the first one. */
  notices: readonly string[] | null;
  /** Called when the viewport width radio changes, so the audit can follow it (spec 01 R2.6). */
  onWidthChange?: ((width: number) => void) | undefined;
  /** Replaceable for tests. The default reads the bundled demo pages. */
  loadDemo?: (id: DemoId) => string | null;
}

interface Errors {
  paste: string | null;
  file: string | null;
  demo: string | null;
}
const NO_ERRORS: Errors = { paste: null, file: null, demo: null };

export function SeanceTable(props: SeanceTableProps) {
  const loadDemo = props.loadDemo ?? defaultLoadDemo;
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [width, setWidth] = useState<number>(DEFAULT_WIDTH);
  const [errors, setErrors] = useState<Errors>(NO_ERRORS);
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  /** Shows the error beside the control it belongs to and moves focus there. */
  const fail = (error: InputError, origin: 'paste' | 'file'): void => {
    const field = error.code === 'NOT_HTML_FILE' ? 'file' : origin;
    setErrors({ ...NO_ERRORS, [field]: inputErrorText(error) });
    (field === 'file' ? fileRef : pasteRef).current?.focus();
  };

  const haunt = (source: string, name: string | undefined, targetName: string): void => {
    const result = validateInput(
      name === undefined ? { text: source } : { text: source, fileName: name },
    );
    if (!result.ok) {
      fail(result.error, name === undefined ? 'paste' : 'file');
      return;
    }
    setErrors(NO_ERRORS);
    const refusal = props.onHaunt(result.value, width, targetName);
    if (typeof refusal === 'string') {
      setErrors({ ...NO_ERRORS, paste: refusal });
      pasteRef.current?.focus();
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    haunt(text, fileName, fileName ?? PASTED_NAME);
  };

  const onDemo = (id: DemoId): void => {
    const source = loadDemo(id);
    if (source === null) {
      const name = DEMOS.find((demo) => demo.id === id)?.name ?? 'This';
      setErrors({
        ...NO_ERRORS,
        demo: `The ${name} demo is not part of this build. Paste some HTML or upload a file instead.`,
      });
      return;
    }
    haunt(source, undefined, `${id}.html`);
  };

  const onFile = (file: File | null): void => {
    if (file === null) {
      setFileName(undefined);
      setErrors(NO_ERRORS);
      return;
    }
    void file
      .text()
      .then((content) => {
        const result = validateInput({ text: content, fileName: file.name });
        if (!result.ok) {
          setFileName(undefined);
          fail(result.error, 'file');
          return;
        }
        setText(result.value);
        setFileName(file.name);
        setErrors(NO_ERRORS);
      })
      .catch(() => {
        setFileName(undefined);
        setErrors({
          ...NO_ERRORS,
          file: 'That file could not be read. Choose it again, or paste the HTML instead.',
        });
        fileRef.current?.focus();
      });
  };

  return (
    <section id="seance-table" className="panel seance" aria-labelledby="seance-heading">
      <h2 id="seance-heading">Séance Table</h2>
      {props.notices === null && (
        <FirstRun
          onStart={() => {
            onDemo('cursed-bakery');
          }}
        />
      )}
      <form className="seance__form" onSubmit={onSubmit} noValidate>
        <DemoButtons onDemo={onDemo} error={errors.demo} />
        <PasteBox
          value={text}
          error={errors.paste}
          textareaRef={pasteRef}
          onChange={(value) => {
            setText(value);
            setFileName(undefined); // edited text no longer comes from the chosen file
          }}
        />
        <FileInput onFile={onFile} error={errors.file} inputRef={fileRef} />
        <WidthRadios
          value={width}
          onChange={(next) => {
            setWidth(next);
            props.onWidthChange?.(next);
          }}
        />
        <div className="button-row">
          <HauntButton />
        </div>
      </form>
      {props.notices !== null && <Notices lines={props.notices} />}
    </section>
  );
}
