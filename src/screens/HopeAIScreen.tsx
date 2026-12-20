/**
 * Hope AI 2.0: your personal agent. Hope is not live yet, so every answer is honest: nothing was done,
 * what Hope will do when it is live, and that it is coming soon. It never claims to act, and it never
 * promises a notification. Messages live only in this screen's state. Bangla and English everywhere.
 */
import { useAppTheme } from '../context/ThemeContext';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, withDelay, withSpring } from 'react-native-reanimated';
import {
  ArrowUp, Bot, CalendarClock, ChevronLeft, ImagePlus, Languages, ListChecks, MessageCircleReply, PenLine, ShoppingBag,
} from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { useChithiLang } from '../services/chithiLang';
import { useAppSelector } from '../hooks/redux';
import LinearGradient from 'react-native-linear-gradient';
import HopeCharacter from '../components/hope/HopeCharacter';

type Bi = [string, string]; // [en, bn]
type Msg = { id: string; from: 'me' | 'hope'; text: string; replies?: { key: string; label: string }[] };

const PINK = '#FF4E8C';
const PREVIEW_NOTE: Bi = ["Hope AI is in preview and can't take actions yet.", 'হোপ এআই প্রিভিউতে আছে, এখনো কোনো কাজ করতে পারে না।'];

type Cap = { key: string; Icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>; tint: string; title: Bi; desc: Bi; ask: Bi; head: Bi; will: Bi };

const CAPS: Cap[] = [
  { key: 'comment', Icon: MessageCircleReply, tint: '#FF4E8C', title: ['Auto-reply to comments', 'কমেন্টের অটো-রিপ্লাই'], desc: ['Answer comments for you', 'তোমার হয়ে কমেন্টের উত্তর'],
    ask: ['Can you auto-reply to my comments?', 'তুমি কি আমার কমেন্টের অটো-রিপ্লাই দিতে পারো?'],
    head: ['Auto-replying to comments is coming soon.', 'কমেন্টের অটো-রিপ্লাই শিগগিরই আসছে।'],
    will: ['When I am live, I will draft and send replies to comments on your posts in your voice, and you will choose which ones I may answer.', 'চালু হলে আমি তোমার পোস্টের কমেন্টে তোমার ভঙ্গিতে রিপ্লাই লিখে দেব, আর কোনগুলোর উত্তর আমি দিতে পারব তা তুমিই ঠিক করবে।'] },
  { key: 'message', Icon: Bot, tint: '#7C5CFF', title: ['Auto-reply to messages', 'মেসেজের অটো-রিপ্লাই'], desc: ['Reply when you are busy', 'ব্যস্ত থাকলে তোমার হয়ে রিপ্লাই'],
    ask: ['Can you reply to my messages?', 'তুমি কি আমার মেসেজের রিপ্লাই দিতে পারো?'],
    head: ['Auto-replying to messages is coming soon.', 'মেসেজের অটো-রিপ্লাই শিগগিরই আসছে।'],
    will: ['When I am live, I will be able to reply to chats while you are busy, only in the chats you allow.', 'চালু হলে তুমি ব্যস্ত থাকলে আমি চ্যাটে রিপ্লাই দিতে পারব, শুধু যেসব চ্যাটে তুমি অনুমতি দেবে।'] },
  { key: 'order', Icon: ShoppingBag, tint: '#FF9F1C', title: ['Order for me', 'আমার জন্য অর্ডার'], desc: ['Order food and things directly', 'সরাসরি খাবার ও জিনিস অর্ডার'],
    ask: ['Can you order something for me?', 'তুমি কি আমার জন্য অর্ডার করতে পারো?'],
    head: ['Ordering for you is coming soon.', 'তোমার হয়ে অর্ডার করা শিগগিরই আসছে।'],
    will: ['When I am live, I will be able to place orders for you, and I will always ask you to confirm the item and the price first.', 'চালু হলে আমি তোমার হয়ে অর্ডার করতে পারব, আর আগে জিনিস ও দাম তোমাকে দেখিয়ে নিশ্চিত করে নেব।'] },
  { key: 'image', Icon: ImagePlus, tint: '#14B8A6', title: ['Generate images', 'ছবি বানাও'], desc: ['Turn an idea into a picture', 'আইডিয়া থেকে ছবি তৈরি'],
    ask: ['Can you generate an image?', 'তুমি কি একটি ছবি বানাতে পারো?'],
    head: ['Image generation is coming soon.', 'ছবি বানানো শিগগিরই আসছে।'],
    will: ['When I am live, you will describe a picture and I will create it for you to share in chats and posts.', 'চালু হলে তুমি ছবির বর্ণনা দেবে আর আমি সেটি বানিয়ে দেব, চ্যাট ও পোস্টে শেয়ার করার জন্য।'] },
  { key: 'caption', Icon: PenLine, tint: '#3B82F6', title: ['Write captions & posts', 'ক্যাপশন ও পোস্ট লেখো'], desc: ['Draft in Bangla or English', 'বাংলা বা ইংরেজিতে খসড়া'],
    ask: ['Can you write a caption for me?', 'তুমি কি আমার জন্য ক্যাপশন লিখতে পারো?'],
    head: ['Writing captions and posts is coming soon.', 'ক্যাপশন ও পোস্ট লেখা শিগগিরই আসছে।'],
    will: ['When I am live, I will draft captions and posts in Bangla or English, and you can edit them before posting.', 'চালু হলে আমি বাংলা বা ইংরেজিতে ক্যাপশন ও পোস্টের খসড়া লিখে দেব, পোস্ট করার আগে তুমি বদলে নিতে পারবে।'] },
  { key: 'summary', Icon: ListChecks, tint: '#22C55E', title: ['Summarise my chats', 'চ্যাটের সারাংশ'], desc: ['Catch up in seconds', 'কয়েক সেকেন্ডে সব জানো'],
    ask: ['Can you summarise my chats?', 'তুমি কি আমার চ্যাটের সারাংশ করতে পারো?'],
    head: ['Summarising your chats is coming soon.', 'চ্যাটের সারাংশ শিগগিরই আসছে।'],
    will: ['When I am live, I will be able to summarise the chats you pick so you can catch up fast.', 'চালু হলে তুমি যেসব চ্যাট বেছে দেবে আমি সেগুলোর সারাংশ দিতে পারব, যাতে দ্রুত সব জানতে পারো।'] },
  { key: 'schedule', Icon: CalendarClock, tint: '#EF4444', title: ['Book & schedule', 'বুক ও শিডিউল'], desc: ['Plan meetings and reminders', 'মিটিং ও রিমাইন্ডার ঠিক করা'],
    ask: ['Can you book and schedule things?', 'তুমি কি বুকিং ও শিডিউল করতে পারো?'],
    head: ['Booking and scheduling is coming soon.', 'বুকিং ও শিডিউল শিগগিরই আসছে।'],
    will: ['When I am live, I will be able to help set up bookings, meetings and reminders, with your approval each time.', 'চালু হলে আমি বুকিং, মিটিং ও রিমাইন্ডার ঠিক করতে সাহায্য করতে পারব, প্রতিবার তোমার অনুমতি নিয়ে।'] },
  { key: 'translate', Icon: Languages, tint: '#A855F7', title: ['Translate Bangla ↔ English', 'বাংলা ↔ ইংরেজি অনুবাদ'], desc: ['Understand any message', 'যেকোনো মেসেজ বুঝে নাও'],
    ask: ['Can you translate Bangla and English?', 'তুমি কি বাংলা-ইংরেজি অনুবাদ করতে পারো?'],
    head: ['Translation is coming soon.', 'অনুবাদ শিগগিরই আসছে।'],
    will: ['When I am live, I will be able to translate messages and posts between Bangla and English.', 'চালু হলে আমি মেসেজ ও পোস্ট বাংলা থেকে ইংরেজি আর ইংরেজি থেকে বাংলায় অনুবাদ করতে পারব।'] },
];

const GENERAL: { head: Bi; will: Bi } = {
  head: ["I'm not live yet, but I will be available soon.", 'আমি এখনো চালু হইনি, তবে শিগগিরই পাব।'],
  will: ['I am your personal agent. When I am live I will help with replies, orders, images, captions, summaries, bookings and translation.', 'আমি তোমার পার্সোনাল এজেন্ট। চালু হলে আমি রিপ্লাই, অর্ডার, ছবি, ক্যাপশন, সারাংশ, বুকিং ও অনুবাদে সাহায্য করব।'],
};
const NOTHING: Bi = ["I haven't done anything with your request.", 'তোমার অনুরোধে আমি এখনো কিছু করিনি।'];
const MORE_ASK: Bi = ['What else can you do?', 'আর কী কী করতে পারো?'];
const NOTIFY_ASK: Bi = ['Notify me when it is ready', 'চালু হলে জানিও'];
const NOTIFY_REPLY: Bi = ["I'll be here when it's ready. I can't send you a reminder yet, so check back soon.", 'চালু হলে আমি এখানেই থাকব। এখনো রিমাইন্ডার পাঠাতে পারি না, তাই একটু পরে আবার দেখো।'];
const MORE_REPLY: Bi = [
  'When I am live I will be able to: auto-reply to comments and messages, order for you, generate images, write captions and posts, summarise chats, book and schedule, and translate Bangla and English. Nothing works yet.',
  'চালু হলে আমি করতে পারব: কমেন্ট ও মেসেজের অটো-রিপ্লাই, তোমার হয়ে অর্ডার, ছবি বানানো, ক্যাপশন ও পোস্ট লেখা, চ্যাটের সারাংশ, বুকিং ও শিডিউল, আর বাংলা-ইংরেজি অনুবাদ। এখনো কিছুই কাজ করে না।',
];

const kindOf = (t: string): string => {
  const s = t.toLowerCase();
  if (/(translat|অনুবাদ)/.test(s)) return 'translate';
  if (/(image|photo|picture|draw|ছবি|ইমেজ)/.test(s)) return 'image';
  if (/(comment|কমেন্ট)/.test(s)) return 'comment';
  if (/(message|reply|dm|মেসেজ|রিপ্লাই)/.test(s)) return 'message';
  if (/(order|buy|food|অর্ডার|কিন)/.test(s)) return 'order';
  if (/(caption|post|ক্যাপশন|পোস্ট)/.test(s)) return 'caption';
  if (/(summar|catch up|সারাংশ)/.test(s)) return 'summary';
  if (/(book|schedule|meeting|বুক|শিডিউল|মিটিং)/.test(s)) return 'schedule';
  return 'general';
};


/** A pressable with a spring scale of 0.97 and a slight dip in opacity. */
const Pop = memo(function Pop({ onPress, label, style, fill, children }: { onPress: () => void; label: string; style?: object; fill?: boolean; children: React.ReactNode }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: 1 - (1 - s.value) * 6 }));
  return (
    <Animated.View style={[a, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => { s.value = withSpring(0.97, { damping: 18, stiffness: 320 }); }}
        onPressOut={() => { s.value = withSpring(1, { damping: 14, stiffness: 260 }); }}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={fill ? { flex: 1 } : undefined}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
});

function Dot({ delay, color, still }: { delay: number; color: string; still: boolean }) {
  const v = useSharedValue(0.35);
  useEffect(() => {
    if (still) { v.value = 0.7; return; }
    v.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 360, easing: Easing.inOut(Easing.ease) }), withTiming(0.35, { duration: 360 })), -1));
    return () => cancelAnimation(v);
  }, [delay, still, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateY: -3 * (v.value - 0.35) }] }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: color }, st]} />;
}

const FEATURED = ['message', 'order', 'image', 'translate'];
const MORE = ['comment', 'caption', 'summary', 'schedule'];
const TONES = ['#FF4E8C', '#7C5CFF', '#FF9F1C', '#14B8A6'];
const hex2 = (a: number) => Math.round(a * 255).toString(16).padStart(2, '0');

export default function HopeAIScreen({ navigation }: { navigation: { goBack: () => void } }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { lang, setLang } = useChithiLang();
  const bn = lang === 'bn';
  const i = bn ? 1 : 0;
  const L = (en: string, b: string) => (bn ? b : en);
  const T = (p: Bi) => p[i];
  const { isDark: dark } = useAppTheme();
  const userName = useAppSelector(s => s.auth.giftedChatUser?.name);
  const first = userName && userName !== 'You' ? userName.trim().split(/\s+/)[0] : '';

  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [cheer, setCheer] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [kbOpen, setKbOpen] = useState(false);
  const list = useRef<FlatList<Msg>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  const lastKind = useRef('general');

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { sub.remove(); if (timer.current) clearTimeout(timer.current); };
  }, []);

  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const a = Keyboard.addListener(showEv, () => setKbOpen(true));
    const b = Keyboard.addListener(hideEv, () => setKbOpen(false));
    return () => { a.remove(); b.remove(); };
  }, []);

  // A gentle idle float for the hero mascot, off when Reduce Motion is on.
  const floatY = useSharedValue(0);
  useEffect(() => {
    if (reduced) { floatY.value = 0; return; }
    floatY.value = withRepeat(withSequence(withTiming(-4, { duration: 1700, easing: Easing.inOut(Easing.ease) }), withTiming(0, { duration: 1700, easing: Easing.inOut(Easing.ease) })), -1);
    return () => cancelAnimation(floatY);
  }, [reduced, floatY]);
  const floatStyle = useAnimatedStyle(() => ({ transform: [{ translateY: floatY.value }] }));
  const bounce = useSharedValue(1);
  const bounceStyle = useAnimatedStyle(() => ({ transform: [{ scale: bounce.value }] }));
  const poke = () => {
    setCheer(n => n + 1);
    if (!reduced) bounce.value = withSequence(withTiming(0.88, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 240 }));
  };

  const reply = useCallback((key: string, k: string): Msg => {
    const id = `h${seq.current++}`;
    if (key === 'more') return { id, from: 'hope', text: `${T(MORE_REPLY)}`, replies: [{ key: 'notify', label: T(NOTIFY_ASK) }] };
    if (key === 'notify') return { id, from: 'hope', text: T(NOTIFY_REPLY) };
    const cap = CAPS.find(x => x.key === k);
    const head = cap ? cap.head : GENERAL.head;
    const will = cap ? cap.will : GENERAL.will;
    return { id, from: 'hope', text: `${T(head)}\n\n${T(NOTHING)} ${T(will)}`, replies: [{ key: 'more', label: T(MORE_ASK) }, { key: 'notify', label: T(NOTIFY_ASK) }] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  const send = useCallback((raw: string, key?: string) => {
    const t = raw.trim();
    if (!t || typing) return;
    const k = key === 'more' || key === 'notify' ? key : key ?? kindOf(t);
    if (k !== 'more' && k !== 'notify') lastKind.current = k;
    setMsgs(m => [...m.map(x => (x.replies ? { ...x, replies: undefined } : x)), { id: `u${seq.current++}`, from: 'me', text: t }]);
    setText('');
    setTyping(true);
    timer.current = setTimeout(() => {
      setMsgs(m => [...m, reply(k, lastKind.current)]);
      setTyping(false);
    }, 1100);
  }, [typing, reply]);

  const canSend = text.trim().length > 0 && !typing;
  const empty = msgs.length === 0 && !typing;
  const field = dark ? '#1C1C1E' : '#FFFFFF';
  const capOf = (k: string) => CAPS.find(x => x.key === k) as Cap;

  const hero = (
    <View style={{ paddingTop: 28, paddingBottom: 12 }}>
      <View style={{ paddingHorizontal: 24 }}>
        <Pressable onPress={poke} accessibilityRole="button" accessibilityLabel={L('Hope, tap to say hi', 'হোপ, হাই বলতে ট্যাপ করো')} hitSlop={12} style={{ alignSelf: 'flex-start' }}>
          <Animated.View style={floatStyle}>
            <Animated.View style={bounceStyle}>
              <HopeCharacter size={56} cheer={cheer} />
            </Animated.View>
          </Animated.View>
        </Pressable>
        <Text accessibilityRole="header" style={{ marginTop: 16, fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.4, color: c.textPrimary }}>
          {first ? L(`Hi ${first},`, `হাই ${first},`) : L('Hi there,', 'হাই,')}
        </Text>
        <Text style={{ fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.4, color: c.textSecondary }}>
          {L('How can I help today?', 'আজ কীভাবে সাহায্য করতে পারি?')}
        </Text>
        <Text numberOfLines={2} style={{ marginTop: 10, fontSize: 15, lineHeight: 22, color: c.textSecondary }}>
          {L('Your personal agent for HopeChat and Hopenity.', 'হোপচ্যাট ও হোপেনিটির জন্য তোমার পার্সোনাল এজেন্ট।')}
        </Text>
        <Text style={{ marginTop: 8, fontSize: 12, lineHeight: 16, color: c.textSecondary }}>{T(PREVIEW_NOTE)}</Text>
        <Text style={{ marginTop: 28, marginBottom: 12, fontSize: 13, fontWeight: '600', letterSpacing: bn ? 0 : 0.4, color: c.textSecondary }}>{bn ? 'জিজ্ঞেস করে দেখো' : 'TRY ASKING'}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
        {FEATURED.map((k, idx) => {
          const cap = capOf(k);
          const tone = TONES[idx];
          const a = dark ? 0.16 : 0.08;
          return (
            <Pop key={k} fill onPress={() => send(T(cap.ask), k)} label={`${T(cap.title)}. ${T(cap.desc)}`} style={{ width: 168, height: 132, borderRadius: 22, overflow: 'hidden', backgroundColor: field }}>
              <LinearGradient pointerEvents="none" colors={[`${tone}${hex2(a)}`, `${tone}${hex2(a * 0.6)}`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
              <View style={{ flex: 1, padding: 14, justifyContent: 'space-between' }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(255,255,255,0.08)' : '#FFFFFF' }}>
                  <cap.Icon size={18} color={tone} strokeWidth={1.9} />
                </View>
                <View>
                  <Text numberOfLines={2} style={{ fontSize: 15, lineHeight: 20, fontWeight: '600', color: c.textPrimary }}>{T(cap.title)}</Text>
                  <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 13, lineHeight: 17, color: c.textSecondary }}>{T(cap.desc)}</Text>
                </View>
              </View>
            </Pop>
          );
        })}
      </ScrollView>
      <View style={{ paddingHorizontal: 24 }}>
        <Text style={{ marginTop: 28, marginBottom: 12, fontSize: 13, fontWeight: '600', letterSpacing: bn ? 0 : 0.4, color: c.textSecondary }}>{bn ? 'আরও' : 'MORE'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {MORE.map(k => {
            const cap = capOf(k);
            return (
              <Pop key={k} onPress={() => send(T(cap.ask), k)} label={`${T(cap.title)}. ${T(cap.desc)}`} style={{ borderRadius: 18, backgroundColor: field, borderWidth: 1, borderColor: c.hairline, maxWidth: '100%' }}>
                <View style={{ height: 36, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 }}>
                  <cap.Icon size={16} color={c.textSecondary} strokeWidth={1.9} />
                  <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, color: c.textPrimary }}>{T(cap.title)}</Text>
                </View>
              </Pop>
            );
          })}
        </View>
      </View>
    </View>
  );

  const renderItem = ({ item, index }: { item: Msg; index: number }) => {
    if (item.from === 'me') {
      return (
        <View style={{ alignSelf: 'flex-end', maxWidth: '78%', paddingHorizontal: 16 }}>
          <View style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, borderBottomRightRadius: 4, backgroundColor: PINK }}>
            <Text accessibilityLabel={`${L('You', 'তুমি')}: ${item.text}`} style={{ fontSize: 16, lineHeight: 22, color: '#FFFFFF' }}>{item.text}</Text>
          </View>
        </View>
      );
    }
    const isLast = index === msgs.length - 1;
    return (
      <View style={{ paddingHorizontal: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, maxWidth: '94%' }}>
          <View style={{ marginTop: 1 }}><HopeCharacter size={22} tiny still /></View>
          <Text accessibilityLabel={`Hope AI: ${item.text}`} style={{ flexShrink: 1, fontSize: 16, lineHeight: 23, color: c.textPrimary }}>{item.text}</Text>
        </View>
        {item.replies && isLast && !typing ? (
          <View style={{ marginTop: 10, marginLeft: 32, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {item.replies.map(r => (
              <Pressable
                key={r.key}
                onPress={() => send(r.label, r.key)}
                accessibilityRole="button"
                accessibilityLabel={r.label}
                hitSlop={{ top: 6, bottom: 6 }}
                style={({ pressed }) => ({ height: 32, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 16, backgroundColor: `rgba(255,78,140,${pressed ? 0.16 : 0.08})` })}
              >
                <Text style={{ fontSize: 14, fontWeight: '500', color: PINK }}>{r.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    );
  };

  const glowA = dark ? 0.12 : 0.07;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      {empty ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 460 + insets.top }}>
          <LinearGradient colors={[`rgba(255,78,140,${glowA})`, `rgba(255,78,140,${glowA * 0.35})`, 'rgba(255,78,140,0)']} locations={[0, 0.45, 1]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <LinearGradient colors={['rgba(124,92,255,0.04)', 'rgba(124,92,255,0)']} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.7 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        </View>
      ) : null}
      <View style={{ paddingTop: insets.top, flexDirection: 'row', alignItems: 'center', height: 56 + insets.top, paddingHorizontal: 4, backgroundColor: empty ? 'transparent' : c.background }}>
        <Pressable onPress={navigation.goBack} accessibilityRole="button" accessibilityLabel={L('Back', 'পেছনে')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <ChevronLeft size={26} color={c.textPrimary} />
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <HopeCharacter size={28} tiny still />
          <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: '600', color: c.textPrimary }}>Hope AI</Text>
          <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 9, backgroundColor: dark ? 'rgba(255,255,255,0.10)' : 'rgba(60,60,67,0.10)' }}>
            <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: c.textSecondary }}>{L('Preview', 'প্রিভিউ')}</Text>
          </View>
        </View>
        <Pressable
          onPress={() => setLang(bn ? 'en' : 'bn')}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel={bn ? 'Switch to English' : 'বাংলায় বদলাও'}
          style={{ minWidth: 44, height: 32, marginRight: 12, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: c.hairline, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 13, fontWeight: '500', color: c.textPrimary }}>{bn ? 'EN' : 'বাং'}</Text>
        </Pressable>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={list}
          data={msgs}
          extraData={`${lang}${typing}`}
          keyExtractor={m => m.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          ListHeaderComponent={empty ? hero : (
            <Text style={{ textAlign: 'center', fontSize: 12, lineHeight: 16, color: c.textSecondary, paddingHorizontal: 24 }}>{T(PREVIEW_NOTE)}</Text>
          )}
          contentContainerStyle={{ paddingTop: 8, paddingBottom: 16, gap: 12, flexGrow: 1 }}
          onContentSizeChange={() => { if (!empty) list.current?.scrollToEnd({ animated: true }); }}
          renderItem={renderItem}
          ListFooterComponent={typing ? (
            <View accessibilityLabel={L('Hope AI is typing', 'হোপ এআই লিখছে')} accessibilityLiveRegion="polite" style={{ paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <HopeCharacter size={22} tiny still />
              <View style={{ flexDirection: 'row', gap: 5, paddingHorizontal: 4, paddingVertical: 10 }}>
                {[0, 160, 320].map(d => <Dot key={d} delay={d} color={c.textSecondary} still={reduced} />)}
              </View>
            </View>
          ) : undefined}
        />
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: kbOpen ? 8 : insets.bottom + 8, backgroundColor: c.background, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }}>
          <View
            style={{
              flexDirection: 'row', alignItems: 'flex-end', minHeight: 40, borderRadius: 20, paddingLeft: 14, paddingRight: 4, paddingVertical: 4,
              backgroundColor: field, borderWidth: dark ? 0 : 1, borderColor: c.hairline,
            }}
          >
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={L('Ask Hope anything', 'হোপকে যা খুশি জিজ্ঞেস করো')}
              placeholderTextColor={c.textSecondary}
              accessibilityLabel={L('Message Hope AI', 'হোপ এআই-কে মেসেজ')}
              multiline
              maxLength={1000}
              style={{ flex: 1, minHeight: 30, maxHeight: 112, paddingTop: Platform.OS === 'ios' ? 6 : 4, paddingBottom: Platform.OS === 'ios' ? 6 : 4, paddingHorizontal: 0, color: c.textPrimary, fontSize: 16, lineHeight: 21 }}
            />
            <Pressable
              onPress={() => send(text)}
              disabled={!canSend}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={L('Send', 'পাঠাও')}
              accessibilityState={{ disabled: !canSend }}
              style={{ width: 32, height: 32, marginLeft: 6, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: PINK, opacity: canSend ? 1 : 0 }}
            >
              <ArrowUp size={18} color="#FFFFFF" strokeWidth={2.5} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
