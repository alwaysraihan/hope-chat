/**
 * চিরকুট (Chirkut) inbox: notes people sent you (or the page you are using), newest first, more as you scroll.
 * Tap one to open it on its paper; save it to the gallery or share it as a picture; report or block the sender
 * (they are never named when the note is anonymous). Opened from the Chats tab chip, a notification, or Hopenity.
 * A note can come with a real gift: Accept (give a delivery address) or Decline, from the tile or the open note.
 * Not accepted in 7 days, or declined: the sender is refunded. The sender's contact is never shown here.
 */
import { Check, Link as LinkIcon, Reply } from 'lucide-react-native';
import FastImage from '@d11/react-native-fast-image';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Clipboard,
  DeviceEventEmitter,
  FlatList,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { CHITHI_CHANGED_EVENT } from '../services/chithiEvents';
import { markChirkutTabSeen, setChirkutUnread } from '../services/chirkutBadge';
import { useAppTheme, useColors } from '../context/ThemeContext';
import { LargeTitleHeader, NavHeader, SectionLabel, Button, EmptyState, ErrorState } from '../ui';
import { useChithiLang, type ChithiLang } from '../services/chithiLang';
import { paperLook, chirkutFont, chirkutFontSize } from '../components/chirkut/ChirkutPaper';
import SealedChithiTile from '../components/chirkut/SealedChithiTile';
import SentChithiList from '../components/chirkut/SentChithiList';
import WaxSeal from '../components/chirkut/WaxSeal';
import { SvgXml } from 'react-native-svg';
import { decorSvg, templateMeta } from '../components/chirkut/chithiTemplates';
import { Toast } from '../components/Toast';
import { useAppSelector } from '../hooks/redux';
import {
  fetchChirkutInbox,
  fetchChirkutSettings,
  openChirkut,
  type Chirkut,
  type ChirkutGift,
} from '../services/chirkutService';

const PINK = '#FF4E8C';

const ago = (iso: string, lang: ChithiLang = 'bn') => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  const en = lang === 'en';
  if (s < 60) return en ? 'just now' : 'এইমাত্র';
  if (s < 3600) return en ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 60)} মিনিট আগে`;
  if (s < 86400) return en ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 3600)} ঘণ্টা আগে`;
  if (s < 86400 * 30) return en ? `${Math.round(s / 86400)} d ago` : `${Math.round(s / 86400)} দিন আগে`;
  return new Date(iso).toLocaleDateString();
};

const giftName = (g: ChirkutGift, lang: ChithiLang = 'bn') =>
  (lang === 'en' ? g.item?.name || g.item?.nameBn : g.item?.nameBn || g.item?.name) || (lang === 'en' ? 'Gift' : 'উপহার');
const daysLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000)) : null);
/** What the recipient sees about the gift's state. */
const giftState = (g: ChirkutGift, lang: ChithiLang = 'bn'): { text: string; tone: 'action' | 'good' | 'muted' } => {
  const L = (en: string, bn: string) => (lang === 'en' ? en : bn);
  switch (g.status) {
    case 'AWAITING_ACCEPT': {
      const d = daysLeft(g.acceptBy);
      return { text: d != null ? L(`Accept to receive it · ${d} days left`, `নিতে চাইলে “নেবো” চাপো · ${d} দিন বাকি`) : L('Accept to receive it', 'নিতে চাইলে “নেবো” চাপো'), tone: 'action' };
    }
    case 'ACCEPTED':
      return { text: L('Accepted · packing it for you', 'নেওয়া হয়েছে · প্যাক করা হচ্ছে'), tone: 'good' };
    case 'SHIPPED':
      return { text: L('On the way to you 🚚', 'তোমার কাছে আসছে 🚚'), tone: 'good' };
    case 'DELIVERED':
      return { text: L('Delivered ✓', 'পৌঁছে গেছে ✓'), tone: 'good' };
    case 'DECLINED':
      return { text: L('You declined it · the sender was refunded', 'তুমি নাওনি · পাঠানো মানুষ টাকা ফেরত পেয়েছে'), tone: 'muted' };
    case 'EXPIRED':
      return { text: L('Not accepted in time · the sender was refunded', 'সময়মতো নেওয়া হয়নি · টাকা ফেরত গেছে'), tone: 'muted' };
    default:
      return { text: L('Cancelled', 'বাতিল'), tone: 'muted' };
  }
};

const ChirkutScreen: React.FC<{ navigation: any; route: any; asTab?: boolean }> = ({ navigation, route, asTab }) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { isDark } = useAppTheme();
  const colors = useColors();
  const { lang, setLang } = useChithiLang();
  const L = (en: string, bn: string) => (lang === 'en' ? en : bn);
  const someone = L('Someone', 'একজন অচেনা মানুষ');
  const chirkutLabel = lang === 'bn' ? 'চিঠি' : 'Chithi';
  const shareMessage = (url?: string | null) =>
    lang === 'bn'
      ? `আমাকে চিঠি পাঠাও${url ? `\n${url}` : ''}`
      : `Send me an anonymous letter${url ? `\n${url}` : ''}`;
  const [copied, setCopied] = useState(false);
  const copyLink = () => {
    if (!link) return;
    Clipboard.setString(link);
    setCopied(true);
    Toast.success(L('Link copied. Share it and get Chithi', 'লিংক কপি হয়েছে। শেয়ার করো, চিঠি পাও'));
    setTimeout(() => setCopied(false), 1800);
  };
  /** Dark-mode overrides: the page goes dark, the paper notes stay paper. */
  const d = <K extends keyof typeof dk>(k: K): (typeof dk)[K] | null => (isDark ? dk[k] : null);
  const token = useAppSelector((s: any) => s.auth.token) as string | null;
  const activePage = useAppSelector((s: any) => s.auth.activePage) as { id: string | number; name?: string } | null;
  const pageId = route?.params?.pageId ?? (activePage ? activePage.id : null);
  const openId = route?.params?.id != null ? Number(route.params.id) : null;

  const [items, setItems] = useState<Chirkut[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const pagingRef = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  // "৫ মিনিট আগে" is now minus the sent time: redraw once a minute so it keeps counting while the list is open.
  const [nowTick, setNowTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setNowTick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);
  const [unread, setUnread] = useState(0);
  // Sent Chithi belong to the person, so a page's inbox has no Sent list.
  const [box, setBox] = useState<'inbox' | 'sent'>('inbox');
  const showSent = box === 'sent' && !pageId && !!token;
  const [link, setLink] = useState<string | null>(null);

  const load = useCallback(
    async (reset: boolean) => {
      if (!token) return;
      try {
        setLoadFailed(false);
        const res = await fetchChirkutInbox(token, { pageId, cursor: reset ? null : cursor, limit: 20 });
        setItems((prev) => (reset ? res.items : [...prev, ...res.items.filter((n) => !prev.some((p) => p.id === n.id))]));
        setCursor(res.nextCursor);
        setUnread(res.unread);
      } catch (e: any) {
        setLoadFailed(true);
        Toast.error(e?.message || `Could not load ${chirkutLabel}`);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [token, pageId, cursor, chirkutLabel],
  );

  useEffect(() => {
    setLoading(true);
    setItems([]);
    setCursor(null);
    void load(true);
    if (token) fetchChirkutSettings(token, pageId).then((s) => setLink(s.enabled && s.link ? s.link.replace(/\/chirkut(?=\/)/i, '/chithi') : null)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, pageId]);

  // Opened from a notification: open that note on its own screen (it fetches and marks it read).
  useEffect(() => {
    if (!token || !openId) return;
    setItems((prev) => prev.map((p) => (p.id === openId ? { ...p, read: true } : p)));
    navigation.navigate('ChirkutNote', { id: openId, link, sealed: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, openId]);

  // The tab badge mirrors this inbox's unread count.
  useEffect(() => {
    if (!loading) setChirkutUnread(unread);
  }, [unread, loading]);

  // As a tab the screen stays mounted, so refresh quietly each time it is shown
  // (new notes arrive while you are in Chats). The first visit retires the NEW tag.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      markChirkutTabSeen();
      if (!asTab) return;
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void load(true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [asTab, token, pageId]),
  );

  // A note opens on its own screen (branded card, Save / Share, gift, report).
  const show = (n: Chirkut, accept = false) => {
    // Only the first time: an unread letter is met in its envelope (not when going straight to accept a gift).
    // It stays unread until the envelope is opened, so backing out keeps it sealed.
    const sealed = !n.read && !accept;
    if (!n.read && !sealed && token) {
      setItems((prev) => prev.map((p) => (p.id === n.id ? { ...p, read: true } : p)));
      setUnread((u) => Math.max(0, u - 1));
      openChirkut(token, n.id).catch(() => undefined);
    }
    navigation.navigate('ChirkutNote', { note: sealed ? n : { ...n, read: true }, link, accept, sealed });
  };
  const startAccept = (n: Chirkut) => show(n, true);

  // The note screen reports back: removed (delete / report / block) or a new gift status.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(CHITHI_CHANGED_EVENT, (e: { id: number; removed?: boolean; opened?: boolean; gift?: { status: string } }) => {
      if (e.removed) setItems((prev) => prev.filter((p) => p.id !== e.id));
      else if (e.opened) {
        setItems((prev) => prev.map((p) => (p.id === e.id ? { ...p, read: true } : p)));
        setUnread((u) => Math.max(0, u - 1));
      }
      else if (e.gift) setItems((prev) => prev.map((p) => (p.id === e.id && p.gift ? { ...p, gift: { ...p.gift, status: e.gift!.status } } : p)));
    });
    return () => sub.remove();
  }, []);

  const cardW = (width - 16 * 3) / 2;

  const renderItem = ({ item, index }: { item: Chirkut; index: number }) => {
    // Unread: still sealed in its cover, nothing of the text shows until it's opened.
    if (!item.read) {
      return (
        <Pressable onPress={() => void show(item)} accessibilityRole="button" accessibilityLabel={L(`A sealed Chithi from ${item.sender ? item.sender.name : someone}, ${ago(item.createdAt, lang)}. Open it`, `${item.sender ? item.sender.name : someone} এর একটি বন্ধ চিঠি, ${ago(item.createdAt, lang)}। খুলতে ট্যাপ করো`)} testID={`chirkut-${item.id}`}>
          <SealedChithiTile
            width={cardW}
            height={196}
            index={index}
            dark={isDark}
            coverUrl={item.coverStyle?.paperUrl ?? item.themeStyle?.envelopeUrl ?? null}
            from={item.sender ? item.sender.name : someone}
            time={ago(item.createdAt, lang)}
            hasGift={Boolean(item.gift)}
            isReply={Boolean(item.replyTo)}
            lang={lang}
          />
        </Pressable>
      );
    }
    const t = paperLook(item.theme, item.themeStyle);
    // Line height follows the font: the hand fonts' tall letters spilled out of a fixed 26 and ran into the next card.
    const tileFont = chirkutFont(item.body, item.font);
    const tileSize = chirkutFontSize(tileFont) - 4;
    return (
      <Pressable
        onPress={() => void show(item)}
        style={[
          st.tile,
          { width: cardW, backgroundColor: t.cutout ? 'transparent' : t.paper, transform: [{ rotate: `${index % 2 ? 1.2 : -1.2}deg` }] },
          // Torn / burnt edges: the paper's own edge is the outline, no box or shadow around it.
          t.cutout && { shadowOpacity: 0, elevation: 0, paddingHorizontal: 22, paddingTop: 26 },
        ]}
        accessibilityRole="button"
        testID={`chirkut-${item.id}`}
      >
        {t.paperUrl ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 6, overflow: 'hidden' }]}>
            <FastImage source={{ uri: t.paperUrl }} style={StyleSheet.absoluteFill} resizeMode={t.cutout ? 'stretch' : 'cover'} />
          </View>
        ) : null}
        {t.tape ? <View style={[st.tape, { backgroundColor: t.tape }]} /> : null}
        {/* A letter design keeps its drawing on the tile, faded behind the words. */}
        {templateMeta(item.theme) ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 6, overflow: 'hidden', opacity: 0.55 }]}>
            <SvgXml xml={decorSvg(item.theme, cardW, 196) ?? '<svg/>'} width={cardW} height={196} />
          </View>
        ) : null}
        {!item.read ? <View style={st.dot} /> : null}
        <Text
          style={{ color: t.ink, fontFamily: tileFont, fontSize: tileSize, lineHeight: Math.round(tileSize * 1.6) }}
          numberOfLines={item.gift || item.replyTo ? 3 : 4}
        >
          {item.body}
        </Text>
        <Text style={[st.tileFrom, { color: t.ink + 'AA' }]} numberOfLines={1}>
          {item.sender ? `— ${item.sender.name}` : `— ${someone}`}
        </Text>
        {item.replyTo ? (
          <View style={st.tileReply}>
            <Reply size={13} color={t.ink} />
            <Text style={[st.tileReplyText, { color: t.ink }]} numberOfLines={1}>{L('Replied to your Chithi', 'তোমার চিঠির উত্তর')}</Text>
          </View>
        ) : (
          <Text style={[st.tileTime, { color: t.ink + '80' }]} numberOfLines={1}>
            {ago(item.createdAt, lang)}
          </Text>
        )}
        {item.gift ? (
          <View style={st.tileGift}>
            <Text style={st.tileGiftName} numberOfLines={1}>{`🎁 ${giftName(item.gift, lang)}`}</Text>
            {item.gift.status === 'AWAITING_ACCEPT' ? (
              <Pressable onPress={() => startAccept(item)} style={st.tileAccept} hitSlop={12} accessibilityRole="button" accessibilityLabel={L('Accept the gift', 'উপহারটা নাও')}>
                <Text style={st.tileAcceptText}>{L('Accept', 'নেবো')}</Text>
              </Pressable>
            ) : (
              <Text style={st.tileGiftState} numberOfLines={1}>{giftState(item.gift, lang).tone === 'good' ? '✓' : ''}</Text>
            )}
          </View>
        ) : null}
      </Pressable>
    );
  };

  const rightEl = (
    <>
        {link ? (
          // Your চিঠি link: tap to copy it (long-press to share it).
          <Pressable
            onPress={copyLink}
            onLongPress={() => void Share.share({ message: shareMessage(link) })}
            style={[st.copyLink, copied && st.copyLinkDone]}
            accessibilityRole="button"
            accessibilityLabel={L('Copy my Chithi link', 'আমার চিঠি লিংক কপি করো')}
            hitSlop={6}
          >
            {copied ? <Check size={18} color="#FFFFFF" strokeWidth={2.6} /> : <LinkIcon size={18} color={PINK} strokeWidth={2.4} />}
          </Pressable>
        ) : null}
        {/* Language: বাংলা (default) or English */}
        <View style={st.langSeg}>
          {(['bn', 'en'] as const).map((l) => (
            <Pressable key={l} onPress={() => setLang(l)} style={[st.langBtn, lang === l && st.langOn]} accessibilityRole="button" accessibilityState={{ selected: lang === l }}>
              <Text style={[st.langText, lang === l && { color: '#FFFFFF' }]}>{l === 'bn' ? 'বাং' : 'EN'}</Text>
            </Pressable>
          ))}
        </View>
    </>
  );
  const sub = activePage?.name || unread > 0 ? `${activePage?.name ? `${activePage.name}${unread > 0 ? ' · ' : ''}` : ''}${unread > 0 ? L(`${unread} new`, `${unread} নতুন`) : ''}` : undefined;
  const headerEl = asTab ? (
    <LargeTitleHeader title={chirkutLabel} right={rightEl} />
  ) : (
    <NavHeader title={chirkutLabel} subtitle={sub} onBack={() => navigation.goBack()} right={rightEl} />
  );
  const sortedItems = [...items].sort((x, y) => Number(x.read) - Number(y.read));
  const sealedCount = items.filter((n) => !n.read).length;
  const listHeader = (
    <View>
      {link ? (
        <Pressable
          onPress={copyLink}
          onLongPress={() => void Share.share({ message: shareMessage(link) })}
          style={{ marginHorizontal: 14, marginBottom: 14, borderRadius: 20, backgroundColor: colors.cardBg, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
          accessibilityRole="button"
          accessibilityLabel={L('Copy my Chithi link', 'আমার চিঠি লিংক কপি করো')}
        >
          <Text style={{ fontSize: 28 }}>🔗</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.textPrimary }} numberOfLines={1}>{link.replace(/^https?:\/\//, '')}</Text>
            <Text style={{ fontSize: 13, color: colors.textSecondary }}>{L('Share it so people can write to you', 'শেয়ার করো, চিঠি পাও')}</Text>
          </View>
          <Button title={L('Share', 'শেয়ার')} size="sm" onPress={() => void Share.share({ message: shareMessage(link) })} />
        </Pressable>
      ) : null}
      {sealedCount > 0 ? <SectionLabel>{L(`Sealed · ${sealedCount}`, `বন্ধ · ${sealedCount}`)}</SectionLabel> : null}
    </View>
  );

  return (
    <View style={[st.root, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      {headerEl}

      {!pageId ? (
        <View style={st.boxes} accessibilityRole="tablist">
          {(['inbox', 'sent'] as const).map(b => (
            <Pressable key={b} onPress={() => setBox(b)} style={[st.box, { backgroundColor: box === b ? colors.textPrimary : colors.cardBg }]} accessibilityRole="tab" accessibilityState={{ selected: box === b }} testID={`chithi-box-${b}`}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: box === b ? colors.background : colors.textPrimary }}>{b === 'inbox' ? L('Received', 'পেয়েছি') : L('Sent', 'পাঠিয়েছি')}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {showSent ? (
        <SentChithiList token={token!} lang={lang} ago={iso => ago(iso, lang)} onOpen={n => navigation.navigate('ChirkutNote', { note: n, link, sent: true })} />
      ) : loading ? (
        <View style={st.center}>
          <ActivityIndicator color={PINK} />
        </View>
      ) : (
        <FlatList
          data={sortedItems}
          ListHeaderComponent={listHeader}
          keyExtractor={(n) => String(n.id)}
          numColumns={2}
          columnWrapperStyle={{ gap: 16, paddingHorizontal: 16 }}
          contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 24, gap: 22, flexGrow: 1 }}
          renderItem={renderItem}
          extraData={nowTick}
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            // The ref closes the gap before the state update lands: a fast scroll fired this twice for one page.
            if (cursor && !loadingMore && !pagingRef.current) {
              pagingRef.current = true;
              setLoadingMore(true);
              void load(false).finally(() => {
                pagingRef.current = false;
              });
            }
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={PINK} />}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={PINK} style={{ marginVertical: 16 }} /> : null}
          ListEmptyComponent={
            loadFailed ? (
              <ErrorState
                title={L("Couldn't load", 'লোড করা যায়নি')}
                body={L('Check your connection and try again.', 'ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।')}
                onRetry={() => { setLoading(true); void load(true); }}
              />
            ) : (
            <View style={st.empty}>
              <WaxSeal size={64} />
              <Text style={[st.emptyTitle, d('emptyTitle')]}>{lang === 'bn' ? `এখনো কোনো ${chirkutLabel} আসেনি` : 'No letters yet'}</Text>
              <Text style={[st.emptySub, d('subtitle')]}>{lang === 'bn' ? 'বন্ধুরা যেন আপনার পরিচয় গোপন রেখে চিঠি পাঠাতে পারেন, সে জন্য লিংকটি শেয়ার করুন।' : `Share your ${chirkutLabel} link so friends can send you anonymous letters.`}</Text>
              {link ? (
                <Pressable onPress={() => void Share.share({ message: shareMessage(link) })} style={st.emptyBtn}>
                  <Text style={st.emptyBtnText}>{L('Share the link', 'লিংকটি শেয়ার করুন')}</Text>
                </Pressable>
              ) : (
                <Text style={[st.emptySub, d('subtitle')]}>{lang === 'bn' ? 'চিঠি বন্ধ আছে। Hopenity: Settings → Privacy থেকে চালু করুন।' : 'Chithi is off. Turn it on in Hopenity: Settings → Privacy.'}</Text>
              )}
            </View>
            )
          }
        />
      )}

    </View>
  );
};

export default ChirkutScreen;

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FBF7F2' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  title: { fontFamily: 'Galada-Regular', fontSize: 28, color: PINK, lineHeight: 48, paddingTop: 6, paddingLeft: 6, marginBottom: -6 },
  subtitle: { fontSize: 12.5, color: '#6B7280' },
  langSeg: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 15, padding: 2, marginLeft: 8, borderWidth: 1, borderColor: '#EFE7DC' },
  langBtn: { height: 26, paddingHorizontal: 8, borderRadius: 13, justifyContent: 'center' },
  langOn: { backgroundColor: '#1F2937' },
  langText: { fontSize: 11.5, fontWeight: '800', color: '#6B7280' },
  copyLink: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFE4EF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FFC9DC' },
  copyLinkDone: { backgroundColor: '#22A06B', borderColor: '#22A06B' },
  shareLink: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: PINK, borderRadius: 18, paddingHorizontal: 12, height: 34 },
  shareLinkText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  boxes: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  box: { height: 40, paddingHorizontal: 18, borderRadius: 20, justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // Same height for every card so a long note never pushes into its neighbours; the body is cut with an ellipsis.
  tile: { borderRadius: 6, padding: 14, paddingTop: 20, height: 196, overflow: 'visible', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  tape: { position: 'absolute', top: -6, alignSelf: 'center', width: 54, height: 14, borderRadius: 2, transform: [{ rotate: '-3deg' }] },
  dot: { position: 'absolute', top: 8, right: 8, width: 10, height: 10, borderRadius: 5, backgroundColor: PINK },
  tileFrom: { fontSize: 11.5, marginTop: 'auto', paddingTop: 8 },
  tileReply: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  tileReplyText: { fontSize: 11.5, fontWeight: '700', flexShrink: 1 },
  tileTime: { fontSize: 11, marginTop: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyTitle: { fontFamily: 'Galada-Regular', fontSize: 24, color: '#1F2937', marginTop: 10 },
  emptySub: { color: '#6B7280', fontSize: 13.5, textAlign: 'center', marginTop: 6 },
  emptyBtn: { marginTop: 18, backgroundColor: PINK, borderRadius: 22, paddingHorizontal: 22, height: 44, justifyContent: 'center' },
  emptyBtnText: { color: '#FFFFFF', fontFamily: 'Galada-Regular', fontSize: 18 },
  backdrop: { flex: 1, backgroundColor: 'rgba(17,17,24,0.72)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  noteScroll: { alignSelf: 'stretch', marginHorizontal: -20 },
  noteScrollBody: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  noteClose: {
    position: 'absolute',
    right: 16,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  capture: { padding: 22, backgroundColor: '#FBF7F2', borderRadius: 18, alignItems: 'center' },
  credit: { marginTop: 14, color: '#C2306A', fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  senderRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  senderImg: { width: 26, height: 26, borderRadius: 13, marginRight: 8 },
  senderName: { color: '#FFFFFF', fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 22, marginTop: 18 },
  action: { alignItems: 'center', gap: 4 },
  actionText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' },
  menu: { marginTop: 12, backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 4, minWidth: 200 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  menuText: { fontSize: 15, color: '#374151', fontWeight: '600' },
  tileGift: { flexDirection: 'row', alignItems: 'center', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.08)', gap: 6 },
  tileGiftName: { flex: 1, fontSize: 12, fontWeight: '700', color: '#7A2E10' },
  tileGiftState: { fontSize: 12, color: '#059669', fontWeight: '800' },
  tileAccept: { backgroundColor: PINK, borderRadius: 14, paddingHorizontal: 9, height: 28, justifyContent: 'center' },
  tileAcceptText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  giftCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, marginTop: 14, width: '100%', maxWidth: 444 },
  giftImg: { width: 58, height: 58, borderRadius: 12, backgroundColor: '#F3F4F6' },
  giftTitle: { fontFamily: 'Galada-Regular', fontSize: 17, color: '#1F2937' },
  giftStateText: { fontSize: 12.5, color: '#6B7280', marginTop: 1, fontWeight: '600' },
  giftAccept: { backgroundColor: PINK, borderRadius: 16, paddingHorizontal: 18, height: 34, justifyContent: 'center' },
  giftAcceptText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  giftDecline: { backgroundColor: '#F3F4F6', borderRadius: 16, paddingHorizontal: 14, height: 34, justifyContent: 'center' },
  giftDeclineText: { color: '#4B5563', fontWeight: '700', fontSize: 14 },
  sheetWrap: { width: '100%', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 460, backgroundColor: '#FFFFFF', borderRadius: 22, padding: 18 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontFamily: 'Galada-Regular', fontSize: 24, color: '#1F2937' },
  sheetGift: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF5F9', borderRadius: 14, padding: 10, marginTop: 8 },
  sheetGiftImg: { width: 48, height: 48, borderRadius: 10 },
  sheetGiftName: { fontSize: 15, fontWeight: '800', color: '#111827' },
  sheetGiftSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  fieldLabel: { fontSize: 12.5, color: '#4B5563', fontWeight: '700', marginBottom: 4 },
  field: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, paddingHorizontal: 12, height: 44, fontSize: 15, color: '#111827', backgroundColor: '#FAFAFA' },
  acceptBtn: { marginTop: 16, backgroundColor: PINK, borderRadius: 22, height: 48, alignItems: 'center', justifyContent: 'center' },
  acceptBtnText: { color: '#FFFFFF', fontFamily: 'Galada-Regular', fontSize: 20 },
});

const dk = StyleSheet.create({
  root: { backgroundColor: '#16130F' },
  subtitle: { color: '#A8A29E' },
  emptyTitle: { color: '#F5F0E8' },
  strong: { color: '#F5F0E8' },
  card: { backgroundColor: '#1F1B17' },
  sheetGift: { backgroundColor: '#2A1E24' },
  chip: { backgroundColor: '#2B2622' },
});
