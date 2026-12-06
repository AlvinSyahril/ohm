import { APP_VERSION } from './desktop';

export const LAST_SEEN_VERSION_KEY = 'ohm_last_seen_version';

export interface ChangelogRelease {
  version: string;
  label: string;
  items: string[];
}

export const LATEST_RELEASE: ChangelogRelease = {
  version: APP_VERSION,
  label: 'Latest',
  items: [
    'Winter / Holiday Edition: ambient snowfall, frosted crystalline player corners, snow-draped player bar with a flowing snow-white seek bar, Stage snowfall mode, periodic Lottie Santa sleigh glide, and a manual Winter theme toggle above About.',
    'YT Music-style Up Next queue: preserves Played earlier tracks in-session so jumping tracks never wipes your queue, labels queue context clearly, syncs Shuffle order honestly with Next, and enables similar-song autoplay automatically.',
    'Anti-repeat radio engine: normalized title and artist deduplication catches duplicate YouTube uploads, persistent 220-track exclusion memory remembers recent sessions, and multi-hop 2-page continuation pools keep refills fresh.',
  ],
};
