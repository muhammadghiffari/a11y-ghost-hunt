import { Ghost } from 'lucide-react';
import { ICON_PROPS } from '../iconProps';
import { BusyMark } from './BusyMark';

/**
 * Haunts the pasted or uploaded HTML. While its audit runs, the ghost icon becomes a busy ring.
 * `disabled` marks it `aria-disabled`, so it keeps focus; the form that holds it ignores the
 * submit (the extension's side panel, spec 07 R2.7).
 */
export function HauntButton(props: { busy?: boolean | undefined; disabled?: boolean | undefined }) {
  return (
    <button
      type="submit"
      className={
        props.busy === true ? 'button button--primary button--busy' : 'button button--primary'
      }
      aria-disabled={props.disabled === true ? 'true' : undefined}
    >
      {props.busy === true ? <BusyMark /> : <Ghost {...ICON_PROPS} />}
      <span>Haunt</span>
    </button>
  );
}
