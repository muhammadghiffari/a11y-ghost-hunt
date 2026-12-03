import { Check, Copy } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { ICON_PROPS } from '../../ui/iconProps';

export interface CopyCommandProps {
  command: string;
  /** What is being copied, for the button's name ("Copy the clone command"). */
  what: string;
}

type Outcome = 'idle' | 'copied' | 'failed';

const RESET_MS = 2000;

/**
 * A command with a copy button (modern-web-guidance, copy-button): the Async Clipboard API, one
 * status bubble that is both the visible feedback and the live region, the icon swaps on
 * success, the button is never disabled, and the message clears after two seconds.
 */
export function CopyCommand(props: CopyCommandProps) {
  const id = useId();
  const [outcome, setOutcome] = useState<Outcome>('idle');
  const [message, setMessage] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const repeat = useRef(false);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );

  const report = (ok: boolean): void => {
    window.clearTimeout(timer.current);
    // A repeated message gets a no-break space, so screen readers that skip an identical
    // message from the same region still read it.
    const text = ok ? 'Copied' : 'Copy failed. Select the command and copy it.';
    setMessage(repeat.current ? `${text}\u00a0` : text);
    repeat.current = !repeat.current;
    setOutcome(ok ? 'copied' : 'failed');
    timer.current = window.setTimeout(() => {
      setOutcome('idle');
      setMessage('');
    }, RESET_MS);
  };

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(props.command);
      report(true);
    } catch {
      report(false);
    }
  };

  return (
    <div className="lp-command">
      <pre className="lp-command__code" id={`${id}-command`}>
        <code>{props.command}</code>
      </pre>
      <div className="lp-command__actions">
        <button
          type="button"
          className="button lp-command__button"
          data-outcome={outcome}
          aria-describedby={`${id}-command`}
          onClick={() => {
            void copy();
          }}
        >
          {outcome === 'copied' ? <Check {...ICON_PROPS} /> : <Copy {...ICON_PROPS} />}
          <span>Copy {props.what}</span>
        </button>
        <span className="lp-command__status" role="status">
          {message}
        </span>
      </div>
    </div>
  );
}
