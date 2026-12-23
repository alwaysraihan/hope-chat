import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Check, Minus, Plus } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import type { ThemeEntry } from '../../services/v2/expression';
import { builtInUri, wallpaperById, wallpaperSource } from '../../services/v2/wallpapers';

const COVER = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' } as const;

/** Sample chat that changes the moment a theme is tapped. */
export function ThemePreviewCard({ theme, wallpaperUri, wallpaperColor, dim = 0, blur = 0 }: { theme: ThemeEntry; wallpaperUri?: string | null; wallpaperColor?: string | null; dim?: number; blur?: number }) {
  const bg = wallpaperColor ?? theme.bg[0];
  const source = wallpaperSource(wallpaperUri) ?? (wallpaperColor || !theme.wallpaper ? null : wallpaperSource(builtInUri(theme.wallpaper)));
  const inner = (
    <View style={{ paddingHorizontal: 14, paddingVertical: 26, gap: 6 }}>
      <View style={{ alignSelf: 'flex-start', backgroundColor: theme.incoming, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 12, paddingVertical: 8 }}>
        <Text style={{ fontSize: 15, color: theme.incomingText }}>বাবা খেয়েছিস?</Text>
      </View>
      <View style={{ alignSelf: 'flex-end', backgroundColor: theme.outgoing, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 12, paddingVertical: 8 }}>
        <Text style={{ fontSize: 15, color: theme.outgoingText }}>হ্যাঁ আম্মু 🥰</Text>
      </View>
      <View style={{ alignSelf: 'flex-end', backgroundColor: theme.outgoing, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 12, paddingVertical: 8 }}>
        <Text style={{ fontSize: 15, color: theme.outgoingText }}>নতুন থিমটা কেমন?</Text>
      </View>
    </View>
  );
  return (
    <View style={{ marginHorizontal: 14, borderRadius: 24, overflow: 'hidden', backgroundColor: bg }} accessible accessibilityLabel={`Preview of the ${theme.name} theme`}>
      {source != null ? <Image source={source} style={COVER} resizeMode="cover" blurRadius={blur} /> : null}
      {dim > 0 ? <View pointerEvents="none" style={[COVER, { backgroundColor: `rgba(0,0,0,${Math.min(90, dim) / 100})` }]} /> : null}
      {inner}
    </View>
  );
}

export function ThemeTile({ theme, width, active, onPress }: { theme: ThemeEntry; width: number; active: boolean; onPress: () => void }) {
  const c = useColors();
  const badge = theme.animated ? 'Animated' : theme.group;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${theme.name} theme, ${badge}${active ? ', selected' : ''}`}
      accessibilityState={{ selected: active }}
      style={{ width, borderRadius: 18, padding: 8, backgroundColor: c.cardBg, borderWidth: 2.5, borderColor: active ? c.primaryStrong : 'transparent' }}
    >
      <View style={{ height: 104, borderRadius: 12, overflow: 'hidden', backgroundColor: theme.bg[0] }}>
        {theme.wallpaper ? <Image source={wallpaperById(theme.wallpaper)!.thumb} style={COVER} resizeMode="cover" /> : null}
        <View style={{ flex: 1, padding: 8, gap: 5, justifyContent: 'center' }}>
        <View style={{ alignSelf: 'flex-start', width: '60%', height: 12, borderRadius: 6, backgroundColor: theme.incoming }} />
        <View style={{ alignSelf: 'flex-end', width: '55%', height: 12, borderRadius: 6, backgroundColor: theme.outgoing }} />
        </View>
        {active ? (
          <View style={{ position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: c.primaryStrong, alignItems: 'center', justifyContent: 'center' }}>
            <Check size={13} color="#FFFFFF" strokeWidth={3} />
          </View>
        ) : null}
      </View>
      <Text style={{ textAlign: 'center', marginTop: 6, fontSize: 13, fontWeight: '600', color: c.textPrimary }} numberOfLines={1}>{theme.name}</Text>
      <Text style={{ textAlign: 'center', fontSize: 11.5, color: c.textSecondary }}>{badge}</Text>
    </Pressable>
  );
}

/** A labelled number with minus and plus, since a slider is not in this build. */
export function Stepper({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (v: number) => void }) {
  const c = useColors();
  const btn = (delta: number, Icon: typeof Plus, name: string) => (
    <Pressable onPress={() => onChange(Math.max(0, Math.min(max, value + delta)))} accessibilityRole="button" accessibilityLabel={`${name} ${label}`} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={18} color={c.textPrimary} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 14, gap: 8 }} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max, now: value, text: `${value} percent` }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => onChange(Math.max(0, Math.min(max, value + (e.nativeEvent.actionName === 'increment' ? 5 : -5))))}>
      <Text style={{ flex: 1, color: c.textPrimary, fontSize: 15.5, fontWeight: '500' }}>{label}</Text>
      {btn(-5, Minus, 'Decrease')}
      <Text style={{ width: 48, textAlign: 'center', color: c.textPrimary, fontSize: 15, fontVariant: ['tabular-nums'] }}>{`${value}%`}</Text>
      {btn(5, Plus, 'Increase')}
    </View>
  );
}
