import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Clock } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { useT } from '../../hooks/useT';
import { markLocalRemoval } from '../../services/messageRequests';
import { deleteConversationForMe } from '../../services/chatService';
import { rememberDeletedRequest } from '../../services/v2/deletedRequests';
import { Dialog } from '../AppDialog';
import { Toast } from '../Toast';

/** Mirrors MESSAGE_REQUEST_LIMIT in post4-blood-backend (messageRequests.ts). */
export const REQUEST_MESSAGE_LIMIT = 3;

/** Asks first, then deletes on the server. Nothing disappears unless the server agreed. */
export function confirmDeleteRequest({ chatId, name, v2, token, onDeleted }: {
  chatId: string; name: string; v2: boolean; token?: string | null; onDeleted: () => void;
}) {
  Dialog.alert('Delete this request?', `${name || 'They'} won’t be told. They can send you a new request later.`, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: async () => {
        markLocalRemoval(chatId);
        const ok = await deleteConversationForMe(chatId, token, v2);
        if (!ok) { Toast.error('Could not delete. Try again.'); return; }
        rememberDeletedRequest(chatId, v2);
        Toast.info('Request deleted');
        onDeleted();
      },
    },
  ]);
}

/** Block, Delete, Accept: equal-size choices. */
export function RequestActions({ busy, onAccept, onDelete, onBlock }: { busy?: boolean; onAccept: () => void; onDelete: () => void; onBlock: () => void }) {
  const c = useColors();
  const t = useT();
  const pill = (label: string, onPress: () => void, color: string, bg: string, spin?: boolean) => (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!busy, busy: !!spin }}
      style={({ pressed }) => ({ flex: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, opacity: pressed || (busy && !spin) ? 0.6 : 1 })}
    >
      {spin ? <ActivityIndicator size="small" color={color} /> : <Text style={{ color, fontSize: 14.5, fontWeight: '700' }}>{label}</Text>}
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {pill(t.request_block, onBlock, c.error, c.surface2)}
      {pill(t.request_delete, onDelete, c.textPrimary, c.surface2)}
      {pill(t.request_accept, onAccept, '#fff', c.primaryStrong, busy)}
    </View>
  );
}

/** Takes the composer's place until the request is accepted: the conversation above is read-only. */
export function RequestCard({ name, ...actions }: { name: string; busy?: boolean; onAccept: () => void; onDelete: () => void; onBlock: () => void }) {
  const c = useColors();
  const t = useT();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: 22, marginHorizontal: 12, marginBottom: Math.max(10, bottom), padding: 14, gap: 12 }}>
      <View style={{ gap: 3 }}>
        <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 16, fontWeight: '800', textAlign: 'center' }} numberOfLines={1}>{`${name || 'Someone'} ${t.request_wants_to_chat}`}</Text>
        <Text style={{ color: c.textSecondary, fontSize: 13.5, lineHeight: 19, textAlign: 'center' }}>{t.request_private_hint}</Text>
      </View>
      <RequestActions {...actions} />
    </View>
  );
}

/** For the person who sent the request: what happens next, and how many messages are left. */
export function SentRequestNote({ name, left }: { name: string; left: number }) {
  const c = useColors();
  // At the limit there is no composer below, so clear the home indicator here.
  const { bottom } = useSafeAreaInsets();
  const who = name || 'they';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 10, paddingBottom: left > 0 ? 10 : Math.max(14, bottom), backgroundColor: c.cardBg, borderTopWidth: 0.5, borderColor: c.hairline }}>
      <Clock size={16} color={c.textSecondary} />
      <Text accessibilityLiveRegion="polite" style={{ flexShrink: 1, color: c.textSecondary, fontSize: 13.5, lineHeight: 19 }}>
        {left > 0
          ? `Request sent. You can send ${left} more ${left === 1 ? 'message' : 'messages'} until ${who} accepts.`
          : `Request sent. You can write again when ${who} accepts.`}
      </Text>
    </View>
  );
}
