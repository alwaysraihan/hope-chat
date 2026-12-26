import FastImage from '@d11/react-native-fast-image';
import type { StoryRing } from '../../data/storyFeedCache';
import { resolveImageUrl } from '../../utils/cdn';
import { keepMedia } from '../media/mediaCache';
import { autoDownloadNow, onWifi } from '../v2/interactive';

/** How many stories ahead are ready before you reach them. */
export const AHEAD = 5;
/** Videos ahead on mobile data, where five would cost the person real money. Their pictures still come early. */
const AHEAD_ON_MOBILE = 2;
export type StoryMedia = { still?: string | null; video?: string | null; music?: string | null };

/** Load these early. Follows the person's own Data Saver choice for photos and videos. */
export function preloadStories(list: StoryMedia[], mobileVideos = AHEAD_ON_MOBILE): void {
  const full = (u?: string | null) => (u ? resolveImageUrl(u) : '');
  if (autoDownloadNow('photo')) {
    const stills = [...new Set(list.map(s => full(s.still)).filter(Boolean))];
    if (stills.length) FastImage.preload(stills.map(uri => ({ uri })));
  }
  const files = onWifi() ? list : list.slice(0, mobileVideos);
  keepMedia(autoDownloadNow('video') ? files.flatMap(s => [full(s.video), full(s.music)]).filter(Boolean) : []);
}

/** The first story of the first people in the row: what a tap opens. On mobile data only the pictures: nobody has tapped yet. */
export function preloadRings(rings: StoryRing[]): void {
  preloadStories(
    rings.slice(0, AHEAD).flatMap(r => {
      const s = r.slides.find(x => !x.expiresAt || new Date(x.expiresAt).getTime() > Date.now());
      if (!s || s.type === 'text') return [];
      return [s.type === 'video' ? { still: s.thumbUri, video: s.uri } : { still: s.thumbUri ?? s.uri }];
    }),
    0,
  );
}
