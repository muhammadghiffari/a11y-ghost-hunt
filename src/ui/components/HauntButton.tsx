import { Ghost } from 'lucide-react';
import { ICON_PROPS } from '../iconProps';
import { BusyMark } from './BusyMark';

/** Haunts the pasted or uploaded HTML. While its audit runs, the ghost icon becomes a busy ring. */
export function HauntButton(props: { busy?: boolean | undefined }) {
  return (
    <button
      type="submit"
      className={
        props.busy === true ? 'button button--primary button--busy' : 'button button--primary'
      }
    >
      {props.busy === true ? <BusyMark /> : <Ghost {...ICON_PROPS} />}
      <span>Haunt</span>
    </button>
  );
}
