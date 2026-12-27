import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';
import { NavHeader } from '../../ui';
import type { LoginCopy } from '../../i18n/loginCopy';

/** One page of logging in: header, page and fields share one background; a big title with a line under it. */
export function AuthPage({ title, body, onBack, children }: { title: string; body: React.ReactNode; onBack: () => void; children: React.ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.cardBg }}>
      <NavHeader background={c.cardBg} onBack={onBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingTop: 6, paddingBottom: insets.bottom + 24 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text accessibilityRole="header" style={[s.title, { color: c.textPrimary }]}>{title}</Text>
          <Text style={[s.body, { color: c.textSecondary }]}>{body}</Text>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** What went wrong, read out as it appears. */
export function ErrorLine({ text }: { text: string | null }) {
  const c = useColors();
  return text ? <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={[s.error, { color: c.error }]}>{text}</Text> : null;
}

/** Six boxes drawn over one real text field, so pasting and the phone's own code suggestion just work. */
export function CodeBoxes({ value, onChange, label, bad, autoFocus }: { value: string; onChange: (code: string) => void; label: string; bad?: boolean; autoFocus?: boolean }) {
  const c = useColors();
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  return (
    <Pressable onPress={() => input.current?.focus()} style={s.boxes} accessible={false}>
      {[0, 1, 2, 3, 4, 5].map(i => (
        <View
          key={i}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[s.box, { backgroundColor: c.surface, borderColor: bad ? c.error : focused && i === Math.min(value.length, 5) ? c.primary : 'transparent' }]}
        >
          <Text maxFontSizeMultiplier={1.3} style={[s.digit, { color: c.textPrimary }]}>{value[i] ?? ''}</Text>
        </View>
      ))}
      <TextInput
        ref={input}
        value={value}
        // No maxLength: a pasted "123 456" would lose its last digit before the space is taken out.
        onChangeText={v => onChange(v.replace(/[০-৯]/g, d => String(d.charCodeAt(0) - 0x09e6)).replace(/\D/g, '').slice(0, 6))}
        accessibilityLabel={label}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
        autoFocus={autoFocus}
        caretHidden
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={s.hidden}
      />
    </Pressable>
  );
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Counts down after each code that was sent (`sentAt`), then offers a new one. */
export function ResendLine({ sentAt, busy, onResend, t }: { sentAt: number | null; busy: boolean; onResend: () => void; t: LoginCopy }) {
  const c = useColors();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sentAt]);
  const left = sentAt ? Math.min(60, Math.ceil((sentAt + 60_000 - now) / 1000)) : 0;
  if (left > 0) return <Text style={[s.resend, { color: c.textSecondary }]}>{t.resendIn.replace('{t}', clock(left))}</Text>;
  return <AuthLink title={t.resend} onPress={onResend} disabled={busy} />;
}

/** A pink text button with a full-size touch area. */
export function AuthLink({ title, onPress, disabled, align = 'center' }: { title: string; onPress: () => void; disabled?: boolean; align?: 'center' | 'flex-end' }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [s.link, { alignSelf: align, opacity: disabled ? 0.45 : pressed ? 0.6 : 1 }]}>
      <Text style={[s.linkText, { color: c.primaryStrong }]}>{title}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  // Tall lines: Bangla marks above and below the letters need the room.
  title: { fontSize: 30, lineHeight: 46, fontWeight: '800', letterSpacing: -0.8, marginHorizontal: 20 },
  body: { fontSize: 15.5, lineHeight: 22, marginTop: 4, marginBottom: 24, marginHorizontal: 20 },
  error: { fontSize: 14.5, lineHeight: 20, marginHorizontal: 24, marginTop: 12 },
  boxes: { flexDirection: 'row', gap: 8, marginHorizontal: 20 },
  box: { flex: 1, height: 58, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  digit: { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  hidden: { ...StyleSheet.absoluteFill, color: 'transparent', backgroundColor: 'transparent', fontSize: 24 },
  resend: { fontSize: 15, lineHeight: 20, textAlign: 'center', paddingVertical: 12, fontVariant: ['tabular-nums'] },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20 },
  linkText: { fontSize: 15, fontWeight: '600' },
});
