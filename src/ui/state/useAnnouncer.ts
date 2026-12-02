import { useCallback, useState } from 'react';

/** One message for the status region; `id` changes with every call, even for the same text. */
export interface Announcement {
  text: string;
  id: number;
}

export interface Announcer {
  announcement: Announcement | null;
  /** Sends a polite message to the status region. The same text twice is announced twice. */
  announce: (text: string) => void;
}

/**
 * State for the app's one status region (spec 04 design, "State"). Each message gets a new id;
 * `StatusRegion` renders it as a new node, so a repeated message is a new addition to the live
 * region and is read again.
 */
export function useAnnouncer(): Announcer {
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const announce = useCallback((text: string): void => {
    setAnnouncement((previous) => ({ text, id: (previous?.id ?? 0) + 1 }));
  }, []);
  return { announcement, announce };
}
