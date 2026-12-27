import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getAdPreferences, getChatListAd, hideAdvertiser, nextAdPlace, reportAd, trackAd, unhideAdvertiser, type Ad, type PlacedAd, type ReportReason } from '../../services/v2/ads';
import AdMenuSheet from './AdMenuSheet';
import { Toast } from '../Toast';
import { openAd } from './openAd';
import SponsoredRow, { type SponsoredState } from './SponsoredRow';
import WhyThisAdSheet from './WhyThisAdSheet';

const UNDO_MS = 6000;
/** Coming back to the app after this long asks for fresh ads. */
const REFRESH_MS = 15 * 60_000;
/** The place of the ad from a server that does not say: third. */
const DEFAULT_AT = 2;

type Entry = PlacedAd & { state: SponsoredState };

/**
 * Everything the chat list needs for its sponsored rows: loads the first ad, then one more each time the person has
 * scrolled near the last one; handles hide (with undo), report, why, and the menu. Use `ads` with placeSponsored(),
 * `renderAd` where the item is an ad, and put `sheets` once anywhere in the screen. Call `onVisible` with the ads that
 * have been on screen for a moment and the last visible row. `enabled` is false while acting as a page: no ads there.
 */
export function useSponsoredAds({ enabled, onPrefs }: { enabled: boolean; onPrefs: () => void }) {
  const [ads, setAds] = useState<Entry[]>([]);
  const [sheet, setSheet] = useState<{ kind: 'menu' | 'why'; ad: Ad } | null>(null);

  // Re-read on focus, so turning on Limit ads takes the rows away at once.
  const [limited, setLimited] = useState(() => getAdPreferences().limitAds);
  useFocusEffect(useCallback(() => setLimited(getAdPreferences().limitAds), []));

  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  /** This visit to the list. Kept outside state: the list calls `onVisible` through one fixed function. */
  const visit = useRef({ seen: new Set<string>(), shown: [] as string[], lastAt: 0, lastVisible: 0, more: false, busy: false });

  const stopTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
  };

  /** Adds the next ad. The first one of a visit replaces what was there. */
  const load = useCallback(async (first: boolean) => {
    if (first) visit.current = { ...visit.current, seen: new Set(), shown: [], lastAt: 0, more: false, busy: false };
    const v = visit.current;
    if (v.busy) return;
    v.busy = true;
    const next = await getChatListAd(v.shown).catch(() => null);
    v.busy = false;
    if (visit.current !== v) return; // a newer visit has begun
    v.more = next?.gap != null;
    if (first) stopTimers();
    if (!next) {
      if (first) setAds([]);
      return;
    }
    v.shown.push(next.ad.advertiser.id);
    v.lastAt = first ? next.gap ?? DEFAULT_AT : nextAdPlace(v.lastAt, next.gap ?? 0, v.lastVisible);
    const entry: Entry = { ad: next.ad, at: v.lastAt, state: 'ad' };
    setAds(old => (first ? [entry] : [...old, entry]));
  }, []);

  useEffect(() => {
    setAds([]);
    setSheet(null);
    if (!enabled || limited) return undefined;
    let loadedAt = Date.now();
    void load(true);
    const sub = AppState.addEventListener('change', s => {
      if (s !== 'active' || Date.now() - loadedAt <= REFRESH_MS) return;
      loadedAt = Date.now();
      void load(true);
    });
    return () => {
      visit.current = { ...visit.current, more: false }; // an answer still on its way is dropped
      sub.remove();
      stopTimers();
    };
  }, [enabled, limited, load]);

  const seen = (ad: Ad) => {
    if (visit.current.seen.has(ad.adId)) return false;
    visit.current.seen.add(ad.adId);
    return true;
  };

  /** `rows`: how many the list has. With too few left below the last ad, another one would have no place. */
  const onVisible = useCallback((onScreen: Ad[], lastVisible: number, rows: number) => {
    const v = visit.current;
    v.lastVisible = lastVisible;
    onScreen.forEach(ad => { if (seen(ad)) void trackAd(ad, ['impression']); });
    if (v.more && lastVisible >= v.lastAt && rows > Math.max(v.lastAt + 8, lastVisible + 3)) void load(false);
  }, [load]);

  const setState = (ad: Ad, state: SponsoredState) => setAds(old => old.map(e => (e.ad.adId === ad.adId ? { ...e, state } : e)));
  const stopTimer = (ad: Ad) => {
    clearTimeout(timers.current.get(ad.adId));
    timers.current.delete(ad.adId);
  };

  const open = (ad: Ad) => {
    // A tap can come before the row counts as seen; the server only accepts a click after an impression.
    void trackAd(ad, seen(ad) ? ['impression', 'click'] : ['click']);
    void openAd(ad);
  };
  const fold = (ad: Ad, state: SponsoredState) => {
    setSheet(null);
    setState(ad, state);
    stopTimer(ad);
    timers.current.set(ad.adId, setTimeout(() => setAds(old => old.filter(e => e.ad.adId !== ad.adId)), UNDO_MS));
  };
  const hide = (ad: Ad) => {
    hideAdvertiser(ad);
    fold(ad, 'hidden');
  };
  const report = async (ad: Ad, reason: ReportReason) => {
    const r = await reportAd(ad, reason);
    if (r.ok) fold(ad, 'reported');
    else {
      setSheet(null);
      Toast.error('Could not send the report. Try again.');
    }
  };
  const undo = (ad: Ad) => {
    stopTimer(ad);
    unhideAdvertiser(ad.advertiser.id);
    setState(ad, 'ad');
  };

  const renderAd = (ad: Ad) => (
    <SponsoredRow
      ad={ad}
      state={ads.find(e => e.ad.adId === ad.adId)?.state}
      onPress={() => open(ad)}
      onMenu={() => setSheet({ kind: 'menu', ad })}
      onUndo={() => undo(ad)}
    />
  );
  // Stays mounted while closing, so the sheet slides away instead of vanishing.
  const last = useRef<Ad | null>(null);
  if (sheet) last.current = sheet.ad;
  const about = last.current;
  const sheets = about ? (
    <>
      <AdMenuSheet ad={about} visible={sheet?.kind === 'menu'} onClose={() => setSheet(null)} onHide={() => hide(about)} onWhy={() => setSheet({ kind: 'why', ad: about })} onReport={reason => report(about, reason)} />
      <WhyThisAdSheet ad={about} visible={sheet?.kind === 'why'} onClose={() => setSheet(null)} onHide={() => hide(about)} onPrefs={() => { setSheet(null); onPrefs(); }} />
    </>
  ) : null;
  return { ads, renderAd, sheets, onVisible };
}
