/** Prototype .bk-item for the Book tab: avatar, name + badge, role, next free; price right. */
import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Avatar } from '../../../ui';
import { useColors } from '../../../context/ThemeContext';
import VerifiedBadge from '../../VerifiedBadge';

export type ProfileRowProps = {
  name: string;
  uri?: string | null;
  verified: boolean;
  role: string | null;
  /** Already worded, e.g. "Next free: Free now". */
  nextFree: string;
  price: string;
  /** Quiet "24/7" text, shown only when the directory says so. */
  anytime?: boolean;
  first?: boolean;
  onPress: () => void;
};

export const ProfileRow = memo(function ProfileRow(p: ProfileRowProps) {
  const c = useColors();
  return (
    <Pressable
      onPress={p.onPress}
      accessibilityRole="button"
      accessibilityLabel={`Book ${p.name}. ${p.role ?? ''}. ${p.nextFree}. ${p.price}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 64, backgroundColor: pressed ? c.surface2 : 'transparent' })}
    >
      {!p.first ? <View style={{ position: 'absolute', top: 0, left: 74, right: 0, height: 0.5, backgroundColor: c.hairline }} /> : null}
      <Avatar uri={p.uri} name={p.name} size={48} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={{ fontSize: 15.5, fontWeight: '700', color: c.textPrimary, flexShrink: 1 }} numberOfLines={1}>{p.name}</Text>
          {p.verified ? <VerifiedBadge size={14} /> : null}
        </View>
        {p.role ? <Text style={{ fontSize: 13.5, color: c.textSecondary }} numberOfLines={1}>{p.role}{p.anytime ? ' · 24/7' : ''}</Text> : null}
        <Text style={{ fontSize: 13.5, color: c.textSecondary }} numberOfLines={1}>{p.nextFree}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {p.price.startsWith('from ') ? (
          <Text style={{ fontSize: 12, color: c.textSecondary }}>from</Text>
        ) : null}
        <Text style={{ fontSize: 14.5, fontWeight: '700', color: c.textPrimary, textAlign: 'right' }} numberOfLines={1}>
          {p.price.startsWith('from ') ? p.price.slice(5) : p.price}
        </Text>
      </View>
    </Pressable>
  );
});
