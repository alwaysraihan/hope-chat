import React, { useEffect, useMemo, useState } from 'react';
import SheetModal from '../../ui/SheetModal';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import LinearGradient from 'react-native-linear-gradient';
import { useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme, useColors } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { Button, IconButton } from '../../ui';
import { isOnHopeList, joinHopeList } from '../../services/v2/hopeAgent';
import HopeCharacter from './HopeCharacter';

type Two = [en: string, bn: string];
/** What Hope is being built to do for people who sell or take bookings, each shown as one example. */
const JOBS: { tab: Two; from: Two; ask: Two; reply: Two; result: Two }[] = [
  {
    tab: ['Comments', 'কমেন্ট'], from: ['A comment on your post', 'তোমার পোস্টে একটি কমেন্ট'],
    ask: ['Price? Is the red one there?', 'দাম কত? লালটা আছে?'],
    reply: ['Yes, the red one is ৳1,250. I’ve sent you a message with the sizes.', 'আছে, লালটা ১,২৫০ টাকা। সাইজগুলো ইনবক্সে পাঠিয়েছি।'],
    result: ['Comment answered, chat started', 'কমেন্টের উত্তর গেছে, চ্যাটও শুরু'],
  },
  {
    tab: ['Messages', 'মেসেজ'], from: ['A message at 2:14 AM', 'রাত ২:১৪-এর মেসেজ'],
    ask: ['Do you deliver to Sylhet?', 'সিলেটে ডেলিভারি দেন?'],
    reply: ['Yes, in 2 to 3 days for ৳120. Shall I note your address?', 'দিই, ২-৩ দিন লাগে, চার্জ ১২০ টাকা। ঠিকানাটা লিখে রাখব?'],
    result: ['Answered while you sleep', 'তুমি ঘুমিয়ে, উত্তর চলে গেছে'],
  },
  {
    tab: ['Orders', 'অর্ডার'], from: ['In a chat with a buyer', 'ক্রেতার সঙ্গে চ্যাটে'],
    ask: ['I’ll take two, size M', 'দুইটা নেব, সাইজ M'],
    reply: ['2 × red, size M: ৳2,500 plus ৳120 delivery. Is that right?', 'লাল ২টি, সাইজ M: ২,৫০০ টাকা, ডেলিভারি ১২০। ঠিক আছে?'],
    result: ['The order is ready for you to check', 'অর্ডার তৈরি, তুমি দেখে নাও'],
  },
  {
    tab: ['Bookings', 'বুকিং'], from: ['Someone wants a call', 'কেউ কলের সময় চায়'],
    ask: ['Are you free on Friday evening?', 'শুক্রবার সন্ধ্যায় সময় হবে?'],
    reply: ['7:00 and 8:30 PM are open. Which one suits you?', 'সন্ধ্যা ৭টা আর রাত ৮:৩০ খালি আছে। কোনটা নেবেন?'],
    result: ['Booked, and both of you get a reminder', 'বুক হয়ে গেছে, দুজনকেই মনে করিয়ে দেবে'],
  },
];

/** Middle of Hope's eyes, measured from the top of the sheet. */
const EYE_Y = 88;
const LOOK = { damping: 18, stiffness: 220, mass: 0.6 };

/** Introduces Hope, says plainly that it is not live, and offers one action. */
export default function HopeSheet({ visible, userId, onClose }: { visible: boolean; userId: string; onClose: () => void }) {
  const c = useColors();
  const { isDark } = useAppTheme();
  const bn = useLanguage().lang === 'bn';
  const L = (en: string, b: string) => (bn ? b : en);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  /** Just asked, in this visit. Opened again later, the sheet introduces Hope as usual. */
  const [done, setDone] = useState(false);
  const [listed, setListed] = useState(false);
  const [cheer, setCheer] = useState(0);
  const [job, setJob] = useState(0);
  const eg = JOBS[job];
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
      const dy = py - EYE_Y;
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
  }, [width, x, y, on]);
  useEffect(() => { if (visible) { setDone(false); setListed(isOnHopeList(userId)); setCheer(0); setJob(0); } }, [visible, userId]);

  return (
    <SheetModal visible={visible} onClose={onClose}>
      {/* A modal is its own window on Android, so gestures need their own root. */}
      <GestureHandlerRootView style={{ maxHeight: '90%' }}>
      <GestureDetector gesture={watch}>
      <View style={{ flexShrink: 1, backgroundColor: c.background, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10, paddingBottom: insets.bottom + 12 }}>
        {/* A soft glow behind Hope that melts into the sheet. */}
        <LinearGradient
          pointerEvents="none"
          colors={isDark ? ['rgba(255,78,140,0.22)', 'rgba(124,92,255,0.08)', 'rgba(255,78,140,0)'] : ['rgba(255,78,140,0.16)', 'rgba(124,92,255,0.07)', 'rgba(255,78,140,0)']}
          locations={[0, 0.5, 1]}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 250, borderTopLeftRadius: 26, borderTopRightRadius: 26 }}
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
          <View style={{ alignItems: 'center', paddingHorizontal: 28, paddingTop: 24 }}>
            <Pressable onPress={() => setCheer(n => n + 1)} accessible={false}>
              <HopeCharacter size={96} cheer={cheer} gaze={gaze} />
            </Pressable>
            <Text accessibilityRole="header" style={{ marginTop: 24, fontSize: 26, fontWeight: '800', letterSpacing: bn ? 0 : -0.8, color: c.textPrimary }}>{done ? L('See you soon!', 'শিগগিরই দেখা হবে!') : L('Hi, I’m Hope', 'হাই, আমি হোপ')}</Text>
            <Text style={{ marginTop: 3, color: c.primary, fontSize: 14, fontWeight: '700' }}>{done ? L('Saved on this phone', 'এই ফোনে সেভ হয়েছে') : L('Coming soon', 'শিগগিরই আসছে')}</Text>
            <Text accessibilityLiveRegion="polite" style={{ marginTop: 10, fontSize: 14.5, lineHeight: 21, color: c.textSecondary, textAlign: 'center' }}>
              {done ? L('I’ll be right here in your search bar when I’m ready.', 'তৈরি হলে আমাকে এখানেই, সার্চ বারে পাবে।') : L('I’ll answer comments and messages, take orders and fill your bookings, even when you’re away.', 'কমেন্ট আর মেসেজের উত্তর দেব, অর্ডার নেব, বুকিং সামলাব। তুমি না থাকলেও।')}
            </Text>
          </View>
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 16, marginHorizontal: 14 }}>
            {JOBS.map((j, i) => (
              <Pressable
                key={j.tab[0]} onPress={() => setJob(i)} hitSlop={{ top: 4, bottom: 4 }}
                accessibilityRole="tab" accessibilityState={{ selected: i === job }}
                style={{ minHeight: 40, paddingHorizontal: 13, borderRadius: 20, justifyContent: 'center', backgroundColor: i === job ? c.textPrimary : c.surface2 }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: i === job ? c.background : c.textPrimary }}>{L(...j.tab)}</Text>
              </Pressable>
            ))}
          </View>
          {/* One example conversation, laid out like a chat. */}
          <View style={{ marginTop: 12, marginHorizontal: 14, borderRadius: 20, backgroundColor: c.cardBg, padding: 14, minHeight: 208 }}>
            <Text style={{ fontSize: 12.5, color: c.textSecondary }}>{L('Example', 'উদাহরণ')} · {L(...eg.from)}</Text>
            <View style={{ alignSelf: 'flex-start', maxWidth: '82%', marginTop: 10, borderRadius: 18, borderBottomLeftRadius: 6, backgroundColor: c.surface2, paddingHorizontal: 13, paddingVertical: 9 }}>
              <Text style={{ fontSize: 15, lineHeight: 21, color: c.textPrimary }}>{L(...eg.ask)}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end', gap: 6, marginTop: 8 }}>
              <View style={{ flexShrink: 1, maxWidth: '82%', borderRadius: 18, borderBottomRightRadius: 6, backgroundColor: c.primaryTint, paddingHorizontal: 13, paddingVertical: 9 }}>
                <Text style={{ fontSize: 15, lineHeight: 21, color: c.textPrimary }}>{L(...eg.reply)}</Text>
              </View>
              <HopeCharacter size={26} tiny still />
            </View>
            <Text style={{ marginTop: 'auto', paddingTop: 12, fontSize: 13.5, fontWeight: '600', color: c.textPrimary }}>{L(...eg.result)}</Text>
          </View>
          <Text style={{ marginTop: 12, marginHorizontal: 28, fontSize: 12.5, lineHeight: 18, color: c.textSecondary, textAlign: 'center' }}>{L('Hope will only see the chats you choose to share with it.', 'তুমি যেসব চ্যাট শেয়ার করবে, হোপ শুধু সেগুলোই দেখবে।')}</Text>
          <View style={{ marginTop: 14, marginHorizontal: 16 }}>
            {done || listed ? <Button variant="secondary" title={L('Done', 'ঠিক আছে')} onPress={onClose} style={{ backgroundColor: c.surface2 }} /> : <Button title={L('Show me when Hope is ready', 'হোপ তৈরি হলে দেখাও')} onPress={() => { joinHopeList(userId); setDone(true); setCheer(n => n + 1); }} />}
          </View>
        </ScrollView>
      </View>
      </GestureDetector>
      </GestureHandlerRootView>
    </SheetModal>
  );
}
