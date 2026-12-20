import React from 'react';
import { Text, View } from 'react-native';
import { useColors } from '../../../context/ThemeContext';

/** Calm empty state inside a section (prototype bk-empty). */
export function EmptyCard({ title, body }: { title: string; body?: string }) {
  const c = useColors();
  return (
    <View style={{ marginHorizontal: 14, marginBottom: 12, borderRadius: 20, backgroundColor: c.cardBg, paddingVertical: 26, paddingHorizontal: 20, alignItems: 'center' }}>
      <Text style={{ fontSize: 16, fontWeight: '700', color: c.textPrimary, marginBottom: 2, textAlign: 'center' }}>{title}</Text>
      {body ? <Text style={{ fontSize: 14.5, lineHeight: 21, color: c.textSecondary, textAlign: 'center' }}>{body}</Text> : null}
    </View>
  );
}
