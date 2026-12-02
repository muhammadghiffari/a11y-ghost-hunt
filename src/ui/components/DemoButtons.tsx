import { Ghost, Hotel, Newspaper, Store, type LucideIcon } from 'lucide-react';
import { ICON_PROPS } from '../iconProps';
import { DEMOS, type DemoId } from '../state/demos';
import { FieldMessage } from './FieldMessage';

export interface DemoButtonsProps {
  onDemo: (id: DemoId) => void;
  error: string | null;
  /** The demo whose button is the page's one primary action (first run only), or null. */
  featured: DemoId | null;
}

export const DEMO_ERROR_ID = 'demo-error';
export const DEMOS_ID = 'demos';

const PAGE_ICONS: Record<DemoId, LucideIcon> = {
  'cursed-bakery': Store,
  'haunted-hotel': Hotel,
  'seance-blog': Newspaper,
};

/** One card per demo page. Each card has exactly one button, so every demo has one entry point. */
export function DemoButtons(props: DemoButtonsProps) {
  return (
    <fieldset
      id={DEMOS_ID}
      className="demos"
      aria-describedby={props.error === null ? undefined : DEMO_ERROR_ID}
    >
      <legend className="demos__legend">
        <h3>Demo pages</h3>
      </legend>
      <ul className="demo-cards">
        {DEMOS.map((demo) => {
          const Icon = PAGE_ICONS[demo.id];
          const featured = props.featured === demo.id;
          return (
            <li key={demo.id} className="demo-cards__item">
              <article className={featured ? 'demo-card demo-card--featured' : 'demo-card'}>
                <Icon {...ICON_PROPS} className="demo-card__icon" />
                <h4 className="demo-card__name">{demo.name}</h4>
                <p className="demo-card__haunts">{demo.haunts}</p>
                <footer className="demo-card__footer">
                  <button
                    type="button"
                    className={featured ? 'button button--primary' : 'button'}
                    onClick={() => {
                      props.onDemo(demo.id);
                    }}
                  >
                    {featured && <Ghost {...ICON_PROPS} />}
                    <span>Haunt the {demo.name}</span>
                  </button>
                </footer>
              </article>
            </li>
          );
        })}
      </ul>
      {props.error !== null && <FieldMessage id={DEMO_ERROR_ID}>{props.error}</FieldMessage>}
    </fieldset>
  );
}
