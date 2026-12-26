/** Building blocks of the theme and wallpaper screen: the live chat behind the panel, the strip of designs and the dials. */
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Check, ChevronLeft } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { chatPalette, type AppColors } from '../../context/ThemeContext';
import { useColors } from '../../hooks/useColors';
import { DEFAULT_WALLPAPER, type ThemeEntry, type WallpaperSettings } from '../../services/v2/expression';
import { WALLPAPERS, resolveBackdrop } from '../../services/v2/wallpapers';
import type { ChatSkin } from '../../services/v2/chatSkin';
import ChatAwning from '../message/ChatAwning';
import { haptic } from '../../ui';
import { Bump, Press, SPRING } from '../../ui/motion';

const COVER = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' } as const;

/** Exactly what the chat itself will draw, worked out by the same code. */
export type LookView = {
  key: string;
  source: ReturnType<typeof resolveBackdrop> extends infer B ? (B extends { source: infer S } ? S : never) : never;
  thumb: number | { uri: string } | null;
  bg: string; blur: number; dim: number; dark: boolean;
  incoming: string; incomingText: string; outgoing: string;
  skin: ChatSkin | null;
};

export function viewLook(app: AppColors, isDark: boolean, themes: ThemeEntry[], themeId: number, uri: string | null = null, settings: WallpaperSettings = DEFAULT_WALLPAPER): LookView {
  const b = resolveBackdrop({
    isDark, themes,
    conv: { themePresetId: themeId, wallpaperUri: uri || null }, convWp: settings,
    global: { themePresetId: 1, wallpaperUri: null }, globalWp: DEFAULT_WALLPAPER,
  });
  const c = chatPalette(app, b ? { dark: b.dark, bubbleOut: b.bubbleOut } : null);
  const source = b?.source ?? null;
  return {
    key: `${themeId}|${uri ?? ''}|${settings.color ?? ''}`,
    source,
    thumb: WALLPAPERS.find(w => w.source === source)?.thumb ?? source,
    bg: b?.color ?? app.cardBg,
    blur: b?.blur ?? 0, dim: b?.dim ?? 0, dark: b?.dark ?? isDark,
    incoming: b ? c.surface : c.bubbleIn, incomingText: c.textPrimary, outgoing: c.bubbleOut,
    skin: b?.skin ?? null,
  };
}

/** Designs whose best part is low in the picture. */
const LOW = new Set(['kash', 'shapla', 'city', 'padma', 'moon-cat', 'star-cats', 'cuddle'].map(id => WALLPAPERS.find(w => w.id === id)?.source));

/** The picture or colour of a look, with its blur and dim. The large one has the size it gets in the chat. */
export function Backdrop({ look, small }: { look: LookView; small?: boolean }) {
  const { height } = useWindowDimensions();
  const src = small ? look.thumb : look.source;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: look.bg, overflow: 'hidden' }]}>
      {src != null ? <Image source={src} style={small && typeof src !== 'number' ? COVER : [styles.real, small ? styles.whole : { height }, LOW.has(look.source as number) ? styles.low : styles.high]} resizeMode="cover" blurRadius={small ? look.blur / 4 : look.blur} fadeDuration={0} /> : null}
      {look.dim > 0 ? <View style={[COVER, { backgroundColor: `rgba(0,0,0,${look.dim / 100})` }]} /> : null}
    </View>
  );
}

const SAYS: Record<number, string> = {
  27: 'আজকের দিনটা কেমন গেল? 🍩', 28: 'ঘুম আসছে না, কথা বলবি? 🌙',
  2: 'চাঁদটা দেখেছিস? 🌕', 3: 'কক্সবাজার যাবি? 🌊', 5: 'সূর্যাস্তটা দেখ 🌅', 8: 'শাপলা তুলতে যাবি? 🌸', 24: 'পাহাড়ে যাবি? 🏔️', 22: 'আকাশ ভরা তারা ✨', 25: 'বিড়ালটা ঘুমাচ্ছে 🐱', 26: 'আয়, পাশে বস 🐾',
  6: 'শুভ নববর্ষ! 🎉', 7: 'ঈদ মোবারক 🌙', 9: 'বসন্ত এসে গেছে 🌼', 10: 'বৃষ্টি নামছে ☔', 11: 'শিউলি কুড়াতে যাবি?', 12: 'রাস্তাটা লাল হয়ে আছে 🌺',
  13: 'শরৎ এসে গেছে ☁️', 14: 'জোনাকি দেখতে আয় ✨', 15: 'বিজয়ের শুভেচ্ছা 🇧🇩', 19: 'এক কাপ চা হবে? ☕', 20: 'তোমার চিঠি পেয়েছি 💌', 21: 'তোকে মিস করছি ❤️',
};

/** The header colour the chat gets, behind the back button and title. */
function LookBar({ look }: { look: LookView }) {
  const insets = useSafeAreaInsets();
  if (!look.skin) return null;
  const { bar, line, ink, awning } = look.skin;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 60, backgroundColor: bar, borderBottomWidth: ink ? 2 : StyleSheet.hairlineWidth, borderBottomColor: line }}>
      {awning && ink ? <ChatAwning colors={awning} ink={ink} /> : null}
    </View>
  );
}

/** Three messages in the look's colours. They settle again each time `active` turns on or the colours change. */
export function SampleChat({ look, themeId, active = true }: { look: LookView; themeId: number; active?: boolean }) {
  const s = useSharedValue(1);
  useEffect(() => {
    if (!active) return;
    s.value = 0.94;
    s.value = withSpring(1, SPRING.pop);
  }, [active, look.outgoing, look.incoming, s]);
  const left = useAnimatedStyle(() => ({ transform: [{ scale: s.value }, { translateX: (s.value - 1) * 160 }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ scale: s.value }, { translateX: (1 - s.value) * 160 }] }));
  const ink = look.skin?.ink;
  const pop = (own: boolean) => (ink ? { borderWidth: 2, borderColor: ink, boxShadow: `${own ? -3 : 3}px 3px 0px ${ink}` } : null);
  const text = (color: string) => ({ fontSize: 15.5, lineHeight: 22, color });
  return (
    <View pointerEvents="none" style={styles.chat}>
      <Animated.View style={[styles.bubble, styles.theirs, { backgroundColor: look.incoming }, pop(false), left]}><Text style={text(look.incomingText)}>{SAYS[themeId] ?? 'বাবা খেয়েছিস?'}</Text></Animated.View>
      <Animated.View style={[styles.bubble, styles.mine, { backgroundColor: look.outgoing }, pop(true), right]}><Text style={text('#FFFFFF')}>{SAYS[themeId] ? 'কী সুন্দর! 🥰' : 'হ্যাঁ আম্মু 🥰'}</Text></Animated.View>
      <Animated.View style={[styles.bubble, styles.mine, { backgroundColor: look.outgoing }, pop(true), right]}><Text style={text('#FFFFFF')}>নতুন থিমটা কেমন?</Text></Animated.View>
    </View>
  );
}

/** One picture melting into the next. */
export function FadingBackdrop({ look }: { look: LookView }) {
  const [under, setUnder] = useState(look);
  const last = useRef(look);
  useEffect(() => {
    const before = last.current;
    last.current = look;
    if (before.key !== look.key) setUnder(before);
  }, [look]);
  return (
    <>
      <Backdrop look={under} />
      <Animated.View key={look.key} entering={FadeIn.duration(280)} style={StyleSheet.absoluteFill}><Backdrop look={look} /></Animated.View>
    </>
  );
}

/** Back button and title floating on the preview. */
export function StageTop({ title, onBack }: { title: string; onBack: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.top, { top: insets.top + 6 }]}>
      <Press scale={0.88} onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" style={[styles.round, styles.lifted, { backgroundColor: c.cardBg }]}>
        <ChevronLeft size={24} color={c.textPrimary} strokeWidth={2.3} />
      </Press>
      <View pointerEvents="none" style={styles.middle}>
        <View style={[styles.title, styles.lifted, { backgroundColor: c.cardBg }]}>
          <Text numberOfLines={1} accessibilityRole="header" style={{ fontSize: 15.5, fontWeight: '700', color: c.textPrimary }}>{title}</Text>
        </View>
      </View>
      <View style={styles.round} />
    </View>
  );
}

export type StripItem = { id: string; name: string; look: LookView; label: string };
export const TILE_W = 82;
const TILE_H = 124;
const GAP = 10;

const Tile = memo(function Tile({ item, on, current, bubbles, onPick }: { item: StripItem; on: boolean; current: boolean; bubbles: boolean; onPick: (id: string) => void }) {
  const c = useColors();
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => { p.value = withSpring(on ? 1 : 0, SPRING.settle); }, [on, p]);
  const ring = useAnimatedStyle(() => ({ borderColor: interpolateColor(p.value, [0, 1], ['rgba(0,0,0,0)', c.primary]), transform: [{ scale: 0.94 + 0.06 * p.value }] }));
  return (
    <Press scale={0.93} feel={on ? undefined : 'select'} onPress={() => onPick(item.id)} accessibilityRole="button" accessibilityLabel={`${item.label}${current ? ', in use' : ''}`} accessibilityState={{ selected: on }} style={{ width: TILE_W }}>
      <Animated.View style={[styles.ring, ring]}>
        <View style={[styles.tile, { borderColor: c.hairline }]}>
          <Backdrop look={item.look} small />
          {bubbles ? (
            <>
              {item.look.skin ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 15, backgroundColor: item.look.skin.bar }} /> : null}
              {item.look.skin ? <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 12, backgroundColor: item.look.skin.foot }} /> : null}
              <View style={[styles.mini, { alignSelf: 'flex-start', width: '58%', backgroundColor: item.look.incoming }]} />
              <View style={[styles.mini, { alignSelf: 'flex-end', width: '52%', backgroundColor: item.look.outgoing }]} />
              <View style={[styles.mini, { alignSelf: 'flex-end', width: '38%', backgroundColor: item.look.outgoing }]} />
            </>
          ) : null}
          {current ? <View style={[styles.tick, { backgroundColor: c.primary }]}><Check size={12} color="#FFFFFF" strokeWidth={3.4} /></View> : null}
        </View>
      </Animated.View>
      <Text numberOfLines={1} style={{ textAlign: 'center', marginTop: 5, fontSize: 12, fontWeight: on ? '700' : '500', color: on ? c.textPrimary : c.textSecondary }}>{item.name}</Text>
    </Press>
  );
});

/** Sideways strip of designs. The chosen one slides to the middle. */
export function DesignStrip({ items, value, current, bubbles = true, onPick }: { items: StripItem[]; value: string; current?: string; bubbles?: boolean; onPick: (id: string) => void }) {
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<StripItem>>(null);
  const at = items.findIndex(i => i.id === value);
  // Worked out here, because the list does not know its own size yet when it opens.
  const end = 28 + items.length * (TILE_W + GAP) - GAP - width;
  const offset = Math.max(0, Math.min(end, 14 + at * (TILE_W + GAP) - (width - TILE_W) / 2));
  const [opened] = useState({ x: at < 0 ? 0 : offset, y: 0 });
  const start = useRef(true);
  useEffect(() => {
    if (start.current) { start.current = false; return; }
    if (at >= 0) list.current?.scrollToOffset({ offset, animated: true });
  }, [at, offset]);
  return (
    <FlatList
      ref={list} horizontal data={items} keyExtractor={i => i.id} extraData={`${value}|${current}`}
      showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: GAP }} style={{ flexGrow: 0 }}
      getItemLayout={(_, i) => ({ length: TILE_W + GAP, offset: 14 + i * (TILE_W + GAP), index: i })}
      contentOffset={opened} initialNumToRender={items.length} windowSize={5}
      renderItem={({ item }) => <Tile item={item} on={item.id === value} current={item.id === current} bubbles={bubbles} onPick={onPick} />}
    />
  );
}

/** Real-size chats side by side: swipe to try the next theme. */
export function ThemePager({ items, value, themeIdOf, onChange }: { items: StripItem[]; value: string; themeIdOf: (id: string) => number; onChange: (id: string) => void }) {
  const { width } = useWindowDimensions();
  const pager = useRef<FlatList<StripItem>>(null);
  const at = Math.max(0, items.findIndex(i => i.id === value));
  const here = useRef(at);
  const finger = useRef(false);
  // Chosen in the strip, or changed by the other person: go there. A long way is a cut, not a long slide.
  useEffect(() => {
    if (here.current === at) return;
    const near = Math.abs(here.current - at) === 1;
    here.current = at;
    pager.current?.scrollToOffset({ offset: at * width, animated: near });
  }, [at, width]);
  return (
    <FlatList
      ref={pager} horizontal pagingEnabled data={items} keyExtractor={i => i.id} extraData={value} style={StyleSheet.absoluteFill}
      showsHorizontalScrollIndicator={false} bounces={false} overScrollMode="never" scrollEventThrottle={16}
      initialScrollIndex={at} initialNumToRender={1} maxToRenderPerBatch={2} windowSize={3}
      getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
      onScrollBeginDrag={() => { finger.current = true; }}
      onMomentumScrollEnd={() => { finger.current = false; }}
      onScroll={e => {
        if (!finger.current) return;
        const i = Math.max(0, Math.min(items.length - 1, Math.round(e.nativeEvent.contentOffset.x / width)));
        if (i === here.current) return;
        here.current = i;
        haptic('select');
        onChange(items[i]!.id);
      }}
      renderItem={({ item }) => (
        <View style={{ width, height: '100%' }} accessible accessibilityLabel={`Preview of the ${item.name} theme`}>
          <Backdrop look={item.look} />
          <LookBar look={item.look} />
          <SampleChat look={item.look} themeId={themeIdOf(item.id)} active={item.id === value} />
        </View>
      )}
    />
  );
}

/** Rounded panel over the preview. Scrolls by itself on small phones. */
export function StagePanel({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.panel, { backgroundColor: c.background }]}>
      <ScrollView showsVerticalScrollIndicator={false} bounces={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingTop: 16, paddingBottom: 12, gap: 12 }}>{children}</ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: Math.max(insets.bottom, 14) }}>{footer}</View>
    </View>
  );
}

/** Drag or tap to set a value. Screen readers get plus and minus. */
export function Dial({ label, value, max, step = 5, unit = '%', onChange }: { label: string; value: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const x = useSharedValue(value / max);
  const shown = useRef(value);
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => { if (shown.current !== value) { shown.current = value; x.value = withSpring(value / max, SPRING.settle); } }, [value, max, x]);
  const gesture = useMemo(() => {
    const to = (px: number) => {
      const v = Math.max(0, Math.min(max, Math.round(((px / Math.max(1, w)) * max) / step) * step));
      x.value = withSpring(v / max, SPRING.settle);
      if (v === shown.current) return;
      shown.current = v;
      haptic('select');
      latest.current(v);
    };
    return Gesture.Race(
      Gesture.Pan().activeOffsetX([-6, 6]).failOffsetY([-12, 12]).runOnJS(true).onUpdate(e => to(e.x)),
      Gesture.Tap().runOnJS(true).onEnd(e => to(e.x)),
    );
  }, [w, max, step, x]);
  const filled = useAnimatedStyle(() => ({ width: Math.max(0, Math.min(1, x.value)) * w }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: Math.max(0, Math.min(1, x.value)) * w - 13 }] }));
  const nudge = (d: number) => onChange(Math.max(0, Math.min(max, value + d)));
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max, now: value }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => nudge(e.nativeEvent.actionName === 'increment' ? step : -step)}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: c.textPrimary, fontSize: 14, fontWeight: '600' }}>{label}</Text>
        <Bump value={value}><Text style={{ color: c.textSecondary, fontSize: 13.5, fontVariant: ['tabular-nums'] }}>{`${value}${unit}`}</Text></Bump>
      </View>
      <GestureDetector gesture={gesture}>
        <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height: 40, justifyContent: 'center' }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(120,120,128,0.22)' }}><Animated.View style={[{ height: 6, borderRadius: 3, backgroundColor: c.primary }, filled]} /></View>
          <Animated.View style={[styles.knob, knob]} />
        </View>
      </GestureDetector>
    </View>
  );
}

const lift = { shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4 };
const styles = StyleSheet.create({
  real: { position: 'absolute', left: 0, width: '100%' },
  /** The shape of our own pictures, so a tile shows the chosen end instead of the middle. */
  whole: { height: undefined, aspectRatio: 1080 / 2340 },
  high: { top: 0 },
  low: { bottom: 0 },
  chat: { position: 'absolute', left: 14, right: 14, bottom: 52, gap: 6 },
  bubble: { maxWidth: '78%', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  theirs: { alignSelf: 'flex-start', borderBottomLeftRadius: 6, marginBottom: 4 },
  mine: { alignSelf: 'flex-end', borderBottomRightRadius: 6 },
  top: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'center' },
  middle: { flex: 1, alignItems: 'center', paddingHorizontal: 10 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { height: 38, borderRadius: 19, paddingHorizontal: 16, justifyContent: 'center' },
  lifted: lift,
  ring: { borderWidth: 2.5, borderRadius: 20, padding: 2 },
  tile: { height: TILE_H - 9, borderRadius: 15.5, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, padding: 7, gap: 4, justifyContent: 'flex-end' },
  mini: { height: 10, borderRadius: 5 },
  tick: { position: 'absolute', top: 5, right: 5, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  panel: { marginTop: -26, maxHeight: '66%', borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: -3 }, elevation: 8 },
  knob: { position: 'absolute', left: 0, width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
});
