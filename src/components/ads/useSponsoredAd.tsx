import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getAdPreferences, getChatListAd, hideAdvertiser, reportAd, trackAd, unhideAdvertiser, type Ad, type ReportReason } from '../../services/v2/ads';
import AdMenuSheet from './AdMenuSheet';
import { Toast } from '../Toast';
import { openAd } from './openAd';
import SponsoredRow, { type SponsoredState } from './SponsoredRow';
import WhyThisAdSheet from './WhyThisAdSheet';

const UNDO_MS = 6000;
/** Coming back to the app after this long asks for a fresh ad. */
const REFRESH_MS = 15 * 60_000;

/**
 * Everything the chat list needs for the sponsored row: loads the slot, handles hide (with undo),
 * report, why, and the menu. Use `ad` with placeSponsored(), render `row` where the item is 'ad',
 * and put `sheets` once anywhere in the screen. Call `onSeen` once the row has been on screen for a moment.
 * `enabled` is false while acting as a page: that inbox shows no ads.
 */
export function useSponsoredAd({ enabled, onPrefs }: { enabled: boolean; onPrefs: () => void }) {
  const [ad, setAd] = useState<Ad | null>(null);
  const [state, setState] = useState<SponsoredState>('ad');
  const [sheet, setSheet] = useState<'none' | 'menu' | 'why'>('none');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Re-read on focus, so turning on Limit ads takes the row away at once.
  const [limited, setLimited] = useState(() => getAdPreferences().limitAds);
  useFocusEffect(useCallback(() => setLimited(getAdPreferences().limitAds), []));
  const seenRef = useRef(false);
  const adRef = useRef<Ad | null>(null);
  adRef.current = ad;

  useEffect(() => {
    setAd(null);
    if (!enabled || limited) return undefined;
    let live = true;
    let loadedAt = 0;
    const load = () => {
      loadedAt = Date.now();
      getChatListAd()
        .then(a => {
          if (!live) return;
          if (timer.current) clearTimeout(timer.current);
          seenRef.current = false;
          setState('ad');
          setAd(a);
        })
        .catch(() => {});
    };
    load();
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active' && Date.now() - loadedAt > REFRESH_MS) load();
    });
    return () => {
      live = false;
      sub.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [enabled, limited]);

  const onSeen = useCallback(() => {
    if (!adRef.current || seenRef.current) return;
    seenRef.current = true;
    void trackAd(adRef.current, ['impression']);
  }, []);
  const open = () => {
    if (!ad) return;
    // A tap can come before the row counts as seen; the server only accepts a click after an impression.
    void trackAd(ad, seenRef.current ? ['click'] : ['impression', 'click']);
    seenRef.current = true;
    void openAd(ad);
  };

  const fold = useCallback((next: SponsoredState) => {
    setSheet('none');
    setState(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAd(null), UNDO_MS);
  }, []);

  const hide = () => {
    if (!ad) return;
    hideAdvertiser(ad);
    fold('hidden');
  };
  const report = async (reason: ReportReason) => {
    if (!ad) return;
    const r = await reportAd(ad, reason);
    if (r.ok) fold('reported');
    else {
      setSheet('none');
      Toast.error('Could not send the report. Try again.');
    }
  };
  const undo = () => {
    if (!ad) return;
    if (timer.current) clearTimeout(timer.current);
    unhideAdvertiser(ad.advertiser.id);
    setState('ad');
  };

  const row = ad ? <SponsoredRow ad={ad} state={state} onPress={open} onMenu={() => setSheet('menu')} onUndo={undo} /> : null;
  const sheets = ad ? (
    <>
      <AdMenuSheet ad={ad} visible={sheet === 'menu'} onClose={() => setSheet('none')} onHide={hide} onWhy={() => setSheet('why')} onReport={report} />
      <WhyThisAdSheet ad={ad} visible={sheet === 'why'} onClose={() => setSheet('none')} onHide={hide} onPrefs={() => { setSheet('none'); onPrefs(); }} />
    </>
  ) : null;
  return { ad, row, sheets, onSeen };
}
