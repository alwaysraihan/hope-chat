import React, { useEffect, useMemo, useState } from 'react';
import SheetModal from '../../ui/SheetModal';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import LinearGradient from 'react-native-linear-gradient';
import Animated, { FadeIn, FadeInDown, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { Bell, Check, Lock, MessagesSquare, PenLine, Search, X, type LucideIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme, useColors } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { Button, IconButton } from '../../ui';
import { isOnHopeList, joinHopeList } from '../../services/v2/hopeAgent';
import HopeCharacter from './HopeCharacter';

type Two = [en: string, bn: string];
type Line = { who?: Two; text: Two };
/** Everyday things Hope is being built to help with. Each one is an example: a question, and the kind of answer Hope would give. */
const HELPS: { Icon: LucideIcon; tab: Two; ask: Two; head: Two; lines: Line[]; foot: Two }[] = [
  {
    Icon: MessagesSquare, tab: ['Catch me up', 'কী কী মিস করলাম'],
    ask: ['What did I miss in Family?', 'ফ্যামিলি গ্রুপে কী কথা হলো?'],
    head: ['46 messages, in short', '৪৬টা মেসেজ, অল্প কথায়'],
    lines: [
      { who: ['Ammu', 'আম্মু'], text: ['lunch at Nanu’s, Friday 1 PM', 'শুক্রবার দুপুর ১টায় নানুর বাসায় দাওয়াত'] },
      { who: ['Rafi', 'রাফি'], text: ['passed his exam', 'পরীক্ষায় পাস করেছে'] },
    ],
    foot: ['Ammu is waiting for your answer', 'আম্মু তোমার উত্তরের অপেক্ষায়'],
  },
  {
    Icon: PenLine, tab: ['Help me reply', 'উত্তর লিখে দাও'],
    ask: ['Tell Tania I’ll be late, nicely', 'তানিয়াকে সুন্দর করে বলো, দেরি হবে'],
    head: ['Here’s a reply for Tania', 'তানিয়ার জন্য উত্তর'],
    lines: [{ text: ['Sorry, stuck in traffic! 20 more minutes. Order the tea, it’s on me.', 'সরি রে, জ্যামে আটকে গেছি! আর ২০ মিনিট। চা অর্ডার দে, আজকে আমি খাওয়াব।'] }],
    foot: ['Nothing is sent until you tap send', 'তুমি না পাঠালে কিছুই যাবে না'],
  },
  {
    Icon: Search, tab: ['Find it', 'খুঁজে দাও'],
    ask: ['Which bus did Abbu say to take?', 'আব্বু কোন বাসে যেতে বলেছিল?'],
    head: ['Found in your chat with Abbu', 'আব্বুর চ্যাটে পেয়েছি'],
    lines: [{ who: ['12 December', '১২ ডিসেম্বর'], text: ['Take the 7:30 morning bus from Gabtoli.', 'গাবতলী থেকে সকাল সাড়ে ৭টার বাসে উঠবা।'] }],
    foot: ['Tap to go to the message', 'চাপলে মেসেজটায় নিয়ে যাবে'],
  },
  {
    Icon: Bell, tab: ['Remind me', 'মনে করিয়ে দাও'],
    ask: ['Remind me to call Nanu tonight', 'রাতে নানুকে ফোন দিতে মনে করিয়ে দিও'],
    head: ['I’ll remind you', 'মনে করিয়ে দেব'],
    lines: [{ who: ['Today, 8:00 PM', 'আজ রাত ৮টা'], text: ['Call Nanu', 'নানুকে ফোন দেওয়া'] }],
    foot: ['You can change the time', 'সময় বদলানো যাবে'],
  },
];

/** Middle of Hope's eyes, measured from the top of the sheet (normal, and on a short phone). */
const EYE_Y = 84;
const EYE_Y_SHORT = 54;
/** Below this window height (dp) the top of the sheet tightens so it all fits, as on a 640 dp phone. */
const SHORT_SCREEN = 720;
const LOOK = { damping: 18, stiffness: 220, mass: 0.6 };

/** Introduces Hope, says plainly that it is not live, and offers one action. */
export default function HopeSheet({ visible, userId, onClose }: { visible: boolean; userId: string; onClose: () => void }) {
  const c = useColors();
  const { isDark } = useAppTheme();
  const bn = useLanguage().lang === 'bn';
  const L = (en: string, b: string) => (bn ? b : en);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const short = height < SHORT_SCREEN;
  const eyeY = short ? EYE_Y_SHORT : EYE_Y;
  /** Just asked, in this visit. Opened again later, the sheet introduces Hope as usual. */
  const [done, setDone] = useState(false);
  const [listed, setListed] = useState(false);
  const [cheer, setCheer] = useState(0);
  const [pick, setPick] = useState(0);
  const eg = HELPS[pick];
  const [sizes, setSizes] = useState({ box: 0, content: 0 });

  // Hope watches the finger anywhere on the sheet. The gesture never activates, so taps and
  // scrolling work as usual, and it runs on the UI thread so the eyes don't lag.
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const on = useSharedValue(0);
  const gaze = useMemo(() => ({ x, y, on }), [x, y, on]);
  const watch = useMemo(() => {
    const aim = (px: number, py: number) => {
      'worklet';
      const dx = px - width / 2;
      const dy = py - eyeY;
      // Full turn once the finger is a little away; gentler when it is right on the face.
      const d = Math.max(Math.hypot(dx, dy), 90);
      x.value = withSpring(dx / d, LOOK);
      y.value = withSpring(dy / d, LOOK);
    };
    return Gesture.Manual()
      .onTouchesDown(e => { const t = e.allTouches[0]; if (t) aim(t.x, t.y); on.value = withTiming(1, { duration: 120 }); })
      .onTouchesMove(e => { const t = e.allTouches[0]; if (t) aim(t.x, t.y); })
      .onTouchesUp(e => { if (e.numberOfTouches === 0) on.value = withDelay(700, withTiming(0, { duration: 350 })); })
      .onTouchesCancelled(() => { on.value = withDelay(700, withTiming(0, { duration: 350 })); });
  }, [width, eyeY, x, y, on]);
  useEffect(() => { if (visible) { setDone(false); setListed(isOnHopeList(userId)); setCheer(0); setPick(0); } }, [visible, userId]);

  return (
    <SheetModal visible={visible} onClose={onClose}>
      {/* A modal is its own window on Android, so gestures need their own root. */}
      <GestureHandlerRootView style={{ maxHeight: '90%' }}>
      <GestureDetector gesture={watch}>
      <View style={{ flexShrink: 1, backgroundColor: c.background, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12) + 4 }}>
        {/* A soft glow behind Hope that melts into the sheet. */}
        <LinearGradient
          pointerEvents="none"
          colors={isDark ? ['rgba(255,78,140,0.22)', 'rgba(124,92,255,0.08)', 'rgba(255,78,140,0)'] : ['rgba(255,78,140,0.16)', 'rgba(124,92,255,0.07)', 'rgba(255,78,140,0)']}
          locations={[0, 0.5, 1]}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 220, borderTopLeftRadius: 26, borderTopRightRadius: 26 }}
        />
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.hairline, alignSelf: 'center' }} />
        <View style={{ position: 'absolute', top: 10, right: 10, zIndex: 1 }}>
          <IconButton onPress={onClose} label={L('Close', 'বন্ধ করো')} icon={<X size={20} color={c.textPrimary} />} />
        </View>
        <ScrollView
          bounces={false}
          showsVerticalScrollIndicator={false}
          scrollEnabled={sizes.content > sizes.box + 1}
          onLayout={e => { const box = e.nativeEvent.layout.height; setSizes(s => ({ ...s, box })); }}
          onContentSizeChange={(_w, content) => setSizes(s => ({ ...s, content }))}
        >
          <View style={{ alignItems: 'center', paddingHorizontal: 24, paddingTop: short ? 10 : 26 }}>
            <Pressable onPress={() => setCheer(n => n + 1)} accessible={false}>
              <HopeCharacter size={short ? 56 : 84} cheer={cheer} gaze={gaze} />
            </Pressable>
            <Text accessibilityRole="header" style={{ marginTop: short ? 8 : 16, fontSize: 24, fontWeight: '800', letterSpacing: bn ? 0 : -0.8, color: c.textPrimary }}>{done ? L('See you soon!', 'শিগগিরই দেখা হবে!') : L('Hi, I’m Hope', 'হাই, আমি হোপ')}</Text>
            <Text style={{ marginTop: 1, color: c.primary, fontSize: 14, fontWeight: '700' }}>{done ? L('Saved on this phone', 'এই ফোনে সেভ হয়েছে') : L('Coming soon', 'শিগগিরই আসছে')}</Text>
            <Text accessibilityLiveRegion="polite" style={{ marginTop: 4, fontSize: 14.5, lineHeight: 21, color: c.textSecondary, textAlign: 'center' }}>
              {done ? L('I’ll be right here in your search bar when I’m ready.', 'তৈরি হলে আমাকে এখানেই, সার্চ বারে পাবে।') : L('I’ll help with your everyday chats.', 'তোমার প্রতিদিনের চ্যাটে সাহায্য করব।')}
            </Text>
          </View>
          {/* One example, laid out like a chat with Hope. The fixed height keeps the sheet still between examples. */}
          <View style={{ marginTop: short ? 8 : 14, marginHorizontal: 16, minHeight: 170 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Text style={{ fontSize: 13, color: c.textSecondary }}>{L('Example', 'উদাহরণ')}</Text>
              <Animated.View key={`ask-${pick}`} entering={FadeIn.duration(160)} style={{ flexShrink: 1, borderRadius: 20, borderBottomRightRadius: 6, backgroundColor: c.primary, paddingHorizontal: 14, paddingVertical: 9 }}>
                <Text style={{ fontSize: 15.5, lineHeight: 21, color: '#FFFFFF' }}>{L(...eg.ask)}</Text>
              </Animated.View>
            </View>
            <Animated.View key={`answer-${pick}`} entering={FadeInDown.delay(140).duration(240)} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8, marginRight: 16 }}>
              <HopeCharacter size={28} tiny still />
              <View accessibilityLiveRegion="polite" style={{ flex: 1, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: c.cardBg, paddingHorizontal: 14, paddingVertical: 10 }}>
                <Text style={{ fontSize: 15.5, lineHeight: 21, fontWeight: '700', color: c.textPrimary }}>{L(...eg.head)}</Text>
                {eg.lines.map(l => (
                  <Text key={l.text[0]} style={{ marginTop: 5, fontSize: 15, lineHeight: 21, color: c.textPrimary }}>
                    {l.who ? <Text style={{ fontWeight: '600' }}>{L(...l.who)}: </Text> : null}
                    {L(...l.text)}
                  </Text>
                ))}
                <Text style={{ marginTop: 6, fontSize: 13, lineHeight: 18, color: c.textSecondary }}>{L(...eg.foot)}</Text>
              </View>
            </Animated.View>
          </View>

          <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12, marginHorizontal: 16 }}>
            {HELPS.map(({ Icon, tab }, i) => {
              const on2 = i === pick;
              return (
                <Pressable
                  key={tab[0]} onPress={() => setPick(i)}
                  accessibilityRole="tab" accessibilityState={{ selected: on2 }}
                  style={{ flexGrow: 1, flexBasis: '46%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14, borderWidth: 1.5, borderColor: on2 ? c.primary : 'transparent', backgroundColor: on2 ? c.primaryTint : c.surface2 }}
                >
                  <Icon size={18} color={on2 ? c.primary : c.textSecondary} />
                  <Text style={{ flexShrink: 1, fontSize: 14.5, fontWeight: '600', color: c.textPrimary }}>{L(...tab)}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 12, marginHorizontal: 24 }}>
            <Lock size={14} color={c.textSecondary} style={{ marginTop: 2 }} />
            <Text style={{ flexShrink: 1, fontSize: 13, lineHeight: 18, color: c.textSecondary }}>{L('Hope will only see the chats you share with it.', 'যে চ্যাট তুমি শেয়ার করবে, হোপ শুধু সেটাই দেখবে।')}</Text>
          </View>
        </ScrollView>
        {/* Outside the scroll area, so the one action is always on screen, even on a short phone or with
            Bangla or large text: only the example above scrolls then. */}
        <View style={{ marginTop: done || listed ? 8 : 12, marginHorizontal: 16 }}>
          {done || listed ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
              <Check size={18} color={c.primary} strokeWidth={2.6} />
              <Text style={{ flexShrink: 1, fontSize: 15, fontWeight: '600', color: c.textPrimary }}>{L('You’ll see it here when Hope is ready', 'হোপ তৈরি হলে এখানেই দেখতে পাবে')}</Text>
            </View>
          ) : (
            <Button title={L('Show me when Hope is ready', 'হোপ তৈরি হলে দেখাও')} onPress={() => { joinHopeList(userId); setDone(true); setCheer(n => n + 1); }} />
          )}
        </View>
      </View>
      </GestureDetector>
      </GestureHandlerRootView>
    </SheetModal>
  );
}
