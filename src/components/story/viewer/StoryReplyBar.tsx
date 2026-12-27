/**
 * Ported from Hopenity Story/src/components/StoryReplyBar: "Reply to …", a heart, and send. A reply is a normal
 * direct message that carries the story's id, so it lands in the chat with that person. Hold the heart for the other
 * reactions. The message itself goes through HopeChat's own chat service (v1 / v2 aware), as the old viewer did.
 */
import { store } from '../../../redux/store';
import { userIdFromBlob } from '../../../services/hopenitySharedAuth';
import { isEndToEndWire, sealTextForChat } from '../../../services/e2ee/sealForChat';
import { cachePlaintext } from '../../../services/e2ee/sessionStore';
import { toast } from '@baronha/ting';
import React, { useState } from 'react';
import { ActivityIndicator, Keyboard, TextInput, TouchableOpacity, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import {
  getOrCreatePeerChatWithVersion,
  sendHopenityChatMessageResult,
} from '../../../services/chatService';
import { isRequestLimit } from '../../../services/v2/v2Http';
import { StoryIcon } from '../shared/StoryIcon';
import styles from './styles';

interface Props {
  name: string;
  storyId: number | string;
  targetUserId: string;
  token: string;
  bottomInset: number;
  onTypingChange: (typing: boolean) => void;
  onLove: () => void;
  onMoreReactions: () => void;
  /** Already loved in this viewing: the heart shows filled. */
  loved?: boolean;
}

export const StoryReplyBar = ({
  name,
  storyId,
  targetUserId,
  token,
  bottomInset,
  onTypingChange,
  onLove,
  onMoreReactions,
  loved = false,
}: Props) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const message = text.trim();

  const send = async () => {
    if (!message || sending) return;
    setSending(true);
    try {
      const chat = await getOrCreatePeerChatWithVersion(targetUserId, token);
      if (!chat) throw new Error('No chat');
      // Same generation switch InboxContext uses: a v2 thread must get a v2 message, or it never shows in the chat.
      const chatId = String(chat.chatId);
      const wire = await sealTextForChat({
        token, chatId, isGroup: false, localUserId: userIdFromBlob(store.getState().auth.hopenityBlob), peerUserId: targetUserId, plain: message,
      });
      if (wire == null) throw new Error('Not sealed');
      const { message: sent, refusal } = await sendHopenityChatMessageResult(chat.chatId, wire, token, undefined, !chat.isV1Chat, null, storyId);
      if (refusal && isRequestLimit(refusal.body)) {
        toast({ title: refusal.message, preset: 'error' });
        return;
      }
      if (!sent) throw new Error('Not sent');
      if (sent.id != null && isEndToEndWire(wire)) cachePlaintext(String(sent.id), message, { chat: String(chat.chatId) });
      setText('');
      Keyboard.dismiss();
      toast({ title: 'Reply sent', preset: 'done' });
    } catch {
      // Blocked, or a message request that is still waiting: keep the words so they can be sent later.
      toast({ title: "Couldn't send your reply", preset: 'error' });
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardStickyView offset={{ closed: 0, opened: bottomInset }} style={styles.replyDock}>
      <View style={[styles.replyRow, { paddingBottom: 12 + bottomInset }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          onFocus={() => onTypingChange(true)}
          onBlur={() => onTypingChange(false)}
          onSubmitEditing={send}
          returnKeyType="send"
          maxLength={1000}
          placeholder={name ? `Reply to ${name.split(' ')[0]}…` : 'Reply…'}
          placeholderTextColor="rgba(255,255,255,0.8)"
          style={[styles.reactPill, styles.replyInput]}
        />
        {message ? null : (
          <TouchableOpacity
            onPress={onLove}
            onLongPress={onMoreReactions}
            delayLongPress={250}
            accessibilityRole="button"
            accessibilityLabel="Love. Hold for more reactions"
            accessibilityState={{ selected: loved }}
            style={styles.heartButton}
          >
            <StoryIcon name={loved ? 'heart' : 'heart-outline'} size={28} color={loved ? '#FF3040' : 'white'} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={send}
          disabled={!message || sending}
          accessibilityRole="button"
          accessibilityLabel="Send reply"
          style={[styles.heartButton, { opacity: message ? 1 : 0.45 }]}
        >
          {sending ? (
            <ActivityIndicator color="white" />
          ) : (
            <StoryIcon name="paper-plane-outline" size={26} color="white" />
          )}
        </TouchableOpacity>
      </View>
    </KeyboardStickyView>
  );
};
