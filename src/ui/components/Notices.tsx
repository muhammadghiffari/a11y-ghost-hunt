import { Info } from 'lucide-react';
import { ICON_PROPS } from '../iconProps';

/** What the Sanitizer removed and which external resources cannot load (spec 04 R9.6). */
export function Notices(props: { lines: readonly string[] }) {
  if (props.lines.length === 0) return null;
  return (
    <aside className="notices" aria-labelledby="notices-heading">
      <h3 id="notices-heading">Notices</h3>
      <ul className="notices__list">
        {props.lines.map((line) => (
          <li key={line} className="notices__item">
            <Info {...ICON_PROPS} />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
