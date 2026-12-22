import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { Avatar } from '../../ui';
import SheetModal from '../../ui/SheetModal';
import { useColors } from '../../context/ThemeContext';
import { isSameUser } from '../../utils/receipts';

type Member = { userId: string; name: string; avatar?: string | null };

const PAGE = 20;

/**
 * Group "Seen by" sheet, opened from the avatars under a message: everyone who has seen it,
 * twenty at a time, more as you scroll. Readers come from the chat, so it opens instantly.
 */
export default function SeenByList({
  visible,
  onClose,
  readerIds,
  members,
}: {
  visible: boolean;
  onClose: () => void;
  readerIds: string[];
  members: ReadonlyArray<Member>;
}) {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const [shown, setShown] = useState(PAGE);
  const rows = useMemo(
    () =>
      readerIds.map(id => {
        const m = members.find(x => isSameUser(x.userId, id));
        return { id, name: m?.name || 'Group member', avatar: m?.avatar ?? null };
      }),
    [readerIds, members],
  );
  const count = rows.length;

  return (
    <SheetModal visible={visible} onClose={onClose}>
      <View style={[s.sheet, { backgroundColor: c.background, paddingBottom: Math.max(bottom, 12) }]}>
        <View style={s.header}>
          <Text style={[s.title, { color: c.textPrimary }]} accessibilityRole="header">
            {count === 1 ? 'Seen by 1 person' : `Seen by ${count} people`}
          </Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <X size={22} color={c.textSecondary} />
          </Pressable>
        </View>
        <FlatList
          data={rows.slice(0, shown)}
          keyExtractor={r => r.id}
          onEndReached={() => setShown(n => (n < count ? n + PAGE : n))}
          onEndReachedThreshold={0.5}
          style={s.list}
          renderItem={({ item }) => (
            <View style={s.row} accessible accessibilityLabel={item.name}>
              <Avatar uri={item.avatar} name={item.name} size={40} />
              <Text style={[s.name, { color: c.textPrimary }]} numberOfLines={1}>
                {item.name}
              </Text>
            </View>
          )}
        />
      </View>
    </SheetModal>
  );
}

const s = StyleSheet.create({
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '70%', paddingTop: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 8 },
  title: { fontSize: 17, fontWeight: '700' },
  list: { flexGrow: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 8 },
  name: { fontSize: 15.5, fontWeight: '500', flex: 1 },
});
