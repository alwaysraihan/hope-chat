import React, { useEffect, useMemo, useState } from 'react';
import SheetModal from '../../ui/SheetModal';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { CalendarDays, Lock, MessageCircle, SquarePen, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';
import { Button, IconButton } from '../../ui';
import { isOnHopeList, joinHopeList } from '../../services/v2/hopeAgent';
import HopeCharacter from './HopeCharacter';

const CAN_DO = [
  { Icon: MessageCircle, title: 'Catch up in seconds', body: 'Summaries of busy groups and long chats' },
  { Icon: SquarePen, title: 'Reply in your own voice', body: 'Drafts in Bangla, English or Banglish' },
  { Icon: CalendarDays, title: 'Plans and bookings', body: 'Finds a free slot and reminds you' },
];

/** Middle of Hope's eyes, measured from the top of the sheet. */
const EYE_Y = 88;
const LOOK = { damping: 18, stiffness: 220, mass: 0.6 };

/** Introduces Hope, says plainly that it is not live, and offers one action. */
export default function HopeSheet({ visible, userId, onClose }: { visible: boolean; userId: string; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [done, setDone] = useState(false);
  const [cheer, setCheer] = useState(0);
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
  useEffect(() => { if (visible) { setDone(isOnHopeList(userId)); setCheer(0); } }, [visible, userId]);

  return (
    <SheetModal visible={visible} onClose={onClose}>
      {/* A modal is its own window on Android, so gestures need their own root. */}
      <GestureHandlerRootView style={{ maxHeight: '90%' }}>
      <GestureDetector gesture={watch}>
      <View style={{ flexShrink: 1, backgroundColor: c.background, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10, paddingBottom: insets.bottom + 12 }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.hairline, alignSelf: 'center' }} />
        <View style={{ position: 'absolute', top: 10, right: 10, zIndex: 1 }}>
          <IconButton onPress={onClose} label="Close" icon={<X size={20} color={c.textPrimary} />} />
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
            <Text accessibilityRole="header" style={{ marginTop: 24, fontSize: 26, fontWeight: '800', letterSpacing: -0.8, color: c.textPrimary }}>{done ? 'See you soon!' : 'Hi, I’m Hope'}</Text>
            <View style={{ marginTop: 7, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: c.primaryTint }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.primary }} />
              <Text style={{ color: c.primaryDark, fontSize: 12, fontWeight: '700' }}>{done ? 'Saved on this phone' : 'Your personal AI agent · Coming soon'}</Text>
            </View>
            <Text accessibilityLiveRegion="polite" style={{ marginTop: 10, fontSize: 14.5, lineHeight: 21, color: c.textSecondary, textAlign: 'center' }}>
              {done ? 'I’ll be right here in your search bar when I’m ready.' : 'I’ll catch you up, help you reply and keep your plans on track, right inside your chats.'}
            </Text>
          </View>
          <View style={{ marginTop: 16, marginHorizontal: 14, borderRadius: 18, backgroundColor: c.cardBg, paddingVertical: 4 }}>
            {CAN_DO.map(({ Icon, title, body }) => (
              <View key={title} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 8 }}>
                <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.primaryTint, alignItems: 'center', justifyContent: 'center' }}><Icon size={19} color={c.primary} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: '700' }}>{title}</Text>
                  <Text style={{ color: c.textSecondary, fontSize: 13 }}>{body}</Text>
                </View>
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, marginHorizontal: 24 }}>
            <Lock size={14} color={c.textSecondary} style={{ marginTop: 2 }} />
            <Text style={{ flex: 1, fontSize: 12.5, lineHeight: 18, color: c.textSecondary }}>Hope will only see the chats you choose to share with it.</Text>
          </View>
          <View style={{ marginTop: 14, marginHorizontal: 16 }}>
            {done ? <Button variant="secondary" title="Done" onPress={onClose} style={{ backgroundColor: c.surface2 }} /> : <Button title="Show me when Hope is ready" onPress={() => { joinHopeList(userId); setDone(true); setCheer(n => n + 1); }} />}
          </View>
        </ScrollView>
      </View>
      </GestureDetector>
      </GestureHandlerRootView>
    </SheetModal>
  );
}
