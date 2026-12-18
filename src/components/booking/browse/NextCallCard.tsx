/** Prototype mybookings: the next call as one card with a plain status chip. */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Avatar, Button, radius } from '../../../ui';
import { useColors } from '../../../context/ThemeContext';
import { StatusChip, type ChipKind } from './StatusChip';

export function NextCallCard({
  name, uri, meta, chip, when, hint, joinLabel, joinEnabled, onJoin, onMessage, onChange, onCancel,
}: {
  name: string;
  uri?: string | null;
  meta: string;
  chip: { kind: ChipKind; label: string };
  when: string;
  hint: string;
  joinLabel: string;
  joinEnabled: boolean;
  onJoin: () => void;
  onMessage: () => void;
  onChange: () => void;
  onCancel: () => void;
}) {
  const c = useColors();
  const link = (label: string, onPress: () => void, color: string) => (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 15, fontWeight: '600', color }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ marginHorizontal: 14, marginBottom: 12, borderRadius: radius.card, backgroundColor: c.cardBg, padding: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar uri={uri} name={name} size={48} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{name}</Text>
          <Text style={{ fontSize: 13.5, color: c.textSecondary }}>{meta}</Text>
        </View>
        <StatusChip kind={chip.kind} label={chip.label} />
      </View>
      <Text style={{ fontSize: 22, fontWeight: '800', color: c.textPrimary, marginTop: 14 }}>{when}</Text>
      <Text style={{ fontSize: 13.5, color: c.textSecondary, marginTop: 2 }}>{hint}</Text>
      <View style={{ marginTop: 14 }}>
        <Button title={joinLabel} onPress={onJoin} disabled={!joinEnabled} />
      </View>
      <View style={{ flexDirection: 'row', marginTop: 4 }}>
        {link('Chat', onMessage, c.primaryStrong)}
        {link('Change time', onChange, c.primaryStrong)}
        {link('Cancel', onCancel, c.error)}
      </View>
    </View>
  );
}
