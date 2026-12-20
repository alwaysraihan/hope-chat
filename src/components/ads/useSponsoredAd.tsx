import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getChatListAd, hideAdvertiser, reportAd, unhideAdvertiser, type Ad, type ReportReason } from '../../services/v2/ads';
import AdMenuSheet from './AdMenuSheet';
import SponsoredRow, { type SponsoredState } from './SponsoredRow';
import WhyThisAdSheet from './WhyThisAdSheet';

const UNDO_MS = 6000;

/**
 * Everything the chat list needs for the sponsored row: loads the slot, handles hide (with undo),
 * report, why, and the menu. Use `ad` with placeSponsored(), render `row` where the item is 'ad',
 * and put `sheets` once anywhere in the screen.
 */
export function useSponsoredAd({ onOpen, onPrefs }: { onOpen: (ad: Ad) => void; onPrefs: () => void }) {
  const [ad, setAd] = useState<Ad | null>(null);
  const [state, setState] = useState<SponsoredState>('ad');
  const [sheet, setSheet] = useState<'none' | 'menu' | 'why'>('none');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let live = true;
    getChatListAd().then(a => live && setAd(a)).catch(() => {});
    return () => {
      live = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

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
    else setSheet('none');
  };
  const undo = () => {
    if (!ad) return;
    if (timer.current) clearTimeout(timer.current);
    unhideAdvertiser(ad.advertiser.id);
    setState('ad');
  };

  const row = ad ? <SponsoredRow ad={ad} state={state} onPress={() => onOpen(ad)} onMenu={() => setSheet('menu')} onUndo={undo} /> : null;
  const sheets = ad ? (
    <>
      <AdMenuSheet ad={ad} visible={sheet === 'menu'} onClose={() => setSheet('none')} onHide={hide} onWhy={() => setSheet('why')} onReport={report} />
      <WhyThisAdSheet ad={ad} visible={sheet === 'why'} onClose={() => setSheet('none')} onHide={hide} onPrefs={() => { setSheet('none'); onPrefs(); }} />
    </>
  ) : null;
  return { ad, row, sheets };
}
