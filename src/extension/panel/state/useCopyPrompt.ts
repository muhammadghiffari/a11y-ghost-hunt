import { useCallback, useRef, useState } from 'react';
import { COPIED_TEXT } from './panelText';

// "Copy fix prompt" (spec 07 Requirement 16): writes a prompt to the clipboard from the click,
// announces "Copied" in the panel's status region, and keeps the outcome so the button that
// copied can show it. A refused write keeps the text, so the panel can show it for copying by
// hand. Nothing is stored and nothing is sent (07-R6.2): the clipboard is the only way out.

/** One copy: which button (`key`), for which audit, whether the clipboard took it, and what. */
export interface CopyOutcome {
  resultId: number;
  key: string;
  ok: boolean;
  /** The prompt, shown for copying by hand when the clipboard refused it. */
  text: string;
  /** What it was about, for the visible "Copied the prompt for ..." line. */
  subject: string;
}

export interface CopyPrompt {
  /** The last copy's outcome, if it was made by `key` for the audit `resultId`. */
  outcomeFor: (resultId: number, key: string) => CopyOutcome | null;
  /** Copies `text`; call it from the click, which the clipboard needs (U19). */
  copy: (resultId: number, key: string, text: string, subject: string) => void;
}

export interface UseCopyPromptOptions {
  announce: (text: string) => void;
  /** The clipboard write; tests pass a fake. Defaults to navigator.clipboard.writeText. */
  writeText?: ((text: string) => Promise<void>) | undefined;
}

function clipboardWrite(text: string): Promise<void> {
  // A missing clipboard (no secure context, no permission) is a refusal like any other.
  if (typeof navigator === 'undefined' || navigator.clipboard === undefined) {
    return Promise.reject(new Error('no clipboard'));
  }
  return navigator.clipboard.writeText(text);
}

export function useCopyPrompt(options: UseCopyPromptOptions): CopyPrompt {
  const [outcome, setOutcome] = useState<CopyOutcome | null>(null);
  // Only the latest copy's answer counts, if two writes overlap.
  const latest = useRef(0);
  const { announce } = options;
  const write = options.writeText ?? clipboardWrite;

  const copy = useCallback(
    (resultId: number, key: string, text: string, subject: string): void => {
      latest.current += 1;
      const mine = latest.current;
      const settle = (ok: boolean): void => {
        if (mine !== latest.current) return;
        setOutcome({ resultId, key, ok, text, subject });
        if (ok) announce(COPIED_TEXT);
      };
      // Called inside the click, so the write still has the click's user activation.
      let pending: Promise<void>;
      try {
        pending = write(text);
      } catch {
        pending = Promise.reject(new Error('the clipboard write threw'));
      }
      pending.then(
        () => {
          settle(true);
        },
        () => {
          settle(false);
        },
      );
    },
    [announce, write],
  );

  const outcomeFor = useCallback(
    (resultId: number, key: string): CopyOutcome | null =>
      outcome !== null && outcome.resultId === resultId && outcome.key === key ? outcome : null,
    [outcome],
  );

  return { outcomeFor, copy };
}
