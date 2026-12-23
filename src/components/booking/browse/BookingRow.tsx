/** One booking in a grouped list: who, what and when, its status, and the price. */
import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Gift, Video } from 'lucide-react-native';
import { Avatar, radius } from '../../../ui';
import { useColors } from '../../../context/ThemeContext';
import { StatusChip, type ChipKind } from './StatusChip';

export const BookingRow = memo(function BookingRow({
  name, uri, what, when, chip, price, wish, first, last, busy, onPress,
}: {
  name: string;
  uri?: string | null;
  what: string;
  when: string;
  chip: { kind: ChipKind; label: string };
  price: string | null;
  wish: boolean;
  first: boolean;
  last: boolean;
  busy?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const Icon = wish ? Gift : Video;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={[name, what, when, chip.label, price].filter(Boolean).join('. ')}
      style={({ pressed }) => ({
        marginHorizontal: 14,
        flexDirection: 'row',
        gap: 12,
        padding: 14,
        backgroundColor: pressed ? c.surface2 : c.cardBg,
        opacity: busy ? 0.5 : 1,
        borderTopLeftRadius: first ? radius.card : 0,
        borderTopRightRadius: first ? radius.card : 0,
        borderBottomLeftRadius: last ? radius.card : 0,
        borderBottomRightRadius: last ? radius.card : 0,
      })}
    >
      {!first ? <View style={{ position: 'absolute', top: 0, left: 74, right: 0, height: 0.5, backgroundColor: c.hairline }} /> : null}
      <View style={{ alignSelf: 'flex-start' }}>
        <Avatar uri={uri} name={name} size={48} />
        <View style={{ position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.cardBg, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={11} color="#fff" strokeWidth={2.6} />
        </View>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ flex: 1, fontSize: 15.5, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{name}</Text>
          {price ? <Text style={{ fontSize: 14.5, fontWeight: '700', color: c.textPrimary }}>{price}</Text> : null}
        </View>
        <Text style={{ fontSize: 13.5, color: c.textSecondary, marginTop: 1 }} numberOfLines={1}>{what}</Text>
        <Text style={{ fontSize: 13.5, color: c.textSecondary }} numberOfLines={2}>{when}</Text>
        <View style={{ marginTop: 8 }}>
          <StatusChip kind={chip.kind} label={chip.label} />
        </View>
      </View>
    </Pressable>
  );
});
