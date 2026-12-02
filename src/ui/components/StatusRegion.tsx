import type { Announcement } from '../state/useAnnouncer';

/**
 * The app's polite live region (spec 04 task 5.3): audit status, filter results and "Show on
 * page". Visually hidden, never `display: none`, and present from the first render, so the first
 * message is announced. Each message is a new keyed node, so the same text twice is read twice.
 */
export function StatusRegion(props: { announcement: Announcement | null }) {
  const { announcement } = props;
  return (
    <div role="status" id="status-region" className="visually-hidden">
      {announcement !== null && <p key={announcement.id}>{announcement.text}</p>}
    </div>
  );
}
