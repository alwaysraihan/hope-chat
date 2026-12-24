import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Info, TriangleAlert } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';
import { type } from '../../ui';

/** "Step 2 of 3 · Confirm passcode" with a segmented bar. */
export function StepBar({ step, total, label, text = `Step ${step} of ${total}` }: { step: number; total: number; label: string; /** The visible line, for screens with a Bangla version. */ text?: string }) {
  const c = useColors();
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 14 }} accessible accessibilityLabel={`${text}: ${label}`}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {Array.from({ length: total }).map((_, i) => (
          <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < step ? c.primaryStrong : c.surface2 }} />
        ))}
      </View>
      <Text style={{ fontSize: 13, color: c.textSecondary, marginTop: 6 }}>{text}</Text>
    </View>
  );
}

/** Big icon, title and one line, centred. size 'lg' is the success look (96pt tile, 26pt title). */
export function Hero({ icon, title, body, tint, size }: { icon: React.ReactNode; title: string; body?: string; tint?: string; size?: 'lg' }) {
  const c = useColors();
  const lg = size === 'lg';
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: lg ? 20 : 28, paddingTop: lg ? 40 : 18, paddingBottom: 14 }}>
      <View style={{ width: lg ? 96 : 64, height: lg ? 96 : 64, borderRadius: lg ? 30 : 20, backgroundColor: tint ?? c.primaryTint, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <Text accessibilityRole="header" style={[type.title, { color: c.textPrimary, marginTop: lg ? 16 : 12, textAlign: 'center' }, lg ? { fontSize: 26 } : { fontSize: 22 }]}>{title}</Text>
      {body ? <Text style={{ fontSize: 15, lineHeight: 22, color: c.textSecondary, marginTop: 6, textAlign: 'center' }}>{body}</Text> : null}
    </View>
  );
}

/** Centred step heading without an icon (setup and code steps). */
export function Heading({ title, body }: { title: string; body?: string }) {
  const c = useColors();
  return (
    <View style={{ paddingHorizontal: 20, paddingBottom: 6, alignItems: 'center' }}>
      <Text accessibilityRole="header" style={[type.title, { fontSize: 24, lineHeight: 36 /* room for tall Bangla marks */, color: c.textPrimary, textAlign: 'center' }]}>{title}</Text>
      {body ? <Text style={{ fontSize: 15, lineHeight: 22, color: c.textSecondary, marginTop: 6, textAlign: 'center' }}>{body}</Text> : null}
    </View>
  );
}

/** One explainer line: coloured icon tile (white icon) + semibold title + sentence. */
export function PointRow({ icon, title, body, bg }: { icon: React.ReactNode; title: string; body: string; bg?: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 14, paddingHorizontal: 20, paddingVertical: 8, alignItems: 'flex-start' }}>
      <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: bg ?? c.surface, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15.5, fontWeight: '600', color: c.textPrimary }}>{title}</Text>
        {body ? <Text style={{ fontSize: 14, lineHeight: 19.5, color: c.textSecondary }}>{body}</Text> : null}
      </View>
    </View>
  );
}

/** Quiet info or warning box. Always carries an icon and words, never colour alone. `title` is a bold first line. */
export function Note({ children, tone = 'info', title, icon, grouped }: { children: string; tone?: 'info' | 'warn'; title?: string; icon?: React.ReactNode; grouped?: boolean }) {
  const c = useColors();
  const Icon = tone === 'warn' ? TriangleAlert : Info;
  return (
    <View style={{ flexDirection: 'row', gap: 12, marginHorizontal: 20, marginTop: 12, marginBottom: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: grouped ? c.cardBg : c.surface }}>
      <View style={{ marginTop: 1 }}>{icon ?? <Icon size={20} color={tone === 'warn' ? c.warning : c.textPrimary} />}</View>
      <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: c.textPrimary }}>
        {title ? <Text style={{ fontWeight: '700' }}>{title + '\n'}</Text> : null}
        {children}
      </Text>
    </View>
  );
}

/** Red line with icon for wrong entries; announced to screen readers. */
export function ErrorLine({ children }: { children: string }) {
  const c = useColors();
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 24, minHeight: 24 }}>
      <TriangleAlert size={18} color={c.error} />
      <Text style={{ fontSize: 14.5, color: c.error, flexShrink: 1, textAlign: 'center' }}>{children}</Text>
    </View>
  );
}

/** Bottom action area with safe-area padding. */
export function BottomBar({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 12), gap: 8 }}>{children}</View>;
}

/** Plain text link, 44pt tall. */
export function TextLink({ label, onPress, danger, underline }: { label: string; onPress: () => void; danger?: boolean; underline?: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
      <Text style={{ fontSize: 15, fontWeight: '600', color: danger ? c.error : c.primaryStrong, textDecorationLine: underline ? 'underline' : 'none' }}>{label}</Text>
    </Pressable>
  );
}

/** Segmented 3-way choice (4/5/6 digits, sensitivity). */
export function Segments({ options, value, onChange }: { options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  const c = useColors();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', backgroundColor: c.surface2, borderRadius: 12, padding: 3, marginHorizontal: 20 }}>
      {options.map(o => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: on ? c.cardBg : 'transparent' }}
          >
            <Text style={{ fontSize: 14.5, fontWeight: on ? '700' : '500', color: c.textPrimary }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
