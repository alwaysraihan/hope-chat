import React from 'react';
import { ImageBackground, Modal, Pressable, Text, View } from 'react-native';
import { Check, Minus, Plus } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import { Button } from '../../ui';
import type { ThemeEntry } from '../../services/v2/expression';

/** Sample chat that changes the moment a theme is tapped. */
export function ThemePreviewCard({ theme, wallpaperUri, wallpaperColor, dim = 0, blur = 0 }: { theme: ThemeEntry; wallpaperUri?: string | null; wallpaperColor?: string | null; dim?: number; blur?: number }) {
  const bg = wallpaperColor ?? theme.bg[0];
  const inner = (
    <View style={{ padding: 14, gap: 6 }}>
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
      {wallpaperUri ? <ImageBackground source={{ uri: wallpaperUri }} resizeMode="cover" blurRadius={blur}>{inner}<View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: `rgba(0,0,0,${dim / 100})` }} /></ImageBackground> : inner}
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
      <View style={{ height: 86, borderRadius: 12, overflow: 'hidden', backgroundColor: theme.bg[0], padding: 8, gap: 5, justifyContent: 'center' }}>
        <View style={{ alignSelf: 'flex-start', width: '60%', height: 12, borderRadius: 6, backgroundColor: theme.incoming }} />
        <View style={{ alignSelf: 'flex-end', width: '55%', height: 12, borderRadius: 6, backgroundColor: theme.outgoing }} />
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

/** Apply sheet: this chat only (pre-selected) or all chats. */
export function ApplyThemeSheet({ visible, theme, canScope, isGroup, onClose, onApply }: { visible: boolean; theme: ThemeEntry; canScope: boolean; isGroup: boolean; onClose: () => void; onApply: (scope: 'chat' | 'all') => void }) {
  const c = useColors();
  const [scope, setScope] = React.useState<'chat' | 'all'>('chat');
  const opts: Array<['chat' | 'all', string, string]> = [
    ['chat', 'Just this chat', isGroup ? 'Everyone in the group sees it, and the chat says who changed it.' : 'You and the other person see it. They are told you changed it.'],
    ['all', 'All my chats', 'Applies to chats you have not set up yourself, on this phone.'],
  ];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
        <Pressable onPress={e => e.stopPropagation?.()} accessible={false} style={{ backgroundColor: c.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 28 }}>
          <Text style={{ color: c.textPrimary, fontSize: 18, fontWeight: '800', padding: 18 }} accessibilityRole="header">{`Use ${theme.name}`}</Text>
          <View style={{ marginHorizontal: 14, borderRadius: 18, backgroundColor: c.cardBg, overflow: 'hidden' }}>
            {opts.filter(o => canScope || o[0] === 'all').map(([k, t, s], i) => (
              <Pressable key={k} onPress={() => setScope(k)} accessibilityRole="radio" accessibilityState={{ checked: scope === k }} accessibilityLabel={`${t}. ${s}`} style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 12, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.hairline }}>
                <View style={{ flex: 1, paddingVertical: 10 }}>
                  <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: '600' }}>{t}</Text>
                  <Text style={{ color: c.textSecondary, fontSize: 13 }}>{s}</Text>
                </View>
                <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: scope === k ? c.primaryStrong : c.textTertiary, alignItems: 'center', justifyContent: 'center' }}>
                  {scope === k ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.primaryStrong }} /> : null}
                </View>
              </Pressable>
            ))}
          </View>
          {isGroup ? <Text style={{ color: c.textSecondary, fontSize: 13, paddingHorizontal: 20, paddingTop: 10 }}>In a group, only an admin can change the theme.</Text> : null}
          <Button title="Apply" onPress={() => onApply(canScope ? scope : 'all')} style={{ margin: 16, marginBottom: 4 }} />
          <Pressable onPress={onClose} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}>
            <Text style={{ color: c.primaryStrong, fontSize: 15, fontWeight: '600' }}>Not now</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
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
