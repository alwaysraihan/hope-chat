import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Sparkles } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button } from '../../ui';
import { CatchUpMessage, catchUpFor, shouldOfferCatchUp } from '../../services/v2/interactive';

/**
 * Banner shown after 50+ unread. Tapping "Catch up" builds a short summary ON THIS PHONE from the unread messages
 * (no network, nothing sent anywhere). Each point links to the real message. Never automatic, and optional.
 * Do not show it in locked or hidden chats.
 */
export default function CatchUpCard({ unread, messages, me, onOpenMessage, onDismiss }: { unread: number; messages: CatchUpMessage[]; me?: string; onOpenMessage: (id: string) => void; onDismiss: () => void }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const summary = useMemo(() => (open ? catchUpFor(messages, me) : null), [open, messages, me]);
  if (!shouldOfferCatchUp(unread)) return null;
  return (
    <View style={{ margin: 12, borderRadius: 20, backgroundColor: c.cardBg, padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Sparkles size={18} color={c.textPrimary} />
        <Text style={{ color: c.textPrimary, fontWeight: '700', flex: 1 }}>{unread} new messages</Text>
      </View>
      {!summary ? (
        <>
          <Text style={{ color: c.textSecondary, fontSize: 13.5 }}>Get the main points, made on this phone from your unread messages. You can also just read.</Text>
          <Button title="Catch up" size="md" onPress={() => setOpen(true)} />
        </>
      ) : (
        <>
          <Text style={{ color: c.textSecondary, fontSize: 12.5 }}>Automatic summary made on this phone. Check the messages before relying on it.</Text>
          <Text style={{ color: c.textSecondary, fontSize: 13 }}>Most active: {summary.people.map(p => `${p.name} (${p.count})`).join(', ')}</Text>
          {summary.points.map(p => (
            <Pressable key={p.messageId} onPress={() => onOpenMessage(p.messageId)} accessibilityRole="button" accessibilityHint="Opens the message" style={{ minHeight: 56, justifyContent: 'center', paddingVertical: 4 }}>
              <Text style={{ color: c.textPrimary, fontSize: 14.5 }}>{p.text}</Text>
              <Text style={{ color: c.textSecondary, fontSize: 12.5 }}>Jump to messages ›</Text>
            </Pressable>
          ))}
        </>
      )}
      {summary ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Read all messages" variant="secondary" style={{ flex: 1 }} onPress={onDismiss} />
          <Button title="Got it" style={{ flex: 1 }} onPress={onDismiss} />
        </View>
      ) : (
        <Pressable onPress={onDismiss} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: c.textSecondary, fontWeight: '600' }}>Not now</Text>
        </Pressable>
      )}
    </View>
  );
}
