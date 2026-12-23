import { Linking } from 'react-native';
import type { Ad } from '../../services/v2/ads';
import { officialTarget } from '../../services/v2/officialLinks';
import { openHopenityPost } from '../../services/hopenityLinking';
import { Toast } from '../Toast';

/** The advertiser's own link when there is one (Hopenity links open in the Hopenity app), else the promoted post in Hopenity. */
export async function openAd(ad: Ad): Promise<void> {
  const link = ad.linkUrl && /^https?:\/\//i.test(ad.linkUrl) ? ad.linkUrl : null;
  if (!link) return openHopenityPost(ad.postId);
  const to = officialTarget(link);
  try {
    if (to?.kind === 'hopenity' && (await Linking.canOpenURL(to.app).catch(() => false))) await Linking.openURL(to.app);
    else await Linking.openURL(link);
  } catch {
    Toast.error("Couldn't open this link.");
  }
}
