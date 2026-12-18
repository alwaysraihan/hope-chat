import React from 'react';
import { AtSign } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';
import { Avatar } from '../../ui';
import { Member, activeMentionQuery, filterMembers } from '../../services/v2/interactive';

/**
 * Typing "@" shows matching group members above the keyboard (recent speakers first).
 * Render it above the composer: <MentionPicker text={text} members={members} onPick={name => setText(insertMention(text, name))} />.
 * Only members passed in appear. Returns null when there is no active "@query".
 */
export default function MentionPicker({ text, members, onPick }: { text: string; members: Member[]; onPick: (m: Member) => void }) {
  const c = useColors();
  const q = activeMentionQuery(text);
  if (q == null) return null;
  const list = filterMembers(members, q).slice(0, 5);
  return (
    <View style={{ marginHorizontal: 10, marginBottom: 6, borderRadius: 20, backgroundColor: c.cardBg, overflow: 'hidden', borderWidth: 0.5, borderColor: c.hairline }} accessibilityLabel="Mention a member">
      {list.length === 0 ? (
        <Text style={{ padding: 14, color: c.textSecondary, fontSize: 14 }}>No member matches "{q}"</Text>
      ) : (
        list.map((m, i) => (
          <Pressable key={m.id} onPress={() => onPick(m)} accessibilityRole="button" accessibilityLabel={`Mention ${m.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 14, borderTopWidth: i ? 0.5 : 0, borderColor: c.hairline }}>
            <Avatar name={m.name} size={36} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: '600' }}>{m.name}</Text>
              <Text style={{ color: c.textSecondary, fontSize: 13 }}>{`@${(m.name.split(' ')[0] ?? '').toLowerCase()}`}</Text>
            </View>
            {m.recent ? <Text style={{ color: c.textSecondary, fontSize: 12.5 }}>Recent</Text> : null}
          </Pressable>
        ))
      )}
    </View>
  );
}

/** The small round "@" jump button: shows how many mentions are unread, hidden at zero. */
export function MentionJumpButton({ count, onPress }: { count: number; onPress: () => void }) {
  const c = useColors();
  if (count <= 0) return null;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Jump to ${count} unread mention${count === 1 ? '' : 's'}`} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.cardBg, borderWidth: 0.5, borderColor: c.hairline, alignItems: 'center', justifyContent: 'center' }}>
      <AtSign size={22} color={c.primaryStrong} />
      <View style={{ position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.primaryStrong, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
        <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{count}</Text>
      </View>
    </Pressable>
  );
}
