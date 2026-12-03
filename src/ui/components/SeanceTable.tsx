import { ArrowDown } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { DEFAULT_WIDTH } from '../../core/constants';
import { validateInput, type InputError } from '../../core/sanitize';
import { ICON_PROPS } from '../iconProps';
import { DEMOS, loadDemo as defaultLoadDemo, type DemoId } from '../state/demos';
import { inputErrorText } from '../state/inputErrorText';
import { DemoButtons } from './DemoButtons';
import { FileInput } from './FileInput';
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
  /** True while the audit of the last Haunt runs; the button that started it shows it is busy. */
  busy?: boolean | undefined;
  /** Replaceable for tests. The default reads the bundled demo pages. */
  loadDemo?: (id: DemoId) => string | null;
}

/** Which control started the last Haunt: a demo card, or the Haunt button of "Your own HTML". */
export type HauntSource = DemoId | 'own';

interface Errors {
  paste: string | null;
  file: string | null;
  demo: string | null;
}
const NO_ERRORS: Errors = { paste: null, file: null, demo: null };

export const OWN_HTML_ID = 'own-html';

export function SeanceTable(props: SeanceTableProps) {
  const loadDemo = props.loadDemo ?? defaultLoadDemo;
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [width, setWidth] = useState<number>(DEFAULT_WIDTH);
  const [errors, setErrors] = useState<Errors>(NO_ERRORS);
  const [source, setSource] = useState<HauntSource | null>(null);
  const pending = props.busy === true ? source : null;
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // First run lasts until one Haunt has happened (spec 04 R9.1); the featured demo button is
  // the page's one primary action during it.
  const firstRun = props.notices === null;

  /** Shows the error beside the control it belongs to and moves focus there. */
  const fail = (error: InputError, origin: 'paste' | 'file'): void => {
    const field = error.code === 'NOT_HTML_FILE' ? 'file' : origin;
    setErrors({ ...NO_ERRORS, [field]: inputErrorText(error) });
    (field === 'file' ? fileRef : pasteRef).current?.focus();
  };

  const haunt = (
    html: string,
    name: string | undefined,
    targetName: string,
    from: HauntSource,
  ): void => {
    const result = validateInput(
      name === undefined ? { text: html } : { text: html, fileName: name },
    );
    if (!result.ok) {
      fail(result.error, name === undefined ? 'paste' : 'file');
      return;
    }
    setErrors(NO_ERRORS);
    setSource(from);
    const refusal = props.onHaunt(result.value, width, targetName);
    if (typeof refusal === 'string') {
      setErrors({ ...NO_ERRORS, paste: refusal });
      pasteRef.current?.focus();
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    haunt(text, fileName, fileName ?? PASTED_NAME, 'own');
  };

  const onDemo = (id: DemoId): void => {
    const source = loadDemo(id);
    // The demo pages are bundled; null means one could not be loaded, so say so plainly and
    // offer a next step (spec 04 R9.3).
    if (source === null) {
      const name = DEMOS.find((demo) => demo.id === id)?.name ?? 'This';
      setErrors({
        ...NO_ERRORS,
        demo: `The ${name} demo could not be loaded. Paste some HTML or upload a file instead.`,
      });
      return;
    }
    haunt(source, undefined, `${id}.html`, id);
  };

  /** One path for a chosen and a dropped file, so both are validated the same way. */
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
    <section id="seance-table" className="seance" aria-labelledby="seance-heading">
      <form className="seance__form" onSubmit={onSubmit} noValidate>
        <div className="seance__head">
          <div className="seance__intro">
            <h2 id="seance-heading">Séance Table</h2>
            <p className="seance__lead">Pick a haunted demo page, or bring your own HTML.</p>
          </div>
          <WidthRadios
            value={width}
            onChange={(next) => {
              setWidth(next);
              props.onWidthChange?.(next);
            }}
          />
        </div>
        <DemoButtons
          onDemo={onDemo}
          error={errors.demo}
          featured={firstRun ? 'cursed-bakery' : null}
          pending={pending === 'own' ? null : pending}
        />
        <p className="seance__own-link">
          <a href={`#${OWN_HTML_ID}`}>
            <ArrowDown {...ICON_PROPS} />
            <span>Or paste your own HTML</span>
          </a>
        </p>
        <section id={OWN_HTML_ID} className="own-html" aria-labelledby="own-html-heading">
          <h3 id="own-html-heading">Your own HTML</h3>
          <div className="own-html__grid">
            <PasteBox
              value={text}
              error={errors.paste}
              textareaRef={pasteRef}
              onChange={(value) => {
                setText(value);
                setFileName(undefined); // edited text no longer comes from the chosen file
              }}
            />
            <FileInput
              onFile={onFile}
              error={errors.file}
              inputRef={fileRef}
              loadedName={fileName}
            />
            <div className="own-html__actions">
              <HauntButton busy={pending === 'own'} />
            </div>
          </div>
        </section>
      </form>
      {props.notices !== null && <Notices lines={props.notices} />}
    </section>
  );
}
