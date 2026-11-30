import { Ghost } from 'lucide-react';
import { ICON_PROPS } from '../iconProps';

export function HauntButton() {
  return (
    <button type="submit" className="button button--primary">
      <Ghost {...ICON_PROPS} />
      <span>Haunt</span>
    </button>
  );
}
