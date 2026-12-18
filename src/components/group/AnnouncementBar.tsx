import React from 'react';
import { Text, View } from 'react-native';
import { Megaphone } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import { type } from '../../ui';

/** grpannounce: replaces the composer for members when only admins can send. */
export function AnnouncementBar() {
  const c = useColors();
  return (
    <View accessible accessibilityRole="text" accessibilityLabel="Only admins can send messages. You can still react to messages." style={{ alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, backgroundColor: c.cardBg, borderTopWidth: 0.5, borderTopColor: c.hairline }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Megaphone size={18} color={c.textSecondary} />
        <Text style={[type.sub, { color: c.textSecondary }]}>Only admins can send messages</Text>
      </View>
      <Text style={[type.caption, { color: c.textSecondary, marginTop: 2 }]}>You can still react to messages</Text>
    </View>
  );
}
