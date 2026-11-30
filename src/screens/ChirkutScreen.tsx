/**
 * চিরকুট (Chirkut) inbox: notes people sent you (or the page you are using), newest first, more as you scroll.
 * Tap one to open it on its paper; save it to the gallery or share it as a picture; report or block the sender
 * (they are never named when the note is anonymous). Opened from the Chats tab chip, a notification, or Hopenity.
 * A note can come with a real gift: Accept (give a delivery address) or Decline, from the tile or the open note.
 * Not accepted in 7 days, or declined: the sender is refunded. The sender's contact is never shown here.
 */
import { CameraRoll } from '@react-native-camera-roll/camera-roll';
import FastImage from '@d11/react-native-fast-image';
import { ArrowLeft, Download, Flag, Gift, MoreVertical, Share2, Trash2, UserX, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { markChirkutTabSeen, setChirkutUnread } from '../services/chirkutBadge';
import { useAppTheme } from '../context/ThemeContext';
import { captureRef } from 'react-native-view-shot';
import { ChirkutPaper, CHIRKUT_THEMES, chirkutFont, chirkutFontSize, type ChirkutThemeKey } from '../components/chirkut/ChirkutPaper';
import { Toast } from '../components/Toast';
import { useAppSelector } from '../hooks/redux';
import {
  acceptChirkutGift,
  blockChirkutSender,
  declineChirkutGift,
  deleteChirkut,
  fetchChirkutInbox,
  fetchChirkutSettings,
  openChirkut,
  reportChirkut,
  type Chirkut,
  type ChirkutAddress,
  type ChirkutGift,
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

const giftName = (g: ChirkutGift) => g.item?.nameBn || g.item?.name || 'উপহার';
const daysLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000)) : null);
/** What the recipient sees about the gift's state. */
const giftState = (g: ChirkutGift): { text: string; tone: 'action' | 'good' | 'muted' } => {
  switch (g.status) {
    case 'AWAITING_ACCEPT': {
      const d = daysLeft(g.acceptBy);
      return { text: d != null ? `নিতে চাইলে Accept করো · ${d} দিন বাকি` : 'নিতে চাইলে Accept করো', tone: 'action' };
    }
    case 'ACCEPTED':
      return { text: 'Accepted · packing it for you', tone: 'good' };
    case 'SHIPPED':
      return { text: 'On the way to you 🚚', tone: 'good' };
    case 'DELIVERED':
      return { text: 'Delivered ✓', tone: 'good' };
    case 'DECLINED':
      return { text: 'You declined it · the sender was refunded', tone: 'muted' };
    case 'EXPIRED':
      return { text: 'Not accepted in time · the sender was refunded', tone: 'muted' };
    default:
      return { text: 'Cancelled', tone: 'muted' };
  }
};
const EMPTY_ADDRESS: ChirkutAddress = { name: '', phone: '', address: '', area: '', city: '', postcode: '', note: '' };
let lastAddress: ChirkutAddress | null = null;

const ChirkutScreen: React.FC<{ navigation: any; route: any; asTab?: boolean }> = ({ navigation, route, asTab }) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { isDark } = useAppTheme();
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
  const [refreshing, setRefreshing] = useState(false);
  const [unread, setUnread] = useState(0);
  const [link, setLink] = useState<string | null>(null);
  const [open, setOpen] = useState<Chirkut | null>(null);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<View>(null);
  /** The delivery-address form, shown inside the open-note sheet. */
  const [addressing, setAddressing] = useState(false);
  const [addr, setAddr] = useState<ChirkutAddress>(EMPTY_ADDRESS);
  const [giftBusy, setGiftBusy] = useState(false);

  const setGift = (id: number, status: string) => {
    const patch = (n: Chirkut) => (n.id === id && n.gift ? { ...n, gift: { ...n.gift, status } } : n);
    setItems((prev) => prev.map(patch));
    setOpen((o) => (o ? patch(o) : o));
  };

  const startAccept = (n: Chirkut) => {
    setOpen(n);
    setMenu(false);
    setAddr(lastAddress ?? EMPTY_ADDRESS);
    setAddressing(true);
    if (!n.read) void show(n);
  };

  const phoneOk = /^\+?[0-9][0-9\s-]{6,18}$/.test(addr.phone.trim());
  const addrOk = addr.name.trim().length > 1 && phoneOk && addr.address.trim().length > 5 && addr.area.trim().length > 1 && addr.city.trim().length > 1;

  const submitAccept = async () => {
    if (!open || !token || !addrOk || giftBusy) return;
    setGiftBusy(true);
    try {
      const clean: ChirkutAddress = {
        name: addr.name.trim(),
        phone: addr.phone.trim(),
        address: addr.address.trim(),
        area: addr.area.trim(),
        city: addr.city.trim(),
        postcode: addr.postcode?.trim() || undefined,
        note: addr.note?.trim() || undefined,
      };
      const r = await acceptChirkutGift(token, open.id, clean);
      lastAddress = { ...clean, note: '' };
      setGift(open.id, r?.status || 'ACCEPTED');
      setAddressing(false);
      Toast.success('উপহার নেওয়া হলো! শিগগিরই পৌঁছে যাবে 🎁');
    } catch (e: any) {
      Toast.error(e?.message || 'Could not accept it right now');
    } finally {
      setGiftBusy(false);
    }
  };

  const decline = (n: Chirkut) => {
    if (!token) return;
    Alert.alert('উপহারটা নেবে না?', "The sender gets their money back. They won't be told who you are, and your চিরকুট stays.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Decline',
        style: 'destructive',
        onPress: async () => {
          try {
            const r = await declineChirkutGift(token, n.id);
            setGift(n.id, r?.status || 'DECLINED');
            setAddressing(false);
            Toast.success('Declined');
          } catch (e: any) {
            Toast.error(e?.message || 'Could not do that right now');
          }
        },
      },
    ]);
  };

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
        <Text style={{ color: t.ink, fontFamily: chirkutFont(item.body, item.font), fontSize: chirkutFontSize(chirkutFont(item.body, item.font)) - 4, lineHeight: 26 }} numberOfLines={5}>
          {item.body}
        </Text>
        <Text style={[st.tileFrom, { color: t.ink + 'AA' }]} numberOfLines={1}>
          {item.sender ? `— ${item.sender.name}` : '— কেউ একজন'} · {ago(item.createdAt)}
        </Text>
        {item.gift ? (
          <View style={st.tileGift}>
            <Text style={st.tileGiftName} numberOfLines={1}>{`🎁 ${giftName(item.gift)}`}</Text>
            {item.gift.status === 'AWAITING_ACCEPT' ? (
              <Pressable onPress={() => startAccept(item)} style={st.tileAccept} hitSlop={6} accessibilityRole="button" accessibilityLabel="Accept the gift">
                <Text style={st.tileAcceptText}>Accept</Text>
              </Pressable>
            ) : (
              <Text style={st.tileGiftState} numberOfLines={1}>{giftState(item.gift).tone === 'good' ? '✓' : ''}</Text>
            )}
          </View>
        ) : null}
      </Pressable>
    );
  };

  return (
    <View style={[st.root, d('root'), { paddingTop: insets.top }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={st.header}>
        {asTab ? null : (
          <Pressable onPress={() => navigation.goBack()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
            <ArrowLeft size={24} color={isDark ? '#F3F4F6' : '#1F2937'} />
          </Pressable>
        )}
        <View style={{ flex: 1, marginLeft: asTab ? 4 : 12 }}>
          <Text style={st.title}>চিরকুট</Text>
          <Text style={[st.subtitle, d('subtitle')]}>{activePage?.name ? `${activePage.name} · ` : ''}{unread > 0 ? `${unread} নতুন` : 'Anonymous notes for you'}</Text>
        </View>
        {link ? (
          <Pressable onPress={() => void Share.share({ message: `আমাকে চিরকুট পাঠাও 💌\n${link}` })} style={st.shareLink} accessibilityRole="button">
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
              <Text style={[st.emptyTitle, d('emptyTitle')]}>এখনো কোনো চিরকুট নেই</Text>
              <Text style={[st.emptySub, d('subtitle')]}>Share your চিরকুট link so friends can write you anonymous notes.</Text>
              {link ? (
                <Pressable onPress={() => void Share.share({ message: `আমাকে চিরকুট পাঠাও 💌\n${link}` })} style={st.emptyBtn}>
                  <Text style={st.emptyBtnText}>লিংক শেয়ার করো</Text>
                </Pressable>
              ) : (
                <Text style={[st.emptySub, d('subtitle')]}>চিরকুট is off. Turn it on in Hopenity: Settings → Privacy.</Text>
              )}
            </View>
          }
        />
      )}

      <Modal visible={open != null} transparent animationType="fade" onRequestClose={() => (addressing ? setAddressing(false) : (setOpen(null), setMenu(false)))} statusBarTranslucent>
        <Pressable style={st.backdrop} onPress={() => { if (!addressing) { setOpen(null); setMenu(false); } }}>
          {open && addressing && open.gift ? (
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.sheetWrap}>
              <Pressable style={[st.sheet, d('card')]} onPress={() => undefined}>
                <View style={st.sheetHead}>
                  <Text style={[st.sheetTitle, d('strong')]}>কোথায় পাঠাবো?</Text>
                  <Pressable onPress={() => setAddressing(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                    <X size={22} color="#374151" />
                  </Pressable>
                </View>
                <View style={[st.sheetGift, d('sheetGift')]}>
                  {open.gift.item?.image ? <FastImage source={{ uri: open.gift.item.image }} style={st.sheetGiftImg} /> : <Text style={{ fontSize: 30 }}>🎁</Text>}
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={[st.sheetGiftName, d('strong')]}>{giftName(open.gift)}</Text>
                    <Text style={[st.sheetGiftSub, d('subtitle')]}>Free for you: the sender paid. Delivery address only goes to Hopenity's delivery team.</Text>
                  </View>
                </View>
                <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 360 }}>
                  <Field label="Full name" value={addr.name} onChange={(v) => setAddr({ ...addr, name: v })} auto="name" />
                  <Field label="Phone" value={addr.phone} onChange={(v) => setAddr({ ...addr, phone: v })} keyboard="phone-pad" auto="tel" bad={!!addr.phone.trim() && !phoneOk} />
                  <Field label="House, road, building" value={addr.address} onChange={(v) => setAddr({ ...addr, address: v })} multiline auto="street-address" />
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Field label="Area / thana" value={addr.area} onChange={(v) => setAddr({ ...addr, area: v })} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Field label="City / district" value={addr.city} onChange={(v) => setAddr({ ...addr, city: v })} />
                    </View>
                  </View>
                  <Field label="Postcode (optional)" value={addr.postcode ?? ''} onChange={(v) => setAddr({ ...addr, postcode: v })} keyboard="number-pad" auto="postal-code" />
                  <Field label="Note for the rider (optional)" value={addr.note ?? ''} onChange={(v) => setAddr({ ...addr, note: v })} />
                </ScrollView>
                <Pressable onPress={() => void submitAccept()} disabled={!addrOk || giftBusy} style={[st.acceptBtn, { opacity: !addrOk || giftBusy ? 0.45 : 1 }]} accessibilityRole="button" testID="chirkut-gift-confirm">
                  {giftBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={st.acceptBtnText}>উপহারটা নেবো</Text>}
                </Pressable>
              </Pressable>
            </KeyboardAvoidingView>
          ) : open ? (
            <Pressable onPress={() => setMenu(false)} style={{ alignItems: 'center' }}>
              {/* What gets saved / shared: the note on a soft background with the HopeChat credit. */}
              <View ref={cardRef} collapsable={false} style={st.capture}>
                <ChirkutPaper
                  theme={open.theme as ChirkutThemeKey}
                  font={open.font}
                  text={open.body}
                  from={open.sender ? open.sender.name : 'কেউ একজন'}
                  fromImage={open.sender?.image ?? null}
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
              {open.gift ? (
                <View style={[st.giftCard, d('card')]}>
                  {open.gift.item?.image ? (
                    <FastImage source={{ uri: open.gift.item.image }} style={st.giftImg} />
                  ) : (
                    <View style={[st.giftImg, { alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF4E6' }]}>
                      <Gift size={26} color={PINK} />
                    </View>
                  )}
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[st.giftTitle, d('strong')]} numberOfLines={1}>{`সাথে একটা উপহার: ${giftName(open.gift)}`}</Text>
                    <Text style={[st.giftStateText, giftState(open.gift).tone === 'good' && { color: '#059669' }, giftState(open.gift).tone === 'action' && { color: '#C2306A' }]}>
                      {giftState(open.gift).text}
                    </Text>
                    {open.gift.status === 'AWAITING_ACCEPT' ? (
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                        <Pressable onPress={() => startAccept(open)} style={st.giftAccept} accessibilityRole="button" testID="chirkut-gift-accept">
                          <Text style={st.giftAcceptText}>Accept</Text>
                        </Pressable>
                        <Pressable onPress={() => decline(open)} style={[st.giftDecline, d('chip')]} accessibilityRole="button">
                          <Text style={[st.giftDeclineText, d('subtitle')]}>Decline</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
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
                <View style={[st.menu, d('card')]}>
                  <Pressable onPress={() => act('delete')} style={st.menuRow}>
                    <Trash2 size={18} color="#374151" />
                    <Text style={[st.menuText, d('strong')]}>Delete</Text>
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

const Field = ({
  label,
  value,
  onChange,
  keyboard,
  multiline,
  auto,
  bad,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  keyboard?: 'phone-pad' | 'number-pad';
  multiline?: boolean;
  auto?: any;
  bad?: boolean;
}) => (
  <View style={{ marginTop: 10 }}>
    <Text style={st.fieldLabel}>{label}</Text>
    <TextInput
      value={value}
      onChangeText={onChange}
      keyboardType={keyboard}
      multiline={multiline}
      autoComplete={auto}
      maxLength={multiline ? 240 : 80}
      style={[st.field, multiline && { height: 70, textAlignVertical: 'top', paddingTop: 10 }, bad && { borderColor: '#F87171' }]}
      placeholderTextColor="#9CA3AF"
    />
  </View>
);

export default ChirkutScreen;

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FBF7F2' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  title: { fontFamily: 'Galada-Regular', fontSize: 28, color: PINK, lineHeight: 48, paddingTop: 6, paddingLeft: 6, marginBottom: -6 },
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
  tileGift: { flexDirection: 'row', alignItems: 'center', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.08)', gap: 6 },
  tileGiftName: { flex: 1, fontSize: 12, fontWeight: '700', color: '#7A2E10' },
  tileGiftState: { fontSize: 12, color: '#059669', fontWeight: '800' },
  tileAccept: { backgroundColor: PINK, borderRadius: 12, paddingHorizontal: 10, height: 24, justifyContent: 'center' },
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
