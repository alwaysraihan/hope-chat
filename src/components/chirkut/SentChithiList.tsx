/**
 * Chithi you sent, newest first: who each went to, and whether they answered. A reply you wrote to an
 * anonymous Chithi says only that (the server never tells us who it was). Server: GET /api/v1/chirkut/sent.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import { Reply } from 'lucide-react-native';
import { SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';
import { EmptyState, ErrorState, Press } from '../../ui';
import { fetchSentChirkut, sentTo, type SentChirkut } from '../../services/chirkutService';
import type { ChithiLang } from '../../services/chithiLang';
import { chirkutFont, chirkutFontSize, paperLook } from './ChirkutPaper';
import { decorSvg, templateMeta } from './chithiTemplates';
import WaxSeal from './WaxSeal';

const TILE_H = 196;

type Props = { token: string; lang: ChithiLang; ago: (iso: string) => string; onOpen: (n: SentChirkut) => void };

export default function SentChithiList({ token, lang, ago, onOpen }: Props) {
  const L = (en: string, bn: string) => (lang === 'en' ? en : bn);
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cardW = (width - 16 * 3) / 2;
  const [items, setItems] = useState<SentChirkut[]>([]);
  const [state, setState] = useState<'loading' | 'ok' | 'failed' | 'unavailable'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const cursor = useRef<number | null>(null);
  const busy = useRef(false);

  const load = useCallback(
    async (reset: boolean) => {
      if (busy.current || (!reset && !cursor.current)) return;
      busy.current = true;
      const r = await fetchSentChirkut(token, reset ? null : cursor.current);
      busy.current = false;
      setRefreshing(false);
      if (!r.ok) {
        // A failed next page keeps what is already on screen.
        if (reset) setState(r.unavailable ? 'unavailable' : 'failed');
        return;
      }
      cursor.current = r.nextCursor;
      setItems(prev => (reset ? r.items : [...prev, ...r.items.filter(n => !prev.some(p => p.id === n.id))]));
      setState('ok');
    },
    [token],
  );
  useEffect(() => void load(true), [load]);

  if (state === 'loading') return <ActivityIndicator color={c.primary} style={{ flex: 1 }} />;
  if (state === 'failed')
    return (
      <ErrorState
        title={L("Couldn't load", 'লোড করা যায়নি')}
        body={L('Check your connection and try again.', 'ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।')}
        onRetry={() => {
          setState('loading');
          void load(true);
        }}
      />
    );

  return (
    <FlatList
      data={items}
      keyExtractor={n => String(n.id)}
      numColumns={2}
      columnWrapperStyle={{ gap: 16, paddingHorizontal: 16 }}
      contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 24, gap: 22, flexGrow: 1 }}
      onEndReachedThreshold={0.4}
      onEndReached={() => void load(false)}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={c.primary} />}
      ListEmptyComponent={
        state === 'unavailable' ? (
          <EmptyState icon={<WaxSeal size={64} />} title={L('Coming soon', 'শিগগিরই আসছে')} body={L('Your sent Chithi will show here after the next update.', 'পরের আপডেটের পর তোমার পাঠানো চিঠি এখানে দেখা যাবে।')} />
        ) : (
          <EmptyState icon={<WaxSeal size={64} />} title={L('No sent Chithi yet', 'এখনো কোনো চিঠি পাঠাওনি')} body={L('Chithi and replies you send show here.', 'তোমার পাঠানো চিঠি আর উত্তর এখানে দেখা যাবে।')} />
        )
      }
      renderItem={({ item, index }) => {
        const t = paperLook(item.theme, item.themeStyle);
        const font = chirkutFont(item.body, item.font);
        const size = chirkutFontSize(font) - 4;
        const to = sentTo(item, lang);
        const answered = item.reply ? L('They replied', 'উত্তর এসেছে') : null;
        return (
          <Press
            scale={0.97}
            turn={`${index % 2 ? 1.2 : -1.2}deg`}
            onPress={() => onOpen(item)}
            accessibilityRole="button"
            accessibilityLabel={[to, item.body, answered, ago(item.createdAt)].filter(Boolean).join('. ')}
            testID={`chirkut-sent-${item.id}`}
            style={[
              st.tile,
              { width: cardW, backgroundColor: t.cutout ? 'transparent' : t.paper },
              t.cutout && { shadowOpacity: 0, elevation: 0, paddingHorizontal: 22, paddingTop: 26 },
            ]}
          >
            {t.paperUrl ? (
              <View pointerEvents="none" style={st.fill}>
                <FastImage source={{ uri: t.paperUrl }} style={{ width: '100%', height: '100%' } as any} resizeMode={t.cutout ? 'stretch' : 'cover'} />
              </View>
            ) : null}
            {t.tape ? <View style={[st.tape, { backgroundColor: t.tape }]} /> : null}
            {templateMeta(item.theme) ? (
              <View pointerEvents="none" style={[st.fill, { opacity: 0.55 }]}>
                <SvgXml xml={decorSvg(item.theme, cardW, TILE_H) ?? '<svg/>'} width={cardW} height={TILE_H} />
              </View>
            ) : null}
            <Text style={{ color: t.ink, fontFamily: font, fontSize: size, lineHeight: Math.round(size * 1.6) }} numberOfLines={3}>
              {item.body}
            </Text>
            <Text style={[st.to, { color: t.ink }]} numberOfLines={1}>{to}</Text>
            <View style={st.timeRow}>
              {answered ? <Reply size={13} color={t.ink} /> : null}
              <Text style={[st.time, { color: t.ink }]} numberOfLines={1}>{answered ?? ago(item.createdAt)}</Text>
            </View>
          </Press>
        );
      }}
    />
  );
}

const st = StyleSheet.create({
  tile: { borderRadius: 6, padding: 14, paddingTop: 20, height: TILE_H, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 6, overflow: 'hidden' },
  tape: { position: 'absolute', top: -6, alignSelf: 'center', width: 54, height: 14, borderRadius: 2, transform: [{ rotate: '-3deg' }] },
  to: { fontSize: 12.5, fontWeight: '700', marginTop: 'auto', paddingTop: 8 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  time: { fontSize: 11.5, flexShrink: 1 },
});
