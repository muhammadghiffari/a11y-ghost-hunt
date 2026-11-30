import { Ghost } from 'lucide-react';
import { ICON_PROPS } from '../iconProps';

export function FirstRun(props: { onStart: () => void }) {
  return (
    <div className="first-run">
      <p>
        Paste a web page and every accessibility problem becomes a ghost you can see, read about and
        fix. Start with a demo page that is full of them.
      </p>
      <button type="button" className="button button--primary" onClick={props.onStart}>
        <Ghost {...ICON_PROPS} />
        <span>Haunt the Cursed Bakery</span>
      </button>
    </div>
  );
}
