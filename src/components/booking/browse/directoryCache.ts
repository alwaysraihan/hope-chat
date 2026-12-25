/**
 * What the Book tab keeps on the phone, so it opens full instead of empty: the directory, and the
 * cover of each person on the slides. The tab shows the saved copy at once and refreshes it.
 */
import { createMMKV } from 'react-native-mmkv';
import FastImage from '@d11/react-native-fast-image';
import { fetchPremiumDirectory, fetchPublicPerson, type PremiumDirectory } from '../../../services/premiumCallService';

/** People on the slides at the top. */
export const SLIDES = 6;

const dirKv = createMMKV({ id: 'hopechat-premium-directory-v1' });
const coverKv = createMMKV({ id: 'hopechat-booking-covers-v1' });

export function savedDirectory(): PremiumDirectory | null {
  try {
    const raw = dirKv.getString('dir');
    return raw ? (JSON.parse(raw) as PremiumDirectory) : null;
  } catch {
    return null;
  }
}

/** Fetches the directory and saves it. Null when it could not be loaded; the saved copy stays. */
export async function loadDirectory(): Promise<PremiumDirectory | null> {
  const d = await fetchPremiumDirectory();
  if (d) {
    try {
      dirKv.set('dir', JSON.stringify(d));
    } catch {
      /* best-effort */
    }
  }
  return d;
}

/** The saved cover: null when they have none, undefined when we never asked. */
export function savedCover(userId: string): string | null | undefined {
  const v = coverKv.getString(userId);
  return v === undefined ? undefined : v || null;
}

const asked = new Map<string, Promise<string | null>>();

/** Their cover, asked for once each time the app runs. Falls back to the saved one when it can't be read. */
export function askCover(userId: string): Promise<string | null> {
  const running = asked.get(userId);
  if (running) return running;
  const job = fetchPublicPerson(userId).then(p => {
    if (!p) {
      asked.delete(userId); // ask again next time
      return savedCover(userId) ?? null;
    }
    coverKv.set(userId, p.cover ?? '');
    return p.cover;
  });
  asked.set(userId, job);
  return job;
}

let warmed = false;

/** Before the Book tab is first opened: save the directory, the slides' covers and the first photos. Runs only while nothing is saved. */
export async function warmBookTab(): Promise<void> {
  if (warmed || savedDirectory()) return;
  warmed = true;
  const d = await loadDirectory();
  if (!d) {
    warmed = false;
    return;
  }
  // One more than the slides: your own card is left out of your list.
  const covers = await Promise.all(d.all.slice(0, SLIDES + 1).map(askCover));
  const photos = d.all.slice(0, SLIDES + 5).map(id => d.profiles[id]?.image);
  FastImage.preload([...covers, ...photos].filter((x): x is string => !!x).map(uri => ({ uri })));
}
