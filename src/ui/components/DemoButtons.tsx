import { Ghost, Hotel, Newspaper, Store, type LucideIcon } from 'lucide-react';
import { ICON_PROPS } from '../iconProps';
import { DEMOS, type DemoId } from '../state/demos';
import { BusyMark } from './BusyMark';
import { FieldMessage } from './FieldMessage';

export interface DemoButtonsProps {
  onDemo: (id: DemoId) => void;
  error: string | null;
  /** The demo whose button is the page's one primary action (first run only), or null. */
  featured: DemoId | null;
  /** The demo whose Haunt is running, so its button shows it is working; null otherwise. */
  pending?: DemoId | null | undefined;
}

export const DEMO_ERROR_ID = 'demo-error';
export const DEMOS_ID = 'demos';

const PAGE_ICONS: Record<DemoId, LucideIcon> = {
  'cursed-bakery': Store,
  'haunted-hotel': Hotel,
  'seance-blog': Newspaper,
};

/**
 * One card per demo page, each with exactly one button, so every demo has one entry point.
 * During the first run the featured card is the page's one primary action (spec 04 R9.1): a
 * candle-lit plaque with the primary button. The other two are quieter peers beside it.
 */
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
      <ul className={props.featured === null ? 'demo-cards' : 'demo-cards demo-cards--featured'}>
        {DEMOS.map((demo) => {
          const Icon = PAGE_ICONS[demo.id];
          const featured = props.featured === demo.id;
          const busy = props.pending === demo.id;
          const classes = ['button', featured && 'button--primary', busy && 'button--busy'];
          return (
            <li
              key={demo.id}
              className={
                featured ? 'demo-cards__item demo-cards__item--featured' : 'demo-cards__item'
              }
            >
              <article className={featured ? 'demo-card demo-card--featured' : 'demo-card'}>
                <Icon {...ICON_PROPS} className="demo-card__icon" />
                <h4 className="demo-card__name">{demo.name}</h4>
                <p className="demo-card__haunts">{demo.haunts}</p>
                <footer className="demo-card__footer">
                  <button
                    type="button"
                    className={classes.filter(Boolean).join(' ')}
                    onClick={() => {
                      props.onDemo(demo.id);
                    }}
                  >
                    {busy ? <BusyMark /> : featured && <Ghost {...ICON_PROPS} />}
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
