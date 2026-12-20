/**
 * Hope AI 2.0: your personal agent. Hope is not live yet, so every answer is honest: nothing was done,
 * what Hope will do when it is live, and that it is coming soon. It never claims to act, and it never
 * promises a notification. Messages live only in this screen's state. Bangla and English everywhere.
 */
import { useAppTheme } from '../context/ThemeContext';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, FlatList, KeyboardAvoidingView, Platform, Pressable, StatusBar, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, withDelay } from 'react-native-reanimated';
import {
  ArrowUp, Bot, CalendarClock, ChevronLeft, ImagePlus, Languages, ListChecks, MessageCircleReply, PenLine, ShoppingBag,
} from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { useChithiLang } from '../services/chithiLang';
import { useAppSelector } from '../hooks/redux';
import HopeCharacter from '../components/hope/HopeCharacter';

type Bi = [string, string]; // [en, bn]
type Msg = { id: string; from: 'me' | 'hope'; text: string; replies?: { key: string; label: string }[] };

const PINK = '#FF4E8C';

type Cap = { key: string; Icon: React.ComponentType<{ size?: number; color?: string }>; tint: string; title: Bi; desc: Bi; ask: Bi; head: Bi; will: Bi };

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

/** A card with a press scale of 0.97 and a dip in opacity. */
const Pop = memo(function Pop({ onPress, label, style, children }: { onPress: () => void; label: string; style?: object; children: React.ReactNode }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: 1 - (1 - s.value) * 8 }));
  return (
    <Animated.View style={[a, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => { s.value = withTiming(0.97, { duration: 90 }); }}
        onPressOut={() => { s.value = withTiming(1, { duration: 140 }); }}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{ flex: 1 }}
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
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }, st]} />;
}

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
  const list = useRef<FlatList<Msg>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  const lastKind = useRef('general');

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { sub.remove(); if (timer.current) clearTimeout(timer.current); };
  }, []);

  // A gentle idle float for the hero mascot, off when Reduce Motion is on.
  const floatY = useSharedValue(0);
  useEffect(() => {
    if (reduced) { floatY.value = 0; return; }
    floatY.value = withRepeat(withSequence(withTiming(-5, { duration: 1600, easing: Easing.inOut(Easing.ease) }), withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.ease) })), -1);
    return () => cancelAnimation(floatY);
  }, [reduced, floatY]);
  const floatStyle = useAnimatedStyle(() => ({ transform: [{ translateY: floatY.value }] }));
  const wiggle = useSharedValue(0);
  const wiggleStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${wiggle.value}deg` }, { scale: 1 + Math.abs(wiggle.value) * 0.01 }] }));
  const poke = () => {
    setCheer(n => n + 1);
    if (!reduced) wiggle.value = withSequence(withTiming(-12, { duration: 80 }), withTiming(12, { duration: 120 }), withTiming(-8, { duration: 100 }), withTiming(0, { duration: 100 }));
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
  const cardBg = dark ? c.surface : '#FFFFFF';

  const hero = (
    <View style={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8 }}>
      <View style={{ alignItems: 'center' }}>
        <Pressable onPress={poke} accessibilityRole="button" accessibilityLabel={L('Hope, tap to say hi', 'হোপ, হাই বলতে ট্যাপ করো')} hitSlop={10}>
          <Animated.View style={floatStyle}>
            <Animated.View style={wiggleStyle}>
              <HopeCharacter size={92} cheer={cheer} />
            </Animated.View>
          </Animated.View>
        </Pressable>
        <Text accessibilityRole="header" style={{ marginTop: 16, fontSize: 25, lineHeight: 33, fontWeight: '800', letterSpacing: -0.5, color: c.textPrimary, textAlign: 'center' }}>
          {first ? L(`Hi ${first}, I'm Hope`, `হাই ${first}, আমি হোপ`) : L("Hi, I'm Hope", 'হাই, আমি হোপ')}
        </Text>
        <Text style={{ marginTop: 6, fontSize: 15, lineHeight: 22, color: c.textSecondary, textAlign: 'center', maxWidth: 320 }}>
          {L('Your personal agent that works for you in HopeChat and Hopenity.', 'তোমার পার্সোনাল এজেন্ট, যে হোপচ্যাট ও হোপেনিটিতে তোমার হয়ে কাজ করবে।')}
        </Text>
      </View>
      <View style={{ marginTop: 22, flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {CAPS.map(cap => (
          <Pop
            key={cap.key}
            onPress={() => send(T(cap.ask), cap.key)}
            label={`${T(cap.title)}. ${T(cap.desc)}`}
            style={{ width: '48%', flexGrow: 1, minHeight: 132, borderRadius: 20, backgroundColor: cardBg, borderWidth: 1, borderColor: c.hairline }}
          >
            <View style={{ padding: 14 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: `${cap.tint}${dark ? '33' : '1F'}` }}>
                <cap.Icon size={20} color={cap.tint} />
              </View>
              <Text style={{ marginTop: 10, fontSize: 15, lineHeight: 21, fontWeight: '700', color: c.textPrimary }}>{T(cap.title)}</Text>
              <Text style={{ marginTop: 2, fontSize: 12.5, lineHeight: 18, color: c.textSecondary }}>{T(cap.desc)}</Text>
            </View>
          </Pop>
        ))}
      </View>
    </View>
  );

  const renderItem = ({ item, index }: { item: Msg; index: number }) => {
    if (item.from === 'me') {
      return (
        <View style={{ alignSelf: 'flex-end', maxWidth: '84%', paddingHorizontal: 16 }}>
          <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderBottomRightRadius: 6, backgroundColor: PINK }}>
            <Text accessibilityLabel={`${L('You', 'তুমি')}: ${item.text}`} style={{ fontSize: 15, lineHeight: 22, color: '#FFFFFF' }}>{item.text}</Text>
          </View>
        </View>
      );
    }
    const isLast = index === msgs.length - 1;
    return (
      <View style={{ paddingHorizontal: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, maxWidth: '94%' }}>
          <HopeCharacter size={30} tiny still />
          <View style={{ flexShrink: 1, padding: 14, borderRadius: 20, borderTopLeftRadius: 6, backgroundColor: cardBg, borderWidth: 1, borderColor: c.hairline }}>
            <Text accessibilityLabel={`Hope AI: ${item.text}`} style={{ fontSize: 15, lineHeight: 22, color: c.textPrimary }}>{item.text}</Text>
          </View>
        </View>
        {item.replies && isLast && !typing ? (
          <View style={{ marginTop: 10, marginLeft: 38, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {item.replies.map(r => (
              <Pressable
                key={r.key}
                onPress={() => send(r.label, r.key)}
                accessibilityRole="button"
                accessibilityLabel={r.label}
                style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: PINK, backgroundColor: pressed ? c.primaryTint : 'transparent' })}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: dark ? '#FF7FAD' : '#FF4E8C' }}>{r.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    );
  };

  const seg = (code: 'bn' | 'en', label: string, name: string) => {
    const on = lang === code;
    return (
      <Pressable
        key={code}
        onPress={() => setLang(code)}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={name}
        style={{ minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <View style={{ minWidth: 38, height: 30, paddingHorizontal: 8, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? PINK : 'transparent' }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: on ? '#FFFFFF' : c.textSecondary }}>{label}</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background, paddingTop: insets.top }}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 4, paddingRight: 8, minHeight: 60, borderBottomWidth: 1, borderBottomColor: c.hairline }}>
        <Pressable onPress={navigation.goBack} accessibilityRole="button" accessibilityLabel={L('Back', 'পেছনে')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <ChevronLeft size={26} color={c.textPrimary} />
        </Pressable>
        <View style={{ flex: 1, marginLeft: 2 }}>
          <Text accessibilityRole="header" style={{ fontSize: 18, fontWeight: '800', color: c.textPrimary }}>Hope AI</Text>
          <View style={{ alignSelf: 'flex-start', marginTop: 2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: c.primaryTint }}>
            <Text numberOfLines={1} style={{ fontSize: 11.5, fontWeight: '700', color: dark ? '#FF7FAD' : '#FF4E8C' }}>
              {L('Personal agent · Coming soon', 'পার্সোনাল এজেন্ট · শিগগিরই আসছে')}
            </Text>
          </View>
        </View>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 22, backgroundColor: c.surface }}>
          {seg('bn', 'বাং', 'বাংলা')}
          {seg('en', 'EN', 'English')}
        </View>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={list}
          data={msgs}
          extraData={`${lang}${typing}`}
          keyExtractor={m => m.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          ListHeaderComponent={empty ? hero : undefined}
          contentContainerStyle={{ paddingVertical: 16, gap: 12, flexGrow: 1 }}
          onContentSizeChange={() => { if (!empty) list.current?.scrollToEnd({ animated: true }); }}
          renderItem={renderItem}
          ListFooterComponent={typing ? (
            <View accessibilityLabel={L('Hope AI is typing', 'হোপ এআই লিখছে')} accessibilityLiveRegion="polite" style={{ paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <HopeCharacter size={30} tiny still />
              <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingVertical: 16, borderRadius: 20, borderTopLeftRadius: 6, backgroundColor: cardBg, borderWidth: 1, borderColor: c.hairline }}>
                {[0, 160, 320].map(d => <Dot key={d} delay={d} color={PINK} still={reduced} />)}
              </View>
            </View>
          ) : undefined}
        />
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: insets.bottom + 6, borderTopWidth: 1, borderTopColor: c.hairline, backgroundColor: c.background }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={L('Ask Hope anything', 'হোপকে যা খুশি জিজ্ঞেস করো')}
              placeholderTextColor={c.textSecondary}
              accessibilityLabel={L('Message Hope AI', 'হোপ এআই-কে মেসেজ')}
              multiline
              maxLength={1000}
              style={{ flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, borderRadius: 22, backgroundColor: c.surface, color: c.textPrimary, fontSize: 15 }}
            />
            <Pressable
              onPress={() => send(text)}
              disabled={!canSend}
              accessibilityRole="button"
              accessibilityLabel={L('Send', 'পাঠাও')}
              accessibilityState={{ disabled: !canSend }}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: canSend ? PINK : c.surface }}
            >
              <ArrowUp size={22} color={canSend ? '#FFFFFF' : c.textSecondary} />
            </Pressable>
          </View>
          <Text style={{ marginTop: 6, fontSize: 11.5, lineHeight: 16, textAlign: 'center', color: c.textSecondary }}>
            {L("Hope AI is in preview. It can't take actions yet.", 'হোপ এআই এখন প্রিভিউতে আছে। এখনো কোনো কাজ করতে পারে না।')}
          </Text>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
