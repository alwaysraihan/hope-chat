import React, { useRef, useState, useCallback } from 'react';
import {
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  Animated,
  Platform,
  Clipboard,
  Keyboard,
  type GestureResponderEvent,
} from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Reanimated, { SharedValue, useAnimatedStyle, interpolate } from 'react-native-reanimated';
import {
  Copy,
  Trash2,
  Pencil,
  Reply,
  Forward,
  Flag,
  Pin,
  MoreHorizontal,
  Plus,
  Download,
} from 'lucide-react-native';
import EmojiGlyph from '../emoji/EmojiGlyph';
import ReactionPicker from '../expression/ReactionPicker';
import { getMessageActionHandlers } from '../../services/v2/messageActionBus';

import { haptic } from '../../ui/haptics';
import { Bump, Pop, Press } from '../../ui/motion';
import ReactorList from './ReactorList';
import ReceiptStatus, { SeenByRow } from './ReceiptStatus';
import SeenByList from './SeenByList';
import { receiptIndicator } from '../../utils/receipts';
import MediaPreviewModal from './ImagePreviewModal';
import { copyableText } from '../../utils/copyableText';
import { createDoubleTap } from '../../utils/composerText';
import { messageTouched } from './trayDismiss';
import { useInboxRowActions } from '../../context/InboxContext';
import { ExtendedMessage, Anchor } from '../types/chat';
import { themedStyles, colorss } from '../../theme';
import { useAppTheme, useColors } from '../../context/ThemeContext';

//  Types

type ReactionProps = {
  currentMessage: ExtendedMessage;
  position: 'left' | 'right';
  children: React.ReactNode;
  /** Show the time line under this bubble (last message of a run). */
  showMeta?: boolean;
  /** Latest outgoing message: the only one that carries the Seen status. */
  showSeen?: boolean;
  /** Photos and videos: adds "Save to gallery" to the message menu. */
  onSaveMedia?: () => void;
};

/**
 * Lets a bubble's own touchable (a photo, a video) open this message's menu on long-press:
 * an inner touchable takes the gesture, so the outer long-press never fires.
 */
const MessageMenuContext = React.createContext<(() => void) | null>(null);
export const useOpenMessageMenu = () => React.useContext(MessageMenuContext);

type ActionButton = {
  id: string;
  label: string;
  icon: React.ReactNode;
  color?: string;
  onPress: () => void;
};

//  Constants

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

//  Helpers

function formatMessageTime(date: Date | number | string): string {
  const d = new Date(date as any);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

//  MessageTimeMeta

interface TimeMetaProps {
  createdAt?: Date | number | string;
  isOwn: boolean;
  edited?: boolean;
  showTime: boolean;
  /** Delivery mark at the right edge, after the time. */
  status?: React.ReactNode;
}

const MessageTimeMeta: React.FC<TimeMetaProps> = ({ createdAt, isOwn, edited, showTime, status }) => {
  const timeString = showTime && createdAt ? formatMessageTime(createdAt) : '';
  const { colors, overPicture } = useAppTheme();
  if (!timeString && !status) return null;

  return (
    <View
      style={[
        styles.timeMeta,
        isOwn ? styles.timeMetaRight : styles.timeMetaLeft,
        overPicture && { backgroundColor: colors.glass, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
      ]}
    >
      {timeString ? (
        <Text style={[styles.timeMetaText, { color: colors.textSecondary }]}>
          {edited ? `Edited · ${timeString}` : timeString}
        </Text>
      ) : null}
      {status}
    </View>
  );
};

//  Component
// All message actions (react, reply, edit, delete, forward) come from InboxContext.
// No callback props needed from the parent.

export default function Reaction({
  currentMessage,
  position,
  children,
  showMeta = true,
  showSeen = false,
  onSaveMedia,
}: ReactionProps) {
  const colors = useColors();
  // Pull all actions from context — zero prop drilling
  const {
    handleReact,
    handleReply,
    handleDelete,
    handleForward,
    handleReport,
    canEditMessage,
    handleEdit,
    reactionEmojiRow,
    conversationId,
    seenMessageId,
    groupSeen,
    groupSeenThrough,
    groupMembers,
    isGroup,
    peerAvatarUrl,
    peerName,
  } = useInboxRowActions();

  const isRight = position === 'right';
  const wrapRef = useRef<View>(null);
  const swipeRef = useRef<any>(null);
  const hasTriggered = useRef(false);

  const [trayVisible, setTrayVisible] = useState(false);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  // Height of the lifted copy itself: the measured anchor also holds the time
  // line under the bubble, which the copy does not show, so the action list sat
  // a full line too low.
  const [liftedH, setLiftedH] = useState<number | null>(null);
  const [reactorListVisible, setReactorListVisible] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<'image' | 'video'>('image');

  const media = currentMessage?.media;

  //  Animations
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const trayScale = useRef(new Animated.Value(0.85)).current;
  const trayOpacity = useRef(new Animated.Value(0)).current;
  const trayTranslateY = useRef(new Animated.Value(-20)).current;
  const sheetTranslateY = useRef(new Animated.Value(60)).current;
  const sheetOpacity = useRef(new Animated.Value(0)).current;

  //  Open / close tray

  const openTray = useCallback(() => {
    setTrayVisible(true);
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.spring(trayTranslateY, {
        toValue: 0,
        tension: 80,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.timing(trayOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.spring(trayScale, {
        toValue: 1,
        tension: 80,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.spring(sheetTranslateY, {
        toValue: 0,
        tension: 80,
        friction: 9,
        useNativeDriver: true,
      }),
      Animated.timing(sheetOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  }, [
    backdropOpacity,
    trayTranslateY,
    trayOpacity,
    trayScale,
    sheetTranslateY,
    sheetOpacity,
  ]);

  const closeTray = useCallback(
    (cb?: () => void) => {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.timing(trayOpacity, {
          toValue: 0,
          duration: 140,
          useNativeDriver: true,
        }),
        Animated.timing(trayScale, {
          toValue: 0.85,
          duration: 140,
          useNativeDriver: true,
        }),
        Animated.timing(trayTranslateY, {
          toValue: -20,
          duration: 140,
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 60,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.timing(sheetOpacity, {
          toValue: 0,
          duration: 140,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setTrayVisible(false);
        cb?.();
      });
    },
    [
      backdropOpacity,
      trayOpacity,
      trayScale,
      trayTranslateY,
      sheetTranslateY,
      sheetOpacity,
    ],
  );

  //  Long press → open tray
  const handleLongPress = useCallback(() => {
    haptic('medium');
    swipeRef.current?.close();
    const measureAndOpen = () => {
      wrapRef.current?.measure((_x, _y, w, h, pageX, pageY) => {
        setLiftedH(null);
        setAnchor({ pageX, pageY, w, h });
        openTray();
      });
    };
    // With the keyboard up the list moves when it closes, which left the lifted
    // copy (and the action list) far from the real bubble. Close it first and
    // measure once the list has settled.
    if (Keyboard.isVisible()) {
      let done = false;
      const go = () => {
        if (done) return;
        done = true;
        sub.remove();
        setTimeout(measureAndOpen, 60);
      };
      const sub = Keyboard.addListener('keyboardDidHide', go);
      setTimeout(go, 700);
      Keyboard.dismiss();
      return;
    }
    measureAndOpen();
  }, [openTray]);

  //  Swipe to reply
  const dispatchReply = useCallback(() => {
    handleReply(currentMessage);
  }, [currentMessage, handleReply]);

  const handleSwipe = useCallback(
    (direction: string) => {
      if (hasTriggered.current) return;
      hasTriggered.current = true;
      const shouldTrigger =
        (direction === 'left' && isRight) ||
        (direction === 'right' && !isRight);
      if (shouldTrigger) { haptic('light'); dispatchReply(); }
      swipeRef.current?.close();
      setTimeout(() => {
        hasTriggered.current = false;
      }, 200);
    },
    [isRight, dispatchReply],
  );

  //  Emoji reaction
  const handleEmojiPress = useCallback(
    (emoji: string) => {
      closeTray(() => handleReact(emoji, currentMessage));
    },
    [closeTray, handleReact, currentMessage],
  );

  //  Media preview
  const handleMediaPress = useCallback(() => {
    if (media?.type === 'image' || media?.type === 'video') {
      setPreviewUrl(media.remoteUri ?? media.url ?? '');
      setPreviewType(media.type);
    }
  }, [media]);

  /** Two quick taps on a message open its reactions, like holding it. A photo or video opens on the first tap. */
  const [doubleTap] = useState(() => createDoubleTap());
  const handlePress = useCallback((e: GestureResponderEvent) => {
    if (media?.type === 'image' || media?.type === 'video') handleMediaPress();
    else if (doubleTap(e.nativeEvent.pageX, e.nativeEvent.pageY)) handleLongPress();
  }, [media, doubleTap, handleMediaPress, handleLongPress]);

  /**
   * Booking cards and call logs are records, not conversation. Replying to,
   * copying, or forwarding one produces nonsense — a forwarded call log reads
   * as "📞 Missed voice call" in someone else's thread, and copying a booking
   * card yields its raw multi-line text. They keep reactions only.
   */
  const reactionsOnly =
    currentMessage.messageKind === 'booking_card' ||
    currentMessage.messageKind === 'call_log';

  //  Action buttons (all wired to context functions)
  const editAction: ActionButton[] = canEditMessage(currentMessage)
    ? [
        {
          id: 'edit',
          label: 'Edit',
          icon: <Pencil size={19} color={colors.textPrimary} />,
          onPress: () => closeTray(() => handleEdit(currentMessage)),
        },
      ]
    : [];

  const target = {
    messageId: String(currentMessage._id),
    text: currentMessage.text ?? '',
    senderName: (currentMessage.user as any)?.name ?? '',
    isOwn: isRight,
  };

  const copyText = copyableText(currentMessage as any);

  const actions: ActionButton[] = reactionsOnly ? [] : [
    {
      id: 'reply',
      label: 'Reply',
      icon: <Reply size={19} color={colors.textPrimary} />,
      onPress: () => closeTray(() => dispatchReply()),
    },
    {
      id: 'forward',
      label: 'Forward',
      icon: <Forward size={19} color={colors.textPrimary} />,
      onPress: () => closeTray(() => handleForward(currentMessage)),
    },
    // Copy only when there is text someone typed (not a photo, voice note, file or location).
    ...(copyText
      ? [
          {
            id: 'copy',
            label: 'Copy',
            icon: <Copy size={19} color={colors.textPrimary} />,
            onPress: () => {
              Clipboard.setString(copyText);
              closeTray();
            },
          },
        ]
      : []),
    ...editAction,
    ...(onSaveMedia
      ? [
          {
            id: 'save',
            label: 'Save to Gallery',
            icon: <Download size={19} color={colors.textPrimary} />,
            onPress: () => closeTray(onSaveMedia),
          },
        ]
      : []),
    ...(currentMessage.text && !currentMessage.system
      ? [
          {
            id: 'pin',
            label: getMessageActionHandlers().isPinned?.(target.messageId) ? 'Unpin' : 'Pin',
            icon: <Pin size={19} color={colors.textPrimary} />,
            onPress: () =>
              closeTray(() => {
                const h = getMessageActionHandlers();
                if (h.isPinned?.(target.messageId) && h.onUnpin) h.onUnpin(target);
                else h.onPin?.(target);
              }),
          },
          {
            id: 'more',
            label: 'More',
            icon: <MoreHorizontal size={19} color={colors.textPrimary} />,
            onPress: () => closeTray(() => getMessageActionHandlers().onMore?.(target)),
          },
        ]
      : []),
    // Someone else's message: report it (App Review 1.2).
    ...(isRight
      ? []
      : [
          {
            id: 'report',
            label: 'Report',
            icon: <Flag size={19} color={colors.textPrimary} />,
            onPress: () => closeTray(() => handleReport(currentMessage)),
          },
        ]),
    // Destructive action always last, in red.
    {
      id: 'delete',
      label: isRight ? 'Unsend' : 'Delete',
      icon: <Trash2 size={19} color={colors.error} />,
      color: colors.error,
      onPress: () => closeTray(() => handleDelete(currentMessage)),
    },
  ];

  //  Layout: tray above, lifted message, action card below, kept together.
  // When the block would run off the bottom (a message near the composer),
  // the whole block moves up, so the card never covers the message or tray.
  const TRAY_SPACE = 68;
  const GAP = 6;
  const cardH = actions.length * 46;
  const bodyH = anchor ? (currentMessage.text && !media && liftedH != null ? liftedH : anchor.h) : 0;
  const bottomLimit = SCREEN_HEIGHT - 34;
  const liftedTop = anchor
    ? Math.max(
        50 + TRAY_SPACE,
        anchor.pageY - Math.max(0, anchor.pageY + bodyH + GAP + cardH - bottomLimit),
      )
    : 0;

  const trayStyle = anchor
    ? {
        top: Math.max(50, liftedTop - TRAY_SPACE),
        ...(isRight
          ? { right: Math.max(10, SCREEN_WIDTH - anchor.pageX - anchor.w) }
          : { left: Math.max(10, anchor.pageX) }),
      }
    : { top: 0, left: 10 };

  // Action card sits under the lifted message, aligned to its side, and is
  // kept on screen.
  const cardTop = anchor
    ? Math.max(60, Math.min(liftedTop + bodyH + GAP, bottomLimit - cardH))
    : 0;
  const cardStyle = anchor
    ? {
        top: cardTop,
        ...(isRight
          ? { right: Math.max(12, SCREEN_WIDTH - anchor.pageX - anchor.w) }
          : { left: Math.max(12, anchor.pageX) }),
      }
    : { top: 0, left: 12 };

  //  Reaction badge summary
  const hasReactions =
    currentMessage.reactions && currentMessage.reactions.length > 0;
  const reactionSummary = hasReactions
    ? currentMessage
        .reactions!.reduce<{ emoji: string; count: number }[]>((acc, r) => {
          const found = acc.find(x => x.emoji === r.emoji);
          if (found) found.count++;
          else acc.push({ emoji: r.emoji, count: 1 });
          return acc;
        }, [])
        .slice(0, 3)
    : [];

  // Hidden until the row is dragged: the row is transparent over the chat
  // wallpaper, so an always-visible action would show behind every bubble.
  const swipeAction = (progress: SharedValue<number>) => <SwipeReplyAction progress={progress} />;

  const receipt = receiptIndicator({
    isOwn: isRight,
    isNewest: showSeen,
    isSeenAnchor: seenMessageId === String(currentMessage._id),
    delivery: currentMessage.delivery?.state,
    pending: !!currentMessage.pending,
    failed: !!currentMessage.failed,
    isGroup,
  });
  const seenBy = groupSeen.get(String(currentMessage._id));
  // Filled when the avatars are tapped; everyone who has seen this message, not only who stopped here.
  const [seenList, setSeenList] = useState<string[] | null>(null);

  //  Render
  return (
    <View ref={wrapRef} collapsable={false} style={[styles.wrapper]}>
      {/* Context sheet modal */}
      <Modal
        transparent
        visible={trayVisible}
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => closeTray()}
      >
        <View style={styles.modalRoot}>
        <Animated.View
          pointerEvents="none"
          style={[styles.backdrop, { opacity: backdropOpacity }]}
        />
        {/* Tap anywhere on the dim to close: a sibling, not a child of the
            animated layer, so it always receives the touch. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => closeTray()}
          accessibilityRole="button"
          accessibilityLabel="Close message actions"
        />

        {/* Reactions on top */}
        <Animated.View
          style={[
            styles.tray,
            { backgroundColor: colors.cardBg },
            trayStyle,
            {
              opacity: trayOpacity,
              transform: [{ scale: trayScale }, { translateY: trayTranslateY }],
            },
          ]}
          pointerEvents="box-none"
        >
          {reactionEmojiRow.map((emoji, i) => (
            <Pop key={emoji} i={i}>
            <Press
              scale={1.4}
              feel="light"
              onPress={() => handleEmojiPress(emoji)}
              style={styles.emojiBtn}
              accessibilityRole="button"
              accessibilityLabel={`React ${emoji}`}
            >
              <EmojiGlyph emoji={emoji} size={27} />
            </Press>
            </Pop>
          ))}
          <Press scale={0.85}
            onPress={() => closeTray(() => setPickerVisible(true))}
            style={[styles.emojiBtn, { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }]}
            accessibilityRole="button"
            accessibilityLabel="More reactions"
          >
            <Plus size={22} color={colors.textSecondary} />
          </Press>
        </Animated.View>

        {/* The lifted message (text only; media/audio keep their own previews) */}
        {anchor && currentMessage.text && !media ? (
          <View
            pointerEvents="none"
            onLayout={e => setLiftedH(e.nativeEvent.layout.height)}
            style={[
              styles.lifted,
              { top: liftedTop, width: anchor.w },
              isRight
                // 12 = the row's own side margin, so the copy sits exactly on the bubble.
                ? { right: Math.max(12, SCREEN_WIDTH - anchor.pageX - anchor.w) }
                : { left: Math.max(12, anchor.pageX) },
            ]}
          >
            {children}
          </View>
        ) : null}

        {/* Actions below in one list; omitted for reaction-only message kinds */}
        {actions.length === 0 ? null : (
        <Animated.View
          style={[
            styles.actionCard,
            { backgroundColor: colors.cardBg },
            cardStyle,
            {
              opacity: sheetOpacity,
              transform: [{ translateY: sheetTranslateY }],
            },
          ]}
        >
          {actions.map((action, i) => (
            <Press
              scale={1}
              tint={colors.surface2}
              key={action.id}
              style={[
                styles.actionListRow,
                i > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.hairline,
                },
              ]}
              onPress={action.onPress}
              accessibilityRole="button"
              accessibilityLabel={action.label}
            >
              <Text
                style={[
                  styles.actionListLabel,
                  { color: action.color ?? colors.textPrimary },
                ]}
              >
                {action.label}
              </Text>
              {action.icon}
            </Press>
          ))}
        </Animated.View>
        )}
        </View>
      </Modal>

      <ReactionPicker
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        onPick={emoji => {
          setPickerVisible(false);
          handleReact(emoji, currentMessage);
        }}
        quick={reactionEmojiRow}
      />

      {/* Swipeable message row */}
      <Swipeable
        ref={swipeRef}
        friction={2}
        overshootLeft={false}
        overshootRight={false}
        leftThreshold={40}
        rightThreshold={40}
        onSwipeableWillOpen={handleSwipe}
        renderLeftActions={isRight ? undefined : swipeAction}
        renderRightActions={isRight ? swipeAction : undefined}
      >
        <View
          style={[
            styles.row,
            isRight ? styles.rowRight : styles.rowLeft,
                      ]}
        >
          <Pressable onLongPress={handleLongPress} onPress={handlePress} onTouchEnd={messageTouched}>
            <MessageMenuContext.Provider value={handleLongPress}>{children}</MessageMenuContext.Provider>
          </Pressable>

          {hasReactions && (
            <Pressable
              style={[
                styles.badge,
                isRight ? styles.badgeRight : styles.badgeLeft,
              ]}
              onPress={() => setReactorListVisible(true)}
              onTouchEnd={messageTouched}
              accessibilityRole="button"
              accessibilityLabel={`Reactions: ${reactionSummary.map(r => `${r.emoji} ${r.count}`).join(', ')}`}
            >
              <Bump value={reactionSummary.map(r => r.emoji + r.count).join()} style={styles.badgeRow}>
                {reactionSummary.map(r => <EmojiGlyph key={r.emoji} emoji={r.emoji} size={14} />)}
              </Bump>
              <Text style={styles.badgeText}>{currentMessage.reactions!.length}</Text>
            </Pressable>
          )}
          <MessageTimeMeta
            showTime={showMeta || showSeen}
            createdAt={currentMessage.createdAt as any}
            isOwn={isRight}
            edited={!!currentMessage.editedAt}
            status={
              // Seen heads replace the Sent/Delivered mark, as in Messenger.
              receipt && !seenBy ? (
                <ReceiptStatus status={receipt} peerName={peerName} peerAvatarUrl={peerAvatarUrl} />
              ) : null
            }
          />

        </View>
      </Swipeable>
      {seenBy ? (
        <SeenByRow
          readerIds={seenBy}
          members={groupMembers}
          onPress={() => setSeenList(groupSeenThrough(String(currentMessage._id)))}
        />
      ) : null}
      {seenList ? (
        <SeenByList visible onClose={() => setSeenList(null)} readerIds={seenList} members={groupMembers} />
      ) : null}

      {reactorListVisible ? (
        <ReactorList
          onClose={() => setReactorListVisible(false)}
          chatId={conversationId}
          messageId={String(currentMessage._id)}
          reactors={(currentMessage.reactions ?? []).map(r => ({
            id: String(r.userId),
            name: r.userName || '',
            reaction: r.emoji,
            avatar: (r as { avatar?: string | null }).avatar ?? null,
          }))}
        />
      ) : null}

      {/* Media preview modal */}
      <MediaPreviewModal
        visible={!!previewUrl}
        mediaUrl={previewUrl}
        mediaType={previewType}
        onClose={() => setPreviewUrl(null)}
      />
    </View>
  );
}

//  Styles

const styles = themedStyles(() => StyleSheet.create({
  wrapper: { marginBottom: 6 },
  wrapperWithReaction: { marginBottom: 24 },

  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8,8,12,0.5)',
  },

  // Emoji tray
  tray: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colorss.white,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 8,
    elevation: 24,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    gap: 2,
  },
  emojiBtn: { paddingHorizontal: 5, paddingVertical: 3 },

  modalRoot: { flex: 1 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  lifted: { position: 'absolute' },
  // Action card
  actionCard: {
    position: 'absolute',
    width: 250,
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 20,
  },
  actionListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    minHeight: 46,
  },
  actionListLabel: { fontSize: 16, fontWeight: '500' },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
    paddingHorizontal: 8,
  },
  actionItem: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 4 },
  actionIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#FDE8F3',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionIconDelete: { backgroundColor: '#FFEDED' },
  actionLabel: {
    fontSize: 12,
    color: colorss.textPrimary,
    fontWeight: '500',
    textAlign: 'center',
  },

  // Swipe row
  row: { position: 'relative' },
  rowLeft: { alignSelf: 'flex-start', marginLeft: 12 },
  rowRight: { alignSelf: 'flex-end', marginRight: 12 },
  swipeAction: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colorss.primary,
    borderRadius: 50,
    width: 32,
    height: 32,
    alignSelf: 'center',
    marginHorizontal: 6,
  },

  // Reaction badge
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: -8,
    marginBottom: 2,
    backgroundColor: colorss.white,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: colorss.border,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  badgeLeft: { alignSelf: 'flex-start', marginLeft: 14 },
  badgeRight: { alignSelf: 'flex-end', marginRight: 14 },
  badgeText: { fontSize: 13, color: colorss.textPrimary, fontWeight: '500' },

  // Time + seen indicator
  timeMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
    marginBottom: 1,
  },
  timeMetaLeft: { alignSelf: 'flex-start', marginLeft: 4 },
  timeMetaRight: { alignSelf: 'flex-end', marginRight: 4 },
  timeMetaText: {
    fontSize: 10,
    color: colorss.textSecondary,
    fontWeight: '400',
  },
}));

function SwipeReplyAction({ progress }: { progress: SharedValue<number> }) {
  const anim = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.6, 1], [0, 0.6, 1]),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.6, 1]) }],
  }));
  return (
    <Reanimated.View style={[styles.swipeAction, anim]}>
      <Reply size={16} color="#FFFFFF" />
    </Reanimated.View>
  );
}
