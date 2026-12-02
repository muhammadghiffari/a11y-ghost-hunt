/**
 * The small ghost next to the wordmark: the favicon's silhouette (public/favicon.svg) as one
 * path in currentColor, with the eyes cut out (even-odd fill). Always beside text, so hidden.
 */
export function GhostMark() {
  return (
    <svg className="ghost-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path
        fillRule="evenodd"
        d="M6 28V14a10 10 0 0 1 20 0v14l-4-3-3 3-3-3-3 3-3-3z M12.5 12a2 2 0 1 0 0 4a2 2 0 1 0 0-4z M19.5 12a2 2 0 1 0 0 4a2 2 0 1 0 0-4z"
      />
    </svg>
  );
}
