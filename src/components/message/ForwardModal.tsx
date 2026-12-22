import React, { useState, useCallback, useMemo } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import FastImage from '@d11/react-native-fast-image';
import { X, Check } from 'lucide-react-native';

import { useColors } from '../../hooks/useColors';
import { useChats } from '../../context/ChatsContext';
import type { ConversationSummary } from '../../context/ChatsContext';
import { forwardContent, forwardToChat } from '../../services/forwardMessage';
import { normalizeChatUserId } from '../../utils/chatUserId';
import { useAppSelector } from '../../hooks/redux';
import {
  selectAuthToken,
  selectActivePage,
} from '../../redux/features/auth/authSlice';
import type { ExtendedMessage } from '../types/chat';
import { EmptyState, SearchField } from '../../ui';
import { Toast } from '../Toast';
import { isChatHidden, lockKeyOf } from '../../services/v2/chatLock';
import { fonts, spacing, radius } from '../../theme';

const MAX_SELECT = 5;

interface Props {
  message: ExtendedMessage;
  onClose: () => void;
}

const ForwardModal: React.FC<Props> = ({ message, onClose }) => {
  const colorss = useColors();
  const { conversations, listLoading } = useChats();
  const token = useAppSelector(selectAuthToken);
  const activePage = useAppSelector(selectActivePage);
  const userId = useAppSelector(state => state.auth.profile?.userId);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [q, setQ] = useState('');
  // Hidden chats stay out of every list, this one too.
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return conversations.filter(c => !isChatHidden(lockKeyOf(c)) && (!t || (c.name ?? '').toLowerCase().includes(t)));
  }, [conversations, q]);

  const forwardText = forwardContent(message);
  // A photo, video or voice note shows its kind, not its address.
  const previewText = message.media
    ? { image: 'Photo', video: 'Video', voice: 'Voice message' }[message.media.type as 'image' | 'video' | 'voice'] ?? 'Attachment'
    : message.text || forwardText;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        overlay: {
          flex: 1,
          justifyContent: 'flex-end',
          backgroundColor: 'rgba(0,0,0,0.45)',
        },
        sheet: {
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          maxHeight: '82%',
          paddingTop: 8,
          backgroundColor: colorss.cardBg,
        },
        handle: {
          width: 36,
          height: 4,
          borderRadius: 2,
          backgroundColor: colorss.border,
          alignSelf: 'center',
          marginBottom: 4,
        },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.xl,
          paddingVertical: 14,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colorss.hairline,
        },
        title: {
          fontSize: 16,
          fontWeight: fonts.semibold,
          color: colorss.textPrimary,
        },
        preview: {
          marginHorizontal: spacing.xl,
          marginTop: 12,
          marginBottom: 4,
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderRadius: radius.md,
          borderWidth: 1,
          backgroundColor: colorss.surface,
          borderColor: colorss.hairline,
        },
        previewText: {
          fontSize: 13,
          color: colorss.textSecondary,
        },
        limitNote: {
          marginHorizontal: spacing.xl,
          marginTop: 6,
          marginBottom: 2,
          fontSize: 12,
          color: colorss.error,
        },
        item: {
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.xl,
          paddingVertical: spacing.sm,
          gap: spacing.md,
          borderRadius: radius.md,
          marginHorizontal: 8,
          marginVertical: 2,
        },
        itemSelected: {
          backgroundColor: colorss.primaryTint,
        },
        avatar: {
          width: 46,
          height: 46,
          borderRadius: 23,
          alignItems: 'center',
          justifyContent: 'center',
        },
        avatarFallback: {
          backgroundColor: colorss.primary,
        },
        avatarInitial: {
          color: '#fff',
          fontSize: 18,
          fontWeight: fonts.bold,
        },
        name: {
          flex: 1,
          fontSize: 15,
          fontWeight: fonts.medium,
          color: colorss.textPrimary,
        },
        sendBtn: {
          marginHorizontal: spacing.xl,
          marginTop: 8,
          marginBottom: 8,
          height: 48,
          borderRadius: 24,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colorss.primaryStrong,
        },
        sendBtnOff: { backgroundColor: colorss.surface2 },
        sendBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
        checkCircle: {
          width: 24,
          height: 24,
          borderRadius: 12,
          borderWidth: 2,
          alignItems: 'center',
          justifyContent: 'center',
        },
        checkCircleOff: {
          borderColor: colorss.border,
          backgroundColor: 'transparent',
        },
        checkCircleOn: {
          borderColor: colorss.primaryStrong,
          backgroundColor: colorss.primaryStrong,
        },
      }),
    [colorss],
  );

  const toggle = useCallback((id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < MAX_SELECT) {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleSend = useCallback(async () => {
    if (selected.size === 0 || !forwardText || sending) return;
    setSending(true);
    const targets = conversations.filter(c => selected.has(lockKeyOf(c)));
    const localUserId = normalizeChatUserId(userId ?? '') || String(userId ?? '');
    const results = await Promise.allSettled(
      targets.map(c =>
        forwardToChat({
          chat: c,
          content: forwardText,
          token: token ?? '',
          localUserId,
          pageId: activePage?.id ?? null,
        }),
      ),
    );
    setSending(false);
    // Say "Sent" only for what the server took; the rest stay ticked for another try.
    const failed = targets.filter((_, i) => {
      const r = results[i];
      return r.status === 'rejected' || !r.value;
    });
    if (failed.length) {
      setSelected(new Set(failed.map(lockKeyOf)));
      Toast.error(`Not sent to ${failed.map(c => c.name).join(', ')}. Try again.`);
      return;
    }
    setSent(true);
    setTimeout(onClose, 700);
  }, [selected, forwardText, sending, conversations, token, userId, activePage, onClose]);

  const renderItem = useCallback(
    ({ item }: { item: ConversationSummary }) => {
      // Keyed by generation and id: a v1 and a v2 chat can share an id.
      const key = lockKeyOf(item);
      const isSelected = selected.has(key);
      const initial = (item.name ?? '?').trim().charAt(0).toUpperCase() || '?';
      return (
        <TouchableOpacity
          style={[styles.item, isSelected && styles.itemSelected]}
          onPress={() => toggle(key)}
          activeOpacity={0.7}
        >
          {item.avatarUrl ? (
            <FastImage source={{ uri: item.avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarInitial}>{initial}</Text>
            </View>
          )}
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
          <View
            style={[
              styles.checkCircle,
              isSelected ? styles.checkCircleOn : styles.checkCircleOff,
            ]}
          >
            {isSelected && <Check size={14} color="#fff" strokeWidth={3} />}
          </View>
        </TouchableOpacity>
      );
    },
    [selected, styles, toggle],
  );

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <X size={22} color={colorss.textSecondary} />
            </TouchableOpacity>
            <Text style={styles.title}>Forward to…</Text>
            {/* The bottom button is the one way to send; this slot only shows progress. */}
            <View style={{ width: 22, alignItems: 'center' }}>
              {sending ? (
                <ActivityIndicator size="small" color={colorss.primary} />
              ) : sent ? (
                <Check size={22} color={colorss.success} />
              ) : null}
            </View>
          </View>

          {/* Message preview */}
          {!!previewText && (
            <View style={styles.preview}>
              <Text style={styles.previewText} numberOfLines={2}>
                {previewText}
              </Text>
            </View>
          )}

          <SearchField value={q} onChangeText={setQ} placeholder="Search" autoCorrect={false} style={{ marginHorizontal: spacing.xl, marginTop: 10, marginBottom: 2 }} />

          {/* Max-selection warning */}
          {selected.size >= MAX_SELECT && (
            <Text style={styles.limitNote}>
              Max {MAX_SELECT} conversations
            </Text>
          )}

          {/* Conversation list */}
          <FlatList
            data={shown}
            keyboardShouldPersistTaps="handled"
            keyExtractor={lockKeyOf}
            renderItem={renderItem}
            contentContainerStyle={{ paddingBottom: 16, paddingTop: 8 }}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              listLoading && conversations.length === 0 ? (
                <ActivityIndicator style={{ marginTop: 32 }} color={colorss.primary} />
              ) : (
                <EmptyState title="No chats found" body="Try a different name." />
              )
            }
          />
          <TouchableOpacity
            style={[styles.sendBtn, (selected.size === 0 || sent) && styles.sendBtnOff]}
            onPress={handleSend}
            disabled={selected.size === 0 || sending || sent}
            activeOpacity={0.85}
          >
            <Text style={[styles.sendBtnText, (selected.size === 0 || sent) && { color: colorss.textSecondary }]}>
              {sent ? 'Sent' : selected.size > 0 ? `Send (${selected.size})` : 'Select chats'}
            </Text>
          </TouchableOpacity>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default ForwardModal;
