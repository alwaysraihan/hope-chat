import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowRight, ImageOff, MessageCircle, Smartphone, UsersRound, type LucideIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../hooks/useColors';
import { Button } from '../../ui';
import { Pop } from '../../ui/motion';
import SheetModal, { SheetHandle } from '../../ui/SheetModal';
import { Backdrop, type LookView } from './ThemeParts';

export type LookChange = {
  title: string;
  confirm: string;
  from: { name: string; look: LookView };
  to: { name: string; look: LookView };
  /** Who will see it, in plain words. */
  who: string;
  /** Only on this phone, so nobody else is told. */
  privately?: boolean;
  /** A line about it appears in the chat. */
  announced?: boolean;
  /** What is lost, if anything. */
  replaces?: string;
};

function Phone({ look, name, tag, strong }: { look: LookView; name: string; tag: string; strong?: boolean }) {
  const c = useColors();
  const w = strong ? 108 : 88;
  return (
    <View style={{ alignItems: 'center', width: 116 }}>
      <View style={{ width: w, height: w * 1.7, borderRadius: 20, overflow: 'hidden', borderWidth: strong ? 3 : 1, borderColor: strong ? c.primary : c.hairline, padding: 9, gap: 5, justifyContent: 'flex-end' }}>
        <Backdrop look={look} small />
        <View style={[styles.line, { width: '62%', backgroundColor: look.incoming }]} />
        <View style={[styles.line, { width: '56%', alignSelf: 'flex-end', backgroundColor: look.outgoing }]} />
        <View style={[styles.line, { width: '40%', alignSelf: 'flex-end', backgroundColor: look.outgoing }]} />
      </View>
      <Text numberOfLines={1} style={{ marginTop: 8, fontSize: 14, fontWeight: '700', color: c.textPrimary }}>{name}</Text>
      <Text style={{ fontSize: 12, color: c.textSecondary }}>{tag}</Text>
    </View>
  );
}

function Line({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36 }}>
      <Icon size={19} color={c.textSecondary} strokeWidth={2.1} />
      <Text style={{ flex: 1, fontSize: 14.5, lineHeight: 20, color: c.textPrimary }}>{text}</Text>
    </View>
  );
}

/** Before a chat changes its look for everyone: what it is now, what it becomes, and who sees it. */
export default function LookConfirmSheet({ change, onConfirm, onClose }: { change: LookChange | null; onConfirm: () => void; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Keeps its content while it slides away.
  const last = React.useRef(change);
  if (change) last.current = change;
  const s = last.current;
  return (
    <SheetModal visible={!!change} onClose={onClose}>
      {s ? (
        <View style={{ backgroundColor: c.cardBg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 16) + 6 }}>
          <SheetHandle style={{ alignSelf: 'center' }} />
          <Text accessibilityRole="header" style={{ marginTop: 14, textAlign: 'center', fontSize: 19, fontWeight: '800', color: c.textPrimary }}>{s.title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 6, marginTop: 18, marginBottom: 16 }}>
            <Pop i={0}><Phone look={s.from.look} name={s.from.name} tag="Now" /></Pop>
            <Pop i={2} style={{ marginBottom: 108 }}><View style={[styles.arrow, { backgroundColor: c.surface }]}><ArrowRight size={19} color={c.textPrimary} strokeWidth={2.4} /></View></Pop>
            <Pop i={4}><Phone look={s.to.look} name={s.to.name} tag="New" strong /></Pop>
          </View>
          <View style={{ gap: 2, marginBottom: 18 }}>
            <Line icon={s.privately ? Smartphone : UsersRound} text={s.who} />
            {s.announced ? <Line icon={MessageCircle} text="A small line in the chat says you changed it." /> : null}
            {s.replaces ? <Line icon={ImageOff} text={s.replaces} /> : null}
          </View>
          <Button title={s.confirm} onPress={onConfirm} />
          <Button title="Not Now" variant="plain" onPress={onClose} style={{ marginTop: 6 }} />
        </View>
      ) : null}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  line: { height: 12, borderRadius: 6 },
  arrow: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
