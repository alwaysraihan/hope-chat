/**
 * চিরকুট (Chirkut) inbox: notes people sent you (or the page you are using), newest first, more as you scroll.
 * Tap one to open it on its paper; save it to the gallery or share it as a picture; report or block the sender
 * (they are never named when the note is anonymous). Opened from the Chats tab chip, a notification, or Hopenity.
 */
import { CameraRoll } from '@react-native-camera-roll/camera-roll';
import FastImage from '@d11/react-native-fast-image';
import { ArrowLeft, Download, Flag, MoreVertical, Share2, Trash2, UserX } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import { ChirkutPaper, CHIRKUT_THEMES, chirkutFont, type ChirkutThemeKey } from '../components/chirkut/ChirkutPaper';
import { Toast } from '../components/Toast';
import { useAppSelector } from '../hooks/redux';
import {
  blockChirkutSender,
  deleteChirkut,
  fetchChirkutInbox,
  fetchChirkutSettings,
  openChirkut,
  reportChirkut,
  type Chirkut,
} from '../services/chirkutService';

const PINK = '#FF4E8C';

const ago = (iso: string) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'এইমাত্র';
  if (s < 3600) return `${Math.round(s / 60)} মিনিট আগে`;
  if (s < 86400) return `${Math.round(s / 3600)} ঘণ্টা আগে`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} দিন আগে`;
  return new Date(iso).toLocaleDateString();
};

const ChirkutScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const token = useAppSelector((s: any) => s.auth.token) as string | null;
  const activePage = useAppSelector((s: any) => s.auth.activePage) as { id: string | number; name?: string } | null;
  const pageId = route?.params?.pageId ?? (activePage ? activePage.id : null);
  const openId = route?.params?.id != null ? Number(route.params.id) : null;

  const [items, setItems] = useState<Chirkut[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [unread, setUnread] = useState(0);
  const [link, setLink] = useState<string | null>(null);
  const [open, setOpen] = useState<Chirkut | null>(null);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<View>(null);

  const load = useCallback(
    async (reset: boolean) => {
      if (!token) return;
      try {
        const res = await fetchChirkutInbox(token, { pageId, cursor: reset ? null : cursor, limit: 20 });
        setItems((prev) => (reset ? res.items : [...prev, ...res.items.filter((n) => !prev.some((p) => p.id === n.id))]));
        setCursor(res.nextCursor);
        setUnread(res.unread);
      } catch (e: any) {
        Toast.error(e?.message || 'Could not load চিরকুট');
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [token, pageId, cursor],
  );

  useEffect(() => {
    setLoading(true);
    setItems([]);
    setCursor(null);
    void load(true);
    if (token) fetchChirkutSettings(token, pageId).then((s) => setLink(s.enabled ? s.link : null)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, pageId]);

  // Opened from a notification: show that note.
  useEffect(() => {
    if (!token || !openId) return;
    openChirkut(token, openId)
      .then((n) => {
        setOpen(n);
        setItems((prev) => prev.map((p) => (p.id === n.id ? { ...p, read: true } : p)));
      })
      .catch(() => undefined);
  }, [token, openId]);

  const show = async (n: Chirkut) => {
    setOpen(n);
    if (!n.read && token) {
      setItems((prev) => prev.map((p) => (p.id === n.id ? { ...p, read: true } : p)));
      setUnread((u) => Math.max(0, u - 1));
      openChirkut(token, n.id).catch(() => undefined);
    }
  };

  const snapshot = async () => captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });

  const download = async () => {
    try {
      setBusy(true);
      const uri = await snapshot();
      await CameraRoll.save(uri, { type: 'photo', album: 'HopeChat' });
      Toast.success('চিরকুট saved to your gallery');
    } catch {
      Toast.error('Could not save it. Allow photo access and try again.');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    try {
      setBusy(true);
      const uri = await snapshot();
      if (Platform.OS === 'ios') {
        await Share.share({ url: uri, message: link ? `আমার চিরকুট 💌 তুমিও পাঠাও: ${link}` : 'আমার চিরকুট 💌' });
      } else {
        // Android's share sheet takes text only here: save the picture first, then share with the link.
        await CameraRoll.save(uri, { type: 'photo', album: 'HopeChat' });
        Toast.success('Saved to gallery. Share the picture from there!');
        await Share.share({ message: link ? `আমার চিরকুট 💌 তুমিও পাঠাও: ${link}` : 'আমার চিরকুট 💌' });
      }
    } catch {
      // closed
    } finally {
      setBusy(false);
    }
  };

  const act = (kind: 'delete' | 'report' | 'block') => {
    if (!open || !token) return;
    const n = open;
    const copy = {
      delete: ['Delete this চিরকুট?', 'It is removed from your inbox.', 'Delete'],
      report: ['Report this চিরকুট?', 'It is removed and our team reviews it. The sender is not told.', 'Report'],
      block: ['Block the sender?', 'They can not send you চিরকুট any more. You still won\'t see who it is.', 'Block'],
    }[kind];
    Alert.alert(copy[0], copy[1], [
      { text: 'Cancel', style: 'cancel' },
      {
        text: copy[2],
        style: 'destructive',
        onPress: async () => {
          try {
            if (kind === 'delete') await deleteChirkut(token, n.id);
            else if (kind === 'report') await reportChirkut(token, n.id);
            else await blockChirkutSender(token, n.id);
            setItems((prev) => prev.filter((p) => p.id !== n.id));
            setOpen(null);
            setMenu(false);
            Toast.success(kind === 'delete' ? 'Deleted' : kind === 'report' ? 'Reported. Thank you.' : 'Sender blocked');
          } catch (e: any) {
            Toast.error(e?.message || 'Could not do that right now');
          }
        },
      },
    ]);
  };

  const cardW = (width - 16 * 3) / 2;

  const renderItem = ({ item, index }: { item: Chirkut; index: number }) => {
    const t = CHIRKUT_THEMES[item.theme as ChirkutThemeKey] ?? CHIRKUT_THEMES.paper;
    return (
      <Pressable
        onPress={() => void show(item)}
        style={[st.tile, { width: cardW, backgroundColor: t.paper, transform: [{ rotate: `${index % 2 ? 1.2 : -1.2}deg` }] }]}
        accessibilityRole="button"
        testID={`chirkut-${item.id}`}
      >
        <View style={[st.tape, { backgroundColor: t.tape }]} />
        {!item.read ? <View style={st.dot} /> : null}
        <Text style={{ color: t.ink, fontFamily: chirkutFont(item.body), fontSize: chirkutFont(item.body) === 'Galada-Regular' ? 16 : 20, lineHeight: 26 }} numberOfLines={5}>
          {item.body}
        </Text>
        <Text style={[st.tileFrom, { color: t.ink + 'AA' }]} numberOfLines={1}>
          {item.sender ? `— ${item.sender.name}` : '— কেউ একজন'} · {ago(item.createdAt)}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[st.root, { paddingTop: insets.top }]}>
      <View style={st.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
          <ArrowLeft size={24} color="#1F2937" />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={st.title}>চিরকুট</Text>
          <Text style={st.subtitle}>{activePage?.name ? `${activePage.name} · ` : ''}{unread > 0 ? `${unread} নতুন` : 'Anonymous notes for you'}</Text>
        </View>
        {link ? (
          <Pressable onPress={() => void Share.share({ message: `আমাকে একটা চিরকুট পাঠাও, নাম গোপন থাকবে 💌\n${link}` })} style={st.shareLink} accessibilityRole="button">
            <Share2 size={16} color="#FFFFFF" />
            <Text style={st.shareLinkText}>Get more</Text>
          </Pressable>
        ) : null}
      </View>

      {loading ? (
        <View style={st.center}>
          <ActivityIndicator color={PINK} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => String(n.id)}
          numColumns={2}
          columnWrapperStyle={{ gap: 16, paddingHorizontal: 16 }}
          contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 24, gap: 16, flexGrow: 1 }}
          renderItem={renderItem}
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (cursor && !loadingMore) {
              setLoadingMore(true);
              void load(false);
            }
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={PINK} />}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={PINK} style={{ marginVertical: 16 }} /> : null}
          ListEmptyComponent={
            <View style={st.empty}>
              <Text style={{ fontSize: 54 }}>💌</Text>
              <Text style={st.emptyTitle}>এখনো কোনো চিরকুট নেই</Text>
              <Text style={st.emptySub}>Share your চিরকুট link so friends can write you anonymous notes.</Text>
              {link ? (
                <Pressable onPress={() => void Share.share({ message: `আমাকে একটা চিরকুট পাঠাও, নাম গোপন থাকবে 💌\n${link}` })} style={st.emptyBtn}>
                  <Text style={st.emptyBtnText}>লিংক শেয়ার করো</Text>
                </Pressable>
              ) : (
                <Text style={st.emptySub}>চিরকুট is off. Turn it on in Hopenity: Settings → Privacy.</Text>
              )}
            </View>
          }
        />
      )}

      <Modal visible={open != null} transparent animationType="fade" onRequestClose={() => { setOpen(null); setMenu(false); }} statusBarTranslucent>
        <Pressable style={st.backdrop} onPress={() => { setOpen(null); setMenu(false); }}>
          {open ? (
            <Pressable onPress={() => setMenu(false)} style={{ alignItems: 'center' }}>
              {/* What gets saved / shared: the note on a soft background with the HopeChat credit. */}
              <View ref={cardRef} collapsable={false} style={st.capture}>
                <ChirkutPaper
                  theme={open.theme as ChirkutThemeKey}
                  text={open.body}
                  from={open.sender ? open.sender.name : 'কেউ একজন'}
                  width={Math.min(width - 64, 400)}
                  minHeight={240}
                />
                <Text style={st.credit}>চিরকুট · HopeChat by Hopenity</Text>
              </View>
              {open.sender ? (
                <View style={st.senderRow}>
                  {open.sender.image ? <FastImage source={{ uri: open.sender.image }} style={st.senderImg} /> : null}
                  <Text style={st.senderName}>{open.sender.name}{open.sender.username ? `  @${open.sender.username}` : ''}</Text>
                </View>
              ) : null}
              <View style={st.actions}>
                <Pressable onPress={() => void download()} disabled={busy} style={st.action} accessibilityRole="button">
                  <Download size={20} color="#FFFFFF" />
                  <Text style={st.actionText}>Save</Text>
                </Pressable>
                <Pressable onPress={() => void share()} disabled={busy} style={st.action} accessibilityRole="button">
                  <Share2 size={20} color="#FFFFFF" />
                  <Text style={st.actionText}>Share</Text>
                </Pressable>
                <Pressable onPress={() => setMenu((m) => !m)} style={st.action} accessibilityRole="button">
                  <MoreVertical size={20} color="#FFFFFF" />
                  <Text style={st.actionText}>More</Text>
                </Pressable>
              </View>
              {menu ? (
                <View style={st.menu}>
                  <Pressable onPress={() => act('delete')} style={st.menuRow}>
                    <Trash2 size={18} color="#374151" />
                    <Text style={st.menuText}>Delete</Text>
                  </Pressable>
                  <Pressable onPress={() => act('report')} style={st.menuRow}>
                    <Flag size={18} color="#DC2626" />
                    <Text style={[st.menuText, { color: '#DC2626' }]}>Report</Text>
                  </Pressable>
                  <Pressable onPress={() => act('block')} style={st.menuRow}>
                    <UserX size={18} color="#DC2626" />
                    <Text style={[st.menuText, { color: '#DC2626' }]}>Block sender</Text>
                  </Pressable>
                </View>
              ) : null}
              {busy ? <ActivityIndicator color="#FFFFFF" style={{ marginTop: 10 }} /> : null}
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
};

export default ChirkutScreen;

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FBF7F2' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  title: { fontFamily: 'Galada-Regular', fontSize: 28, color: PINK, lineHeight: 36 },
  subtitle: { fontSize: 12.5, color: '#6B7280' },
  shareLink: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: PINK, borderRadius: 18, paddingHorizontal: 12, height: 34 },
  shareLinkText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tile: { borderRadius: 6, padding: 14, paddingTop: 20, minHeight: 150, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  tape: { position: 'absolute', top: -6, alignSelf: 'center', width: 54, height: 14, borderRadius: 2, transform: [{ rotate: '-3deg' }] },
  dot: { position: 'absolute', top: 8, right: 8, width: 10, height: 10, borderRadius: 5, backgroundColor: PINK },
  tileFrom: { fontSize: 11.5, marginTop: 'auto', paddingTop: 8 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyTitle: { fontFamily: 'Galada-Regular', fontSize: 24, color: '#1F2937', marginTop: 10 },
  emptySub: { color: '#6B7280', fontSize: 13.5, textAlign: 'center', marginTop: 6 },
  emptyBtn: { marginTop: 18, backgroundColor: PINK, borderRadius: 22, paddingHorizontal: 22, height: 44, justifyContent: 'center' },
  emptyBtnText: { color: '#FFFFFF', fontFamily: 'Galada-Regular', fontSize: 18 },
  backdrop: { flex: 1, backgroundColor: 'rgba(17,17,24,0.72)', alignItems: 'center', justifyContent: 'center', padding: 20 },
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
});
