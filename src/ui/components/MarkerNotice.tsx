import { markerNoticeText } from '../state/markers';

/** Shown next to the Stage when the cap leaves ghosts without a marker (spec 04 R2.4). */
export function MarkerNotice(props: { shown: number; total: number }) {
  return <p className="marker-notice">{markerNoticeText(props.shown, props.total)}</p>;
}
