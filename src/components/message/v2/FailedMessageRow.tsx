import React, { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import type { IMessage } from 'react-native-gifted-chat';
import { useInbox } from '../../../context/InboxContext';
import { useAppTheme } from '../../../context/ThemeContext';
import FailedMessageSheet from './FailedMessageSheet';

/** Prototype `msgfailed`: red mark + words under a dimmed bubble; tap opens the retry sheet. */
export default function FailedMessageRow({ message }: { message: IMessage }) {
  const { isDark, colors } = useAppTheme();
  const { retryMessage, discardMessage, peerName } = useInbox();
  const [open, setOpen] = useState(false);
  // Darker red in light mode so the small text keeps 4.5:1 on the chat background.
  const blocked = (message as { retryBlockedReason?: string }).retryBlockedReason ?? null;
  const ink = isDark ? colors.error : '#C4202F';
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={blocked ? `Message not sent. ${blocked}. Tap for options.` : 'Message not sent. Tap to retry.'}
        hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
        style={styles.row}
      >
        <AlertCircle size={14} color={ink} />
        <Text style={[styles.text, { color: ink }]}>{blocked ? `Not sent · ${blocked}` : 'Not sent · Tap to retry'}</Text>
      </Pressable>
      <FailedMessageSheet
        visible={open}
        peerName={peerName}
        onClose={() => setOpen(false)}
        onRetry={() => retryMessage(message)}
        onDelete={() => discardMessage(message)}
        blockedReason={blocked}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: { marginTop: 4, alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 4 },
  text: { fontSize: 12, fontWeight: '600' },
});
