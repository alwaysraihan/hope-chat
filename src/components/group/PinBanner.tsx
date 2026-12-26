import PlaceText from '../location/PlaceText';
import { visibleText } from '../../services/visibleText';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { List, Lock, Pin } from 'lucide-react-native';
import { useAppTheme } from '../../context/ThemeContext';
import { type } from '../../ui';
import { nextPinIndex, type Pin as PinT } from '../../services/v2/pinnedMessages';

/**
 * Pin banner under the thread header. One pin at a time; tap cycles pins and
 * jumps to the message; the list button opens PinnedMessages.
 */
export function PinBanner({ pins, onJump, onOpenList }: { pins: PinT[]; onJump: (messageId: string) => void; onOpenList: () => void }) {
  const { colors: c, overPicture, skin } = useAppTheme();
  const [i, setI] = useState(0);
  useEffect(() => { if (i >= pins.length) setI(0); }, [pins.length, i]);
  if (!pins.length) return null;
  const p = pins[Math.min(i, pins.length - 1)];
  const label = pins.length > 1 ? `Pinned message ${i + 1} of ${pins.length}` : 'Pinned message';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: overPicture ? c.glass : c.cardBg, borderBottomWidth: 0.5, borderBottomColor: c.hairline, minHeight: 52, paddingTop: skin?.awning ? 18 : 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${p.senderName}: ${visibleText(p.text)}. Double tap to go to the message`}
        onPress={() => { onJump(p.messageId); setI(nextPinIndex(i, pins.length)); }}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingVertical: 8, minHeight: 44 }}
      >
        <View style={{ gap: 2 }}>
          {pins.map((_, k) => <View key={k} style={{ width: 3, height: Math.max(4, 24 / pins.length - 2), borderRadius: 2, backgroundColor: k === i ? c.primaryStrong : c.hairline }} />)}
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {p.scope === 'SELF' ? <Lock size={12} color={c.textSecondary} /> : <Pin size={12} color={c.primaryStrong} />}
            <Text style={[type.caption, { color: c.primaryStrong, fontWeight: '700' }]}>{p.scope === 'SELF' ? `${label} · Only you` : label}</Text>
          </View>
          <PlaceText source={p.text} style={[type.sub, { color: c.textPrimary }]} numberOfLines={1} />
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="See all pinned messages" onPress={onOpenList} hitSlop={4} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
        <List size={20} color={c.textSecondary} />
      </Pressable>
    </View>
  );
}
