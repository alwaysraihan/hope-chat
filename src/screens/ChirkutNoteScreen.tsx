/**
 * One চিঠি, on its own screen (was a modal over the list).
 *
 * The middle card is what Save / Share produce: a Hopenity-branded picture (logo, the paper, and a
 * "send me a চিঠি" strip with the person's own link), so a share on Facebook or WhatsApp looks good
 * and brings people back. Gift accept / decline and delete / report / block live here too; the list
 * hears about changes through CHITHI_CHANGED_EVENT.
 */
import { CameraRoll } from '@react-native-camera-roll/camera-roll';
import FastImage from '@d11/react-native-fast-image';
import { Download, Flag, Gift, ImagePlus, MoreVertical, Reply, Share2, Trash2, UserX, X } from 'lucide-react-native';
import { NavHeader, IconButton, Button } from '../ui';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  DeviceEventEmitter,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import RNShare from 'react-native-share';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import { ChirkutPaper, paperLook, type ChirkutThemeKey } from '../components/chirkut/ChirkutPaper';
import ChithiUnfold from '../components/chirkut/ChithiUnfold';
import { letterDate } from '../components/chirkut/chithiTemplates';
import ChithiEnvelope from '../components/chirkut/ChithiEnvelope';
import { LIGHT_FADE_MS, useLightMotion } from '../components/chirkut/useLightMotion';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Toast } from '../components/Toast';
import { CHITHI_CHANGED_EVENT } from '../services/chithiEvents';
import { useAppTheme } from '../context/ThemeContext';
import { useChithiLang, type ChithiLang } from '../services/chithiLang';
import { useAppSelector } from '../hooks/redux';
import {
  acceptChirkutGift,
  blockChirkutSender,
  declineChirkutGift,
  deleteChirkut,
  openChirkut,
  reportChirkut,
  type Chirkut,
  type ChirkutAddress,
  type ChirkutGift,
} from '../services/chirkutService';

import { Dialog } from '../components/AppDialog';
const PINK = '#FF4E8C';
const HOPENITY_ICON = require('../assets/hopenity.png');


const giftName = (g: ChirkutGift, lang: ChithiLang = 'bn') =>
  (lang === 'en' ? g.item?.name || g.item?.nameBn : g.item?.nameBn || g.item?.name) || (lang === 'en' ? 'Gift' : 'উপহার');
const daysLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000)) : null);
const giftState = (g: ChirkutGift, lang: ChithiLang = 'bn'): { text: string; tone: 'action' | 'good' | 'muted' } => {
  const L = (en: string, bn: string) => (lang === 'en' ? en : bn);
  switch (g.status) {
    case 'AWAITING_ACCEPT': {
      const d = daysLeft(g.acceptBy);
      return { text: d != null ? L(`Tap Accept to take it · ${d} days left`, `নিতে চাইলে Accept করো · ${d} দিন বাকি`) : L('Tap Accept to take it', 'নিতে চাইলে Accept করো'), tone: 'action' };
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
/** Width of the saved / shared picture (points; rendered at the screen's scale). */
const SHARE_W = 400;

/** The pink-to-gold "আমাকে চিঠি পাঠাও" strip with the person's link. */
const CtaStrip = ({ width, link, radius, lang }: { width: number; link: string; radius: number; lang: ChithiLang }) => (
  <View style={[s.ctaStrip, { width, borderRadius: radius }]}>
    <LinearGradient colors={[PINK, '#F59E0B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
    <Text style={s.ctaTitle}>{lang === 'en' ? 'Write me a Chithi' : 'আমাকে চিঠি পাঠাও'}</Text>
    <Text style={s.ctaLink} numberOfLines={1}>{link}</Text>
  </View>
);

const EMPTY_ADDRESS: ChirkutAddress = { name: '', phone: '', address: '', area: '', city: '', postcode: '', note: '' };
let lastAddress: ChirkutAddress | null = null;

const ChirkutNoteScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { isDark } = useAppTheme();
  const { lang, setLang } = useChithiLang();
  const L = (en: string, bn: string) => (lang === 'en' ? en : bn);
  const someone = L('Someone', 'একজন অচেনা মানুষ');
  const token = useAppSelector((s: any) => s.auth.token) as string | null;
  const label = lang === 'bn' ? 'চিঠি' : 'Chithi';
  const link: string | null = route?.params?.link ?? null;
  const shortLink = link ? link.replace(/^https?:\/\/(www\.)?/, '') : 'hopenity.com';

  const [note, setNote] = useState<Chirkut | null>(route?.params?.note ?? null);
  // An unread চিঠি arrives sealed in its cover and opens like a real letter.
  // Reduced motion / older phones: no envelope and no unfolding, just a short fade to the open letter.
  const { light } = useLightMotion();
  const [sealed, setSealed] = useState<boolean>(route?.params?.sealed === true && !light);
  /** Set when the envelope has just been opened: the letter then unfolds from four parts. */
  const [unfolding, setUnfolding] = useState(false);
  const [holdEnvelope, setHoldEnvelope] = useState(false);
  const spotRef = useRef<View>(null);
  /** Where and how big the letter opens: filled when the envelope asks. */
  const spot = useRef<{ h: number; fit: number } | null>(null);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [addressing, setAddressing] = useState<boolean>(!!route?.params?.accept);
  const [addr, setAddr] = useState<ChirkutAddress>(lastAddress ?? EMPTY_ADDRESS);
  const [giftBusy, setGiftBusy] = useState(false);
  const cardRef = useRef<View>(null);

  // Opened by id (a notification): fetch it, which also marks it read.
  useEffect(() => {
    const id = route?.params?.id;
    if (note || !token || id == null) return;
    openChirkut(token, Number(id))
      .then(setNote)
      .catch((e: any) => Toast.error(e?.message || `Could not open this ${label}`));
  }, [route?.params?.id, token, note, label]);

  // The light path skips the envelope, so the letter counts as read as soon as it is shown.
  useEffect(() => {
    if (!light || route?.params?.sealed !== true || !note || note.read || !token) return;
    openChirkut(token, note.id).catch(() => undefined);
    setNote((cur) => (cur ? { ...cur, read: true } : cur));
    DeviceEventEmitter.emit(CHITHI_CHANGED_EVENT, { id: note.id, opened: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [light, note?.id]);

  const setGiftStatus = (status: string) => {
    setNote((n) => (n && n.gift ? { ...n, gift: { ...n.gift, status } } : n));
    if (note) DeviceEventEmitter.emit(CHITHI_CHANGED_EVENT, { id: note.id, gift: { status } });
  };

  const phoneOk = /^\+?[0-9][0-9\s-]{6,18}$/.test(addr.phone.trim());
  const addrOk =
    addr.name.trim().length > 1 && phoneOk && addr.address.trim().length > 5 && addr.area.trim().length > 1 && addr.city.trim().length > 1;

  const submitAccept = async () => {
    if (!note || !token || !addrOk || giftBusy) return;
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
      const r = await acceptChirkutGift(token, note.id, clean);
      lastAddress = { ...clean, note: '' };
      setGiftStatus(r?.status || 'ACCEPTED');
      setAddressing(false);
      Toast.success(L('Gift accepted! It will reach you soon 🎁', 'উপহার নেওয়া হলো! শিগগিরই পৌঁছে যাবে 🎁'));
    } catch (e: any) {
      Toast.error(e?.message || 'Could not accept it right now');
    } finally {
      setGiftBusy(false);
    }
  };

  const decline = () => {
    if (!token || !note) return;
    Dialog.alert(L("Don't want the gift?", 'উপহারটা নেবে না?'), L(`The sender gets their money back. They won't be told who you are, and your ${label} stays.`, 'পাঠানো মানুষ টাকা ফেরত পাবে। তুমি কে তা জানানো হবে না, আর চিঠিটা থাকবে।'), [
      { text: L('Cancel', 'বাতিল'), style: 'cancel' },
      {
        text: L('Decline', 'নেবো না'),
        style: 'destructive',
        onPress: async () => {
          try {
            const r = await declineChirkutGift(token, note.id);
            setGiftStatus(r?.status || 'DECLINED');
            Toast.success('Declined');
          } catch (e: any) {
            Toast.error(e?.message || 'Could not do that right now');
          }
        },
      },
    ]);
  };

  const snapshot = () => captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });

  const download = async () => {
    try {
      setBusy(true);
      await CameraRoll.save(await snapshot(), { type: 'photo', album: 'HopeChat' });
      Toast.success(lang === 'bn' ? 'চিঠি গ্যালারিতে সেভ হয়েছে' : 'Chithi saved to your gallery');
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
      await RNShare.open({
        url: uri.startsWith('file://') ? uri : `file://${uri}`,
        type: 'image/png',
        filename: `chithi-${note?.id ?? 'note'}.png`,
        message: lang === 'bn' ? `আমাকে চিঠি পাঠাও${link ? `\n${link}` : ''}` : `Send me an anonymous letter${link ? `\n${link}` : ''}`,
        failOnCancel: false,
      });
    } catch {
      Toast.error(lang === 'bn' ? 'শেয়ার করা গেল না, আবার চেষ্টা করো' : 'Could not share it. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  /** The same picture as Share, handed to the story composer as its photo. */
  const shareToStory = async () => {
    try {
      setBusy(true);
      const uri = await snapshot();
      navigation.navigate('CreateStory', { initialImageUri: uri.startsWith('file://') ? uri : `file://${uri}` });
    } catch {
      Toast.error(L('Could not make the picture. Please try again.', 'ছবি বানানো গেল না, আবার চেষ্টা করো'));
    } finally {
      setBusy(false);
    }
  };

  const act = (kind: 'delete' | 'report' | 'block') => {
    if (!note || !token) return;
    setMenu(false);
    const copy = {
      delete: [`Delete this ${label}?`, 'It is removed from your inbox.', 'Delete'],
      report: [`Report this ${label}?`, 'It is removed and our team reviews it within 24 hours. The sender is not told.', 'Report'],
      block: ['Block the sender?', `They can not send you ${label} any more. You still won't see who it is.`, 'Block'],
    }[kind];
    Dialog.alert(copy[0], copy[1], [
      { text: 'Cancel', style: 'cancel' },
      {
        text: copy[2],
        style: 'destructive',
        onPress: async () => {
          try {
            if (kind === 'delete') await deleteChirkut(token, note.id);
            else if (kind === 'report') await reportChirkut(token, note.id);
            else await blockChirkutSender(token, note.id);
            DeviceEventEmitter.emit(CHITHI_CHANGED_EVENT, { id: note.id, removed: true });
            Toast.success(kind === 'delete' ? 'Deleted' : kind === 'report' ? 'Reported. Thank you.' : 'Sender blocked');
            navigation.goBack();
          } catch (e: any) {
            Toast.error(e?.message || 'Could not do that right now');
          }
        },
      },
    ]);
  };

  const bg = isDark ? '#16130F' : '#FBF7F2';
  const ink = isDark ? '#F5F0E8' : '#1F2937';
  const sub = isDark ? '#A8A29E' : '#6B7280';
  const cardW = Math.min(width - 24, 460);
  const paper = () =>
    note ? (
      <ChirkutPaper
        theme={note.theme as ChirkutThemeKey}
        themeStyle={note.themeStyle ?? null}
        font={note.font}
        text={note.body}
        greeting={note.greeting ?? ''}
        from={note.sender ? note.sender.name : someone}
        lang={lang}
        fromImage={note.sender?.image ?? null}
        date={note.createdAt ? letterDate(lang, new Date(note.createdAt)) : null}
        width={cardW}
        minHeight={260}
        tilt={0}
      />
    ) : null;
  const findSpot = (cb: (t: { cx: number; cy: number; w: number; h: number } | null) => void) => {
    if (!spotRef.current) return cb(null);
    spotRef.current.measureInWindow((x, y, w, h) => {
      if (!h) return cb(null);
      // Room above the Save / Share bar; a long letter opens smaller, then grows.
      const fit = Math.min(1, Math.max(0.45, (height - y - insets.bottom - 96) / h));
      spot.current = { h: Math.ceil(h), fit };
      cb({ cx: x + w / 2, cy: y + (fit * h) / 2, w: (fit * w) / 2, h: (fit * h) / 2 });
    });
  };

  return (
    <View style={[s.root, { backgroundColor: bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <NavHeader
        title={label}
        onBack={() => navigation.goBack()}
        right={
          <>
        <View style={s.langSeg}>
          {(['bn', 'en'] as const).map((l) => (
            <Pressable key={l} onPress={() => setLang(l)} style={[s.langBtn, lang === l && s.langOn]} accessibilityRole="button" accessibilityState={{ selected: lang === l }}>
              <Text style={[s.langText, lang === l && { color: '#FFFFFF' }]}>{l === 'bn' ? 'বাং' : 'EN'}</Text>
            </Pressable>
          ))}
        </View>
            <IconButton icon={<MoreVertical size={22} color={ink} />} onPress={() => setMenu((m) => !m)} label="More" />
          </>
        }
      />


      {!note ? (
        <View style={s.center}>
          <ActivityIndicator color={PINK} />
        </View>
      ) : (
        <View style={s.stage}>
          {/* A warm desk under the letter and its envelope. */}
          {!isDark ? <LinearGradient colors={['#F4ECE1', '#E9DDCC', '#E2D3BF']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} /> : null}
          {/* While sealed: the letter laid out invisibly where it will open, so the envelope knows where to put it. */}
          {sealed ? (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.unseen]}>
              <View style={s.body}>
                <View ref={spotRef} collapsable={false}>
                  {paper()}
                </View>
              </View>
            </View>
          ) : (
        <Animated.ScrollView
          entering={spot.current ? undefined : FadeIn.duration(LIGHT_FADE_MS)}
          contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 110 }]}
          showsVerticalScrollIndicator={false}
        >
          {/* What Save / Share produce: a branded card, not just the paper. */}
          {/* In the app: just the paper, full width and straight. The "send me one" strip is only on the saved / shared picture. */}
          {/* Just out of its envelope: the letter comes folded in four and opens. */}
          <ChithiUnfold
            play={unfolding}
            width={cardW}
            initialHeight={unfolding ? spot.current?.h ?? 0 : 0}
            fit={spot.current?.fit ?? 1}
            backColor={paperLook(note.theme, note.themeStyle ?? null).paper}
            tornEdge={paperLook(note.theme, note.themeStyle ?? null).cutout}
            onDone={() => setUnfolding(false)}
            renderPaper={paper}
          />

          {note.replyTo ? (
            <View style={[s.quote, { width: cardW, backgroundColor: isDark ? '#1F1B17' : '#FFFFFF', borderLeftColor: PINK }]} accessible accessibilityLabel={`${L('Reply to your Chithi', 'তোমার চিঠির উত্তর')}: ${note.replyTo.excerpt}`}>
              <Text style={[s.quoteHead, { color: sub }]}>{L('Reply to your Chithi', 'তোমার চিঠির উত্তর')}</Text>
              <Text style={[s.quoteText, { color: ink }]} numberOfLines={2}>{note.replyTo.excerpt}</Text>
            </View>
          ) : null}

          {note.sender ? (
            <View style={s.senderRow}>
              {note.sender.image ? <FastImage source={{ uri: note.sender.image }} style={s.senderImg} /> : null}
              <Text style={[s.senderName, { color: ink }]}>
                {note.sender.name}
                {note.sender.username ? <Text style={{ color: sub, fontWeight: '500' }}>{`  @${note.sender.username}`}</Text> : null}
              </Text>
            </View>
          ) : (
            <Text style={[s.anon, { color: sub }]}>{L('Sent anonymously', 'নাম গোপন রেখে পাঠানো')}</Text>
          )}

          {note.gift ? (
            <View style={[s.giftCard, { width: cardW, backgroundColor: isDark ? '#1F1B17' : '#FFFFFF' }]}>
              {note.gift.item?.image ? (
                <FastImage source={{ uri: note.gift.item.image }} style={s.giftImg} />
              ) : (
                <View style={[s.giftImg, { alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF4E6' }]}>
                  <Gift size={26} color={PINK} />
                </View>
              )}
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[s.giftTitle, { color: ink }]} numberOfLines={1}>{L(`With a gift: ${giftName(note.gift, lang)}`, `সাথে একটা উপহার: ${giftName(note.gift, lang)}`)}</Text>
                <Text
                  style={[
                    s.giftState,
                    { color: sub },
                    giftState(note.gift, lang).tone === 'good' && { color: '#059669' },
                    giftState(note.gift, lang).tone === 'action' && { color: '#C2306A' },
                  ]}
                >
                  {giftState(note.gift, lang).text}
                </Text>
                {note.gift.status === 'AWAITING_ACCEPT' ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <Pressable onPress={() => setAddressing(true)} style={s.giftAccept} accessibilityRole="button" testID="chirkut-gift-accept">
                      <Text style={s.giftAcceptText}>Accept</Text>
                    </Pressable>
                    <Pressable onPress={decline} style={[s.giftDecline, isDark && { backgroundColor: '#2B2622' }]} accessibilityRole="button">
                      <Text style={[s.giftDeclineText, { color: sub }]}>Decline</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}
          {/* Reply / Report / Block sender sit under the letter, not in a menu. */}
          {!unfolding && note ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center', paddingTop: 18 }}>
              {/* Only when the server says this note can be answered (sent from the app by a signed-in person). */}
              {note.canReply === true ? (
                <Button title={L('Reply', 'উত্তর দাও')} size="md" icon={<Reply size={18} color="#FFFFFF" />} onPress={() => navigation.navigate('ChithiReply', { id: note.id })} />
              ) : null}
              <Button title="Report" size="md" variant="secondary" icon={<Flag size={18} color={ink} />} onPress={() => act('report')} style={{ backgroundColor: isDark ? '#2A241D' : '#FFFFFF' }} />
              <Button title="Block sender" size="md" variant="secondary" icon={<UserX size={18} color="#FF3B4E" />} onPress={() => act('block')} style={{ backgroundColor: isDark ? '#2A241D' : '#FFFFFF' }} />
            </View>
          ) : null}
        </Animated.ScrollView>
          )}

          {/* The envelope sits on top until the folded letter has taken over underneath. */}
          {sealed || holdEnvelope ? (
            <View style={[StyleSheet.absoluteFill, s.envelopeLayer]} pointerEvents={sealed ? 'auto' : 'none'}>
              <ChithiEnvelope
                width={Math.min(width - 48, 380)}
                coverUrl={note.coverStyle?.paperUrl ?? note.themeStyle?.envelopeUrl ?? null}
                paperUrl={note.themeStyle?.paperUrl ?? null}
                paperColor={note.themeStyle?.paperColor ?? '#FFF9EC'}
                label={lang === 'bn' ? 'তোমার জন্য একটা চিঠি এসেছে' : 'A letter for you'}
                hint={lang === 'bn' ? 'খুলতে খামটি ওপরে টানো, অথবা ছুঁয়ে দাও' : 'Swipe up or tap to open'}
                getTarget={findSpot}
                onOpened={() => {
                  // Read only now that it is out of its envelope (a letter fetched by id is already marked).
                  if (!note.read && token) {
                    openChirkut(token, note.id).catch(() => undefined);
                    setNote((cur) => (cur ? { ...cur, read: true } : cur));
                    DeviceEventEmitter.emit(CHITHI_CHANGED_EVENT, { id: note.id, opened: true });
                  }
                  setHoldEnvelope(true);
                  setUnfolding(true);
                  setSealed(false);
                  setTimeout(() => setHoldEnvelope(false), 140);
                }}
              />
            </View>
          ) : null}
        </View>
      )}

      {/* The picture Save / Share produce, drawn off-screen: Hopenity branding, soft background, the paper and the strip. */}
      {note ? (
        <View pointerEvents="none" style={s.offscreen}>
          <View ref={cardRef} collapsable={false} style={[s.shareCard, { width: SHARE_W }]}>
            <LinearGradient colors={['#FFF1F6', '#FFF8EC']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={s.brandRow}>
              <Image source={HOPENITY_ICON} style={s.brandIcon} />
              <Text style={s.brandName}>Hopenity</Text>
            </View>
            <ChirkutPaper
              theme={note.theme as ChirkutThemeKey}
              themeStyle={note.themeStyle ?? null}
              font={note.font}
              text={note.body}
              greeting={note.greeting ?? ''}
              from={note.sender ? note.sender.name : someone}
              lang={lang}
              fromImage={note.sender?.image ?? null}
              width={SHARE_W - 44}
              minHeight={260}
              tilt={0}
            />
            <View style={{ alignSelf: 'stretch', marginTop: 18, marginHorizontal: -22 }}>
              <CtaStrip width={SHARE_W} link={shortLink} radius={0} lang={lang} />
            </View>
          </View>
        </View>
      ) : null}

      {note ? (
        <View style={[s.bar, { paddingBottom: insets.bottom + 10, backgroundColor: bg, borderTopColor: isDark ? '#2B2622' : '#EFE7DC' }]}>
          <Pressable onPress={() => void download()} disabled={busy} style={[s.barBtn, s.barGhost, { borderColor: isDark ? '#3A332C' : '#E7DCCF' }]} accessibilityRole="button" accessibilityLabel={L('Save to gallery', 'গ্যালারিতে সেভ করো')}>
            <Download size={18} color={ink} />
            <Text style={[s.barGhostText, { color: ink }]}>{lang === 'bn' ? 'সেভ' : 'Save'}</Text>
          </Pressable>
          <Pressable onPress={() => void shareToStory()} disabled={busy} style={[s.barBtn, s.barGhost, s.barStory, { borderColor: isDark ? '#3A332C' : '#E7DCCF' }]} accessibilityRole="button" accessibilityLabel={L('Share to story', 'স্টোরিতে দাও')} testID="chithi-share-story">
            <ImagePlus size={18} color={ink} />
            <Text style={[s.barGhostText, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit>{L('Share to story', 'স্টোরিতে দাও')}</Text>
          </Pressable>
          <Pressable onPress={() => void share()} disabled={busy} style={[s.barBtn, s.barPrimary]} accessibilityRole="button" accessibilityLabel={L('Share', 'শেয়ার করো')}>
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Share2 size={18} color="#FFFFFF" />}
            <Text style={s.barPrimaryText}>{lang === 'bn' ? 'শেয়ার করো' : 'Share'}</Text>
          </Pressable>
        </View>
      ) : null}

      {menu ? (
        <>
          {/* Drawn last so it sits above the note and the bar: a tap anywhere outside closes the menu. */}
          <Pressable style={[StyleSheet.absoluteFill, { zIndex: 9 }]} onPress={() => setMenu(false)} accessibilityLabel="Close menu" />
          <View style={[s.menu, { top: insets.top + 52, backgroundColor: isDark ? '#1F1B17' : '#FFFFFF' }]}>
            <Pressable onPress={() => act('delete')} style={s.menuRow}>
              <Trash2 size={18} color={ink} />
              <Text style={[s.menuText, { color: ink }]}>Delete</Text>
            </Pressable>
            <Pressable onPress={() => act('report')} style={s.menuRow}>
              <Flag size={18} color="#DC2626" />
              <Text style={[s.menuText, { color: '#DC2626' }]}>Report</Text>
            </Pressable>
            <Pressable onPress={() => act('block')} style={s.menuRow}>
              <UserX size={18} color="#DC2626" />
              <Text style={[s.menuText, { color: '#DC2626' }]}>Block sender</Text>
            </Pressable>
          </View>
        </>
      ) : null}

      <Modal visible={addressing && !!note?.gift} transparent animationType="slide" onRequestClose={() => setAddressing(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setAddressing(false)} />
          {note?.gift ? (
            <View style={[s.sheet, { paddingBottom: insets.bottom + 16, backgroundColor: isDark ? '#1F1B17' : '#FFFFFF' }]}>
              <View style={s.sheetHead}>
                <Text style={[s.sheetTitle, { color: ink }]}>{L('Where should we send it?', 'কোথায় পাঠাবো?')}</Text>
                <Pressable onPress={() => setAddressing(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                  <X size={22} color={ink} />
                </Pressable>
              </View>
              <View style={[s.sheetGift, isDark && { backgroundColor: '#2A1E24' }]}>
                {note.gift.item?.image ? <FastImage source={{ uri: note.gift.item.image }} style={s.sheetGiftImg} /> : <Text style={{ fontSize: 30 }}>🎁</Text>}
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={[s.sheetGiftName, { color: ink }]}>{giftName(note.gift, lang)}</Text>
                  <Text style={[s.sheetGiftSub, { color: sub }]}>
                    {L("Free for you: the sender paid. Delivery address only goes to Hopenity's delivery team.", 'তোমার জন্য বিনামূল্যে: পাঠানো মানুষ টাকা দিয়েছে। ঠিকানা শুধু Hopenity-র ডেলিভারি টিম দেখবে।')}
                  </Text>
                </View>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 360 }}>
                <Field label={L('Full name', 'পুরো নাম')} value={addr.name} onChange={(v) => setAddr({ ...addr, name: v })} auto="name" />
                <Field label={L('Phone', 'ফোন')} value={addr.phone} onChange={(v) => setAddr({ ...addr, phone: v })} keyboard="phone-pad" auto="tel" bad={!!addr.phone.trim() && !phoneOk} />
                <Field label={L('House, road, building', 'বাসা, রাস্তা, বিল্ডিং')} value={addr.address} onChange={(v) => setAddr({ ...addr, address: v })} multiline auto="street-address" />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field label={L('Area / thana', 'এলাকা / থানা')} value={addr.area} onChange={(v) => setAddr({ ...addr, area: v })} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label={L('City / district', 'শহর / জেলা')} value={addr.city} onChange={(v) => setAddr({ ...addr, city: v })} />
                  </View>
                </View>
                <Field label={L('Postcode (optional)', 'পোস্টকোড (ঐচ্ছিক)')} value={addr.postcode ?? ''} onChange={(v) => setAddr({ ...addr, postcode: v })} keyboard="number-pad" auto="postal-code" />
                <Field label={L('Note for the rider (optional)', 'ডেলিভারি ম্যানের জন্য নোট (ঐচ্ছিক)')} value={addr.note ?? ''} onChange={(v) => setAddr({ ...addr, note: v })} />
              </ScrollView>
              <Pressable
                onPress={() => void submitAccept()}
                disabled={!addrOk || giftBusy}
                style={[s.acceptBtn, { opacity: !addrOk || giftBusy ? 0.45 : 1 }]}
                accessibilityRole="button"
                testID="chirkut-gift-confirm"
              >
                {giftBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.acceptBtnText}>{L("I'll take the gift", 'উপহারটা নেবো')}</Text>}
              </Pressable>
            </View>
          ) : null}
        </KeyboardAvoidingView>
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
    <Text style={s.fieldLabel}>{label}</Text>
    <TextInput
      value={value}
      onChangeText={onChange}
      keyboardType={keyboard}
      multiline={multiline}
      autoComplete={auto}
      maxLength={multiline ? 240 : 80}
      style={[s.field, multiline && { height: 70, textAlignVertical: 'top', paddingTop: 10 }, bad && { borderColor: '#F87171' }]}
      placeholderTextColor="#9CA3AF"
    />
  </View>
);

export default ChirkutNoteScreen;

const s = StyleSheet.create({
  langSeg: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 15, padding: 2, marginLeft: 'auto', marginRight: 12, borderWidth: 1, borderColor: '#EFE7DC' },
  langBtn: { height: 26, paddingHorizontal: 8, borderRadius: 13, justifyContent: 'center' },
  langOn: { backgroundColor: '#1F2937' },
  langText: { fontSize: 11.5, fontWeight: '800', color: '#6B7280' },
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 6 },
  title: { fontFamily: 'Galada-Regular', fontSize: 26, color: PINK, lineHeight: 44, paddingTop: 6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { alignItems: 'center', paddingTop: 16, paddingHorizontal: 12 },
  stage: { flex: 1 },
  unseen: { opacity: 0 },
  envelopeLayer: { alignItems: 'center', justifyContent: 'center' },
  offscreen: { position: 'absolute', top: 0, left: -10000 },
  // Square: a picture with rounded corners shows see-through corners in previews and on Facebook.
  shareCard: { overflow: 'hidden', paddingTop: 16, paddingHorizontal: 22, alignItems: 'center', backgroundColor: '#FFF4F8' },
  brandRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', marginBottom: 14 },
  brandIcon: { width: 30, height: 30, borderRadius: 8 },
  brandName: { marginLeft: 8, fontSize: 18, fontWeight: '800', color: PINK, letterSpacing: -0.2 },
  ctaStrip: { marginTop: 14, paddingTop: 10, paddingBottom: 14, paddingHorizontal: 18, alignItems: 'center', overflow: 'hidden', alignSelf: 'center' },
  ctaTitle: { fontFamily: 'Galada-Regular', fontSize: 19, color: '#FFFFFF', lineHeight: 32, paddingTop: 4 },
  ctaLink: { color: '#FFFFFF', fontSize: 13, fontWeight: '700', opacity: 0.95, marginTop: 1 },
  senderRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  senderImg: { width: 28, height: 28, borderRadius: 14, marginRight: 8 },
  senderName: { fontWeight: '700', fontSize: 15 },
  anon: { marginTop: 14, fontSize: 13 },
  giftCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, padding: 12, marginTop: 16 },
  giftImg: { width: 58, height: 58, borderRadius: 12, backgroundColor: '#F3F4F6' },
  giftTitle: { fontFamily: 'Galada-Regular', fontSize: 17 },
  giftState: { fontSize: 12.5, marginTop: 1, fontWeight: '600' },
  giftAccept: { backgroundColor: PINK, borderRadius: 16, paddingHorizontal: 18, height: 34, justifyContent: 'center' },
  giftAcceptText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  giftDecline: { backgroundColor: '#F3F4F6', borderRadius: 16, paddingHorizontal: 14, height: 34, justifyContent: 'center' },
  giftDeclineText: { fontWeight: '700', fontSize: 14 },
  menu: { position: 'absolute', right: 12, borderRadius: 14, paddingVertical: 4, minWidth: 200, zIndex: 10, elevation: 8, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  menuText: { fontSize: 15, fontWeight: '600' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  barBtn: { height: 50, borderRadius: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  barGhost: { flex: 1, borderWidth: 1.5 },
  barStory: { flex: 1.6, paddingHorizontal: 8 },
  quote: { marginTop: 16, borderRadius: 12, borderLeftWidth: 4, paddingVertical: 10, paddingHorizontal: 14 },
  quoteHead: { fontSize: 12, fontWeight: '700', marginBottom: 3 },
  quoteText: { fontSize: 14.5, fontStyle: 'italic', lineHeight: 20 },
  barGhostText: { fontSize: 15.5, fontWeight: '700' },
  barPrimary: { flex: 1.5, backgroundColor: PINK, shadowColor: PINK, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  barPrimaryText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '800' },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(17,17,24,0.55)' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontFamily: 'Galada-Regular', fontSize: 24 },
  sheetGift: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF5F9', borderRadius: 14, padding: 10, marginTop: 8 },
  sheetGiftImg: { width: 48, height: 48, borderRadius: 10 },
  sheetGiftName: { fontSize: 15, fontWeight: '800' },
  sheetGiftSub: { fontSize: 12, marginTop: 2 },
  fieldLabel: { fontSize: 12.5, color: '#4B5563', fontWeight: '700', marginBottom: 4 },
  field: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, paddingHorizontal: 12, height: 44, fontSize: 15, color: '#111827', backgroundColor: '#FAFAFA' },
  acceptBtn: { marginTop: 16, backgroundColor: PINK, borderRadius: 22, height: 48, alignItems: 'center', justifyContent: 'center' },
  acceptBtnText: { color: '#FFFFFF', fontFamily: 'Galada-Regular', fontSize: 20 },
});
