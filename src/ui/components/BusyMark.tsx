/**
 * The loading state of a button that started an audit: a small ring where its icon was. The
 * status region already says "Auditing...", so this is decorative. It turns only while motion is
 * allowed (motion.css); otherwise it is a still ring with a gap, which still reads as "working".
 */
export function BusyMark() {
  return <span className="busy-mark" aria-hidden="true" />;
}
