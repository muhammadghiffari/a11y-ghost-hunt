import type { ReactNode } from 'react';
import { useReveal } from '../state/useReveal';

export interface SectionHeadProps {
  /** The id of the h2, which the section's aria-labelledby points at. */
  id: string;
  title: string;
  /** A short line above the title, in the condensed face (the reference's section labels). */
  eyebrow?: string;
  children?: ReactNode;
}

/** A section's heading and lead, the one element per section that gets the in-view reveal. */
export function SectionHead(props: SectionHeadProps) {
  const { ref, state } = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className="lp-section__head lp-reveal" data-reveal={state}>
      {props.eyebrow !== undefined && <p className="lp-eyebrow">{props.eyebrow}</p>}
      <h2 id={props.id} className="lp-section__title">
        {props.title}
      </h2>
      {props.children}
    </div>
  );
}
