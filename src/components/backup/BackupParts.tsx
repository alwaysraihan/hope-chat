import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Check, CircleCheck, Eye, EyeOff, Lock } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import type { BackupCopy } from '../../i18n/backupCopy';
import { codeGroups, type Strength } from '../../utils/backupSecret';

/** A password box with a lock, a show/hide eye, and a clear ring for focus, right and wrong. */
export function PasswordField({
  value, onChangeText, label, t, status, inputRef, ...input
}: { value: string; onChangeText: (v: string) => void; label: string; t: Pick<BackupCopy, 'show' | 'hide'>; status?: 'ok' | 'bad'; inputRef?: React.Ref<React.ComponentRef<typeof TextInput>> } & Pick<TextInputProps, 'autoFocus' | 'returnKeyType' | 'onSubmitEditing' | 'textContentType' | 'autoComplete'>) {
  const c = useColors();
  const [shown, setShown] = useState(false);
  const [focused, setFocused] = useState(false);
  const ring = status === 'bad' ? c.error : status === 'ok' ? c.success : focused ? c.primary : 'transparent';
  const Icon = shown ? EyeOff : Eye;
  return (
    <View style={[s.field, { backgroundColor: c.surface, borderColor: ring }]}>
      <Lock size={20} color={focused ? c.primary : c.textSecondary} />
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        placeholder={label}
        accessibilityLabel={label}
        placeholderTextColor={c.textSecondary}
        secureTextEntry={!shown}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        // Not the login password (unless the caller says so): keep the phone from filling that one in here.
        autoComplete="off"
        textContentType="none"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[s.input, { color: c.textPrimary }]}
        {...input}
      />
      {status === 'ok' ? <CircleCheck size={20} color={c.success} /> : null}
      <Pressable onPress={() => setShown(v => !v)} hitSlop={8} accessibilityRole="button" accessibilityLabel={shown ? t.hide : t.show} style={s.eye}>
        <Icon size={21} color={c.textSecondary} />
      </Pressable>
    </View>
  );
}

/** The same box for plain text (an email or phone number). */
export function TextField({ value, onChangeText, label, icon, status, inputRef, ...input }: { value: string; onChangeText: (v: string) => void; label: string; icon: React.ReactNode; status?: 'bad'; inputRef?: React.Ref<React.ComponentRef<typeof TextInput>> } & Pick<TextInputProps, 'keyboardType' | 'returnKeyType' | 'onSubmitEditing' | 'textContentType' | 'autoComplete' | 'submitBehavior'>) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.field, { backgroundColor: c.surface, borderColor: status === 'bad' ? c.error : focused ? c.primary : 'transparent' }]}>
      {icon}
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        placeholder={label}
        accessibilityLabel={label}
        placeholderTextColor={c.textSecondary}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[s.input, { color: c.textPrimary }]}
        {...input}
      />
    </View>
  );
}

const LEVEL: Record<Strength, number> = { short: 1, weak: 1, good: 2, strong: 3 };

/** Three bars and a word. Empty until something is typed. */
export function StrengthBar({ strength, typed, t }: { strength: Strength; typed: boolean; t: BackupCopy }) {
  const c = useColors();
  const colour = strength === 'weak' ? c.error : strength === 'short' ? c.warning : c.success;
  return (
    <View style={s.strength} accessible accessibilityLiveRegion="polite" accessibilityLabel={t[strength]}>
      <View style={s.bars}>
        {[1, 2, 3].map(i => (
          <View key={i} style={[s.bar, { backgroundColor: typed && i <= LEVEL[strength] ? colour : c.surface2 }]} />
        ))}
      </View>
      <Text style={[s.strengthText, { color: typed && strength === 'weak' ? c.error : c.textSecondary }]}>{typed ? t[strength] : t.short}</Text>
    </View>
  );
}

/** The 48 numbers as 12 groups of four, three in a row: easy to read out and to write down. */
export function CodeCard({ code }: { code: string }) {
  const c = useColors();
  const groups = codeGroups(code);
  return (
    <View style={[s.card, { backgroundColor: c.surface }]} accessible accessibilityLabel={groups.map(g => g.split('').join(' ')).join(', ')}>
      {[0, 3, 6, 9].map(row => (
        <View key={row} style={s.codeRow}>
          {groups.slice(row, row + 3).map((g, i) => (
            <View key={i} style={[s.group, { backgroundColor: c.cardBg }]}>
              <Text maxFontSizeMultiplier={1.25} numberOfLines={1} adjustsFontSizeToFit style={[s.groupText, { color: c.textPrimary }]}>{g}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** "I saved my code": a full-width tick row. */
export function TickRow({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} style={s.tick}>
      <View style={[s.box, { borderColor: on ? c.primary : c.textTertiary, backgroundColor: on ? c.primary : 'transparent' }]}>
        {on ? <Check size={16} color="#FFFFFF" strokeWidth={3} /> : null}
      </View>
      <Text style={[s.tickText, { color: c.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

/** Numbered steps: what to do, one short line each. */
export function Steps({ items, numbers }: { items: string[]; numbers: string[] }) {
  const c = useColors();
  return (
    <View style={[s.steps, { backgroundColor: c.surface }]}>
      {items.map((text, i) => (
        <View key={text} style={s.step} accessible accessibilityLabel={`${i + 1}. ${text}`}>
          <View style={[s.number, { backgroundColor: c.primaryTint }]}>
            <Text maxFontSizeMultiplier={1.2} style={[s.numberText, { color: c.primaryStrong }]}>{numbers[i]}</Text>
          </View>
          <Text style={[s.stepText, { color: c.textPrimary }]}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderRadius: 18, borderWidth: 2, paddingLeft: 16, paddingRight: 6, marginHorizontal: 20 },
  // letterSpacing said out loud: iOS reuses the code box's text view for this one, spacing included.
  input: { flex: 1, fontSize: 17, letterSpacing: 0, paddingVertical: 14 },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  strength: { marginHorizontal: 24, marginTop: 10, marginBottom: 14, gap: 6 },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 5, borderRadius: 3 },
  strengthText: { fontSize: 13.5, fontWeight: '600' },
  card: { marginHorizontal: 20, marginTop: 10, borderRadius: 24, padding: 10, gap: 8 },
  codeRow: { flexDirection: 'row', gap: 8 },
  group: { flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  groupText: { fontSize: 21, fontWeight: '700', letterSpacing: 2, fontVariant: ['tabular-nums'] },
  tick: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 4 },
  box: { width: 26, height: 26, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tickText: { flex: 1, fontSize: 15.5, fontWeight: '600' },
  steps: { marginHorizontal: 20, marginTop: 6, borderRadius: 22, paddingVertical: 8, paddingHorizontal: 16 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  number: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: 15, fontWeight: '800' },
  stepText: { flex: 1, fontSize: 15.5, lineHeight: 21, fontWeight: '500' },
});
