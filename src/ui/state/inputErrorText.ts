import type { InputError } from '../../core/sanitize';

/** The reason comes from `validateInput`; the next step is added here (spec 04 R9.3). */
export function inputErrorText(error: InputError): string {
  switch (error.code) {
    case 'EMPTY':
      return `${error.message} Paste some HTML, upload a file or pick a demo.`;
    case 'TOO_LARGE':
      return `${error.message} Paste a smaller page or one section of it.`;
    case 'NOT_HTML_FILE':
      return error.message;
  }
}
