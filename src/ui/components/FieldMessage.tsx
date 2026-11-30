import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { ICON_PROPS } from '../iconProps';

/** An inline error. The control it belongs to points at `id` with `aria-describedby`. */
export function FieldMessage(props: { id: string; children: ReactNode }) {
  return (
    <p id={props.id} className="field-message">
      <CircleAlert {...ICON_PROPS} />
      <span>{props.children}</span>
    </p>
  );
}
