import PlaceText from '../location/PlaceText';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  View,
  StyleSheet,
  Pressable,
  Text,
  Animated,
  TextInputProps,
} from 'react-native';
import {
  Camera,
  Mic,
  Plus,
  Smile,
  Send,
  X,
  ThumbsUp,
} from 'lucide-react-native';
import {
  InputToolbarProps,
  IMessage,
} from 'react-native-gifted-chat';
import FastImage from '@d11/react-native-fast-image';

import MessageField, { type MessageFieldHandle } from './MessageField';
import VoiceRecorder, { useHoldToRecord } from './VoiceRecorder';
import ExpressionTray from '../expression/ExpressionTray';
import QuickRepliesBar from '../interactive/QuickRepliesBar';
import EmojiGlyph from '../emoji/EmojiGlyph';
import ReactionPicker from '../expression/ReactionPicker';
import { setConvAppearance } from '../../services/chatPrefs';
import { haptic } from '../../ui/haptics';
import { Pop, Press, Turned } from '../../ui/motion';
import AttachSheet from './v2/AttachSheet';
import PollComposer from '../interactive/PollComposer';
import LocationPicker from '../location/LocationPicker';
import { onDoubleTapBackground, onTapOutsideTray } from './trayDismiss';
import { startLive } from '../../services/location/liveStore';
import { LOCATION_REQUEST_TEXT } from '../../services/location/geo';
import { visibleText } from '../../services/visibleText';
import { onAnswerRequest } from '../../services/location/answerRequest';
import SchedulePicker from '../interactive/SchedulePicker';
import { addScheduled, liveChatRef } from '../../services/v2/interactive';
import { Toast } from '../Toast';
import ProductPickerSheet from '../shop/ProductPickerSheet';
import { useShopCatalogue } from '../shop/useShopCatalogue';
import { useNavigation } from '@react-navigation/native';
import { useInbox } from '../../context/InboxContext';
import { isDoubleSend } from './composerSendRace';
import { ExtendedMessage } from '../types/chat';
import { themedStyles, colorss } from '../../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import useKeyboardVisible from '../../hooks/useKeyboardVisible';
import { ChatPaletteProvider, darkColors, lightColors, useAppTheme, useColors } from '../../context/ThemeContext';
import { activeMentionQuery, insertMention } from '../../utils/mentions';

// gifted-chat's bundled InputToolbar wires up more props than its own
// `InputToolbarProps` type declares (see GiftedChat/index.tsx), so we
// extend it with the fields we actually rely on here.
type CustomInputToolbarProps = InputToolbarProps<IMessage> & {
  /** Shop chats only: adds Products and Cart to the attach sheet. */
  shopChat?: boolean;
  shopId?: string;
  textInputProps?: TextInputProps;
  onSend?: (
    messages: Partial<IMessage> | Partial<IMessage>[],
    shouldResetInputToolbar?: boolean,
  ) => void;
};

const MIN_COMPOSER_HEIGHT = 36;
const MAX_COMPOSER_HEIGHT = 132;

// Never surface raw ciphertext in the reply preview — if it wasn't
// decryptable at capture time (key not resolved yet), show a neutral
// placeholder instead.
const isCiphertext = (text: string) =>
  text.startsWith('HC1:') || text.startsWith('HCG1:');

const getReplyPreviewText = (replyTo: ExtendedMessage): string => {
  if (replyTo.media?.type === 'voice') return 'Voice message';
  if (replyTo.media?.type === 'video') return 'Video';
  if (replyTo.media?.type === 'image') return 'Photo';
  const text = replyTo.text ?? '';
  return isCiphertext(text) ? 'Message' : visibleText(text);
};

const ReplyPreviewBar: React.FC<{
  replyTo: ExtendedMessage | null;
  animatedHeight: Animated.Value;
  onClear: () => void;
  /** Overrides the sender name line, e.g. "Editing message". */
  title?: string;
  /** Own user id: replying to your own message reads "Replying to yourself". */
  selfId?: string;
}> = ({ replyTo, animatedHeight, onClear, title, selfId }) => {
  const c = useColors();
  const isSelf = !!selfId && String(replyTo?.user?._id ?? '') === selfId;
  const heading =
    title ?? (isSelf ? 'Replying to yourself' : `Replying to ${replyTo?.user?.name ?? 'message'}`);
  const isImage = replyTo?.media?.type === 'image';
  const isVideo = replyTo?.media?.type === 'video';
  const isVoice = replyTo?.media?.type === 'voice';
  const thumbUri =
    isImage || isVideo
      ? replyTo?.media?.url ?? replyTo?.media?.remoteUri ?? replyTo?.media?.localUri
      : undefined;

  return (
    <Animated.View
      style={[
        styles.replyBar,
        {
          maxHeight: animatedHeight.interpolate({
            inputRange: [0, 1],
            outputRange: [0, 80],
          }),
          opacity: animatedHeight,
        },
      ]}
    >
      {replyTo && (
        <View style={[styles.replyInner, { backgroundColor: c.surface }]}>
          <View style={[styles.replyAccentLine, { backgroundColor: c.primary }]} />
          <View style={styles.replyContent}>
            <Text style={[styles.replyName, { color: c.primaryStrong }]} numberOfLines={1}>
              {heading}
            </Text>
            <PlaceText source={replyTo.media ? '' : replyTo.text} style={[styles.replyText, { color: c.textSecondary }]} numberOfLines={1}>
              {getReplyPreviewText(replyTo)}
            </PlaceText>
          </View>
          {thumbUri ? (
            <FastImage
              source={{ uri: thumbUri }}
              style={styles.replyThumb}
              resizeMode={FastImage.resizeMode.cover}
            />
          ) : isVoice ? (
            <Mic size={20} color={c.textSecondary} />
          ) : null}
          <Pressable
            onPress={onClear}
            style={styles.replyClose}
            accessibilityRole="button"
            accessibilityLabel={title ? 'Cancel editing' : 'Cancel reply'}
          >
            <X size={18} color={c.textSecondary} />
          </Pressable>
        </View>
      )}
    </Animated.View>
  );
};

/** Mounted only in shop chats so the catalogue is not fetched anywhere else. */
const ShopProducts: React.FC<{ visible: boolean; onClose: () => void; onSend: (text: string) => void }> = ({ visible, onClose, onSend }) => {
  const { products } = useShopCatalogue();
  return (
    <ProductPickerSheet
      visible={visible}
      products={products}
      onClose={onClose}
      onSend={(picked, _format, message) => {
        // Plain text for now: no product-card wire format exists yet.
        const lines = picked.map(p => `${p.title} · ৳${p.priceBdt}`);
        onSend([message.trim(), ...lines].filter(Boolean).join('\n'));
        onClose();
      }}
    />
  );
};

const CustomInputToolbar: React.FC<CustomInputToolbarProps> = props => {
  const {
    isRecording,
    replyTo,
    handleCameraPress,
    handleGalleryPress,
    handleDocumentPress,
    handleVoiceRecordingStart,
    handleVoiceRecordingComplete,
    handleVoiceRecordingCancel,
    clearReply,
    editingMessage,
    cancelEdit,
    openSellerSheet,
    quickReaction,
    reactionEmojiRow,
    mentionCandidates,
    user,
    conversationId: threadId,
    peerName: threadName,
    sealOutgoing,
    isOldChat,
    refreshMessages,
    setText: notifyTyping,
  } = useInbox();
  const { colors, isDark, overPicture: glass } = useAppTheme();
  const [showAttach, setShowAttach] = useState(false);
  const [showPoll, setShowPoll] = useState(false);
  const [showLocation, setShowLocation] = useState(false);
  /** The screen was opened by tapping someone's location request, so what is sent is the reply to it. */
  const [answering, setAnswering] = useState(false);
  useEffect(() => onAnswerRequest(chatId => {
    if (chatId !== String(threadId ?? '')) return;
    setAnswering(true);
    setShowLocation(true);
  }), [threadId]);
  const [showProducts, setShowProducts] = useState(false);
  const navigation = useNavigation<any>();
  const isShop = !!props.shopChat;
  const [showSchedule, setShowSchedule] = useState(false);
  const scheduleTextRef = useRef('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showQuick, setShowQuick] = useState(false);
  const [showQuickReaction, setShowQuickReaction] = useState(false);
  const [composerHeight, setComposerHeight] = useState(MIN_COMPOSER_HEIGHT);
  const { bottom } = useSafeAreaInsets();
  const isKeyboardVisible = useKeyboardVisible();

  // A tap on the messages or Android Back closes the open tray first; only the next press leaves the chat.
  const trayOpen = showEmojiPicker || showQuick;
  useEffect(() => {
    if (!trayOpen) return;
    const close = () => {
      setShowEmojiPicker(false);
      setShowQuick(false);
    };
    const stopTaps = onTapOutsideTray(close);
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused()) return false;
      close();
      return true;
    });
    return () => { stopTaps(); sub.remove(); };
  }, [trayOpen, navigation]);

  const replyHeight = useRef(new Animated.Value(0)).current;

  // The field owns the text. What is kept here changes only when the bar itself has to look different.
  const field = useRef<MessageFieldHandle>(null);
  const textRef = useRef('');
  const [hasText, setHasText] = useState(false);
  /** Groups: the "@ra" being typed. */
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const canMention = mentionCandidates.length > 0;
  const onText = useCallback((t: string) => {
    textRef.current = t;
    setHasText(t.trim() !== '');
    setMentionQuery(canMention ? activeMentionQuery(t) : null);
    if (!t) setComposerHeight(MIN_COMPOSER_HEIGHT);
    notifyTyping(t);
  }, [canMention, notifyTyping]);
  const putText = useCallback((t: string) => field.current?.set(t), []);
  const onHeight = useCallback((h: number) => {
    setComposerHeight(Math.max(MIN_COMPOSER_HEIGHT, Math.min(MAX_COMPOSER_HEIGHT, h)));
  }, []);
  // The keyboard takes the tray's place.
  const onFieldFocus = useCallback(() => setShowEmojiPicker(false), []);
  // `flex: 0`: the field's own box is what stretches.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fieldStyle = useMemo(() => [styles.input, styles.composerInput, { flex: 0 }], [colors]);

  // Entering edit mode: put the message's current text in the composer.
  // (Nothing else did — the edit bar appeared over an empty input.)
  const editingId = editingMessage?._id;
  const editingText = editingMessage?.text;
  useEffect(() => {
    if (editingId == null) return;
    putText(editingText ?? '');
    // Only when the edit target changes, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  // Send straight from our own handler. The stock <Send> gates its tap on an
  // animated opacity + `pointerEvents` that follow its `text` prop, so a tap that
  // landed while that was a frame behind did nothing — "have to press send
  // several times".
  const onSendRef = useRef(props.onSend);
  onSendRef.current = props.onSend;
  /**
   * Send and the quick-reaction button share one spot: the moment a send clears
   * the text, Send turns into 👍. A quick double tap therefore sent the message
   * AND a 👍, and two taps landing before the clear re-rendered sent the message
   * twice. So the reaction waits a moment after any send, and the text is cleared
   * at once, so a second tap finds nothing to send. New words never wait: someone
   * quick may well send two short messages within that moment.
   */
  // A different message sent straight after the last one is let through: only a repeat of the
  // same text (or the 👍 that takes Send's place) inside the window is a double tap.
  const lastSendRef = useRef<{ text: string; at: number } | null>(null);
  const claimSend = useCallback((text = '') => {
    const now = Date.now();
    if (isDoubleSend(text, lastSendRef.current, now)) return false;
    lastSendRef.current = { text, at: now };
    return true;
  }, []);
  const handleSendPress = useCallback(() => {
    const t = textRef.current.trim();
    if (!t || !claimSend(t)) return;
    putText('');
    onSendRef.current?.({ text: t }, true);
  }, [claimSend, putText]);
  const handleQuickReactionPress = useCallback(() => {
    // The 👍 sits where Send goes. A tap that lands before the screen has caught up with the
    // typing (a busy phone) still finds the text here, and sends that instead of a 👍.
    if (textRef.current.trim()) {
      handleSendPress();
      return;
    }
    if (!claimSend()) return;
    onSendRef.current?.({ text: quickReaction || '👍' }, true);
  }, [claimSend, quickReaction, handleSendPress]);
  /** Long press: the chosen emoji is sent now and stays this chat's one-tap reaction. */
  const pickQuickReaction = (emoji: string) => {
    if (threadId) setConvAppearance(String(threadId), { quickReaction: emoji });
    if (claimSend(emoji)) onSendRef.current?.({ text: emoji }, true);
  };

  /** Two taps on the empty message box or on the chat's background: the quick replies. Written words stay as they are. */
  const editing = !!editingMessage;
  const openQuickReplies = useCallback(() => {
    if (editing || textRef.current.trim()) return;
    haptic('light');
    setShowEmojiPicker(false);
    setShowQuick(true);
  }, [editing]);
  const canWrite = props.textInputProps?.editable !== false;
  useEffect(() => (canWrite ? onDoubleTapBackground(openQuickReplies) : undefined), [canWrite, openQuickReplies]);

  const previewTarget = editingMessage ?? replyTo;

  // @mention picker (groups): typing "@ra" lists matching members.
  const mentionMatches = React.useMemo(() => {
    if (mentionQuery == null) return [];
    const q = mentionQuery.toLowerCase();
    return mentionCandidates
      .filter(m => m.name.toLowerCase().split(/\s+/).some(w => w.startsWith(q)))
      .slice(0, 6);
  }, [mentionQuery, mentionCandidates]);
  const pickMention = (name: string) => {
    putText(insertMention(textRef.current, name));
  };

  // Animate reply / edit bar height
  useEffect(() => {
    Animated.spring(replyHeight, {
      toValue: previewTarget ? 1 : 0,
      tension: 90,
      friction: 9,
      useNativeDriver: false,
    }).start();
  }, [previewTarget, replyHeight]);

  const voice = useHoldToRecord({ isRecording, start: handleVoiceRecordingStart, cancel: handleVoiceRecordingCancel });

  const handleCancelEdit = () => {
    cancelEdit();
    putText('');
  };

  const bottomPadding = isKeyboardVisible ? 8 : bottom - 8;

  return (
    <View
      style={[
        styles.container,
        {
          paddingBottom: Math.max(8, bottomPadding),
          // Over a wallpaper, the same frosted sheet as the chat header.
          backgroundColor: glass ? colors.glass : colors.cardBg,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.hairline,
        },
      ]}
    >
      <ReplyPreviewBar
        replyTo={previewTarget}
        animatedHeight={replyHeight}
        onClear={editingMessage ? handleCancelEdit : clearReply}
        title={editingMessage ? 'Editing message' : undefined}
        selfId={String(user?._id ?? '')}
      />

      {showQuick && !hasText && !editingMessage ? (
        <QuickRepliesBar
          onPick={text => {
            setShowQuick(false);
            putText(text);
          }}
          onEdit={() => {
            setShowQuick(false);
            navigation.navigate('QuickReplies');
          }}
        />
      ) : null}

      {mentionMatches.length > 0 && (
        <View style={[styles.mentionList, { backgroundColor: colors.surface }]}>
          {mentionMatches.map(m => (
            <Press
              scale={0.98}
              key={m.userId}
              style={styles.mentionRow}
              onPress={() => pickMention(m.name)}
              accessibilityRole="button"
              accessibilityLabel={`Mention ${m.name}`}
            >
              {m.avatar ? (
                <FastImage source={{ uri: m.avatar }} style={styles.mentionAvatar} />
              ) : (
                <View style={[styles.mentionAvatar, styles.mentionAvatarFallback]}>
                  <Text style={styles.mentionInitial}>{m.name.charAt(0).toUpperCase()}</Text>
                </View>
              )}
              <Text style={[styles.mentionName, { color: colors.textPrimary }]} numberOfLines={1}>
                {m.name}
              </Text>
            </Press>
          ))}
        </View>
      )}

      {/* Input Row. It stays mounted while recording: the finger is still on its mic button. */}
      <View style={isRecording && voice.locked ? styles.recordingLocked : null}>
      <View style={[styles.inputRow, isRecording && { opacity: 0 }]} accessibilityElementsHidden={isRecording} importantForAccessibility={isRecording ? 'no-hide-descendants' : 'auto'}>
        <Press
          scale={0.82}
          feel="light"
          onPress={() => setShowAttach(true)}
          hitSlop={{ top: 6, bottom: 6, left: 6 }}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Attach"
        >
          <Turned on={showAttach}><Plus size={27} color={colors.primary} strokeWidth={2.2} /></Turned>
        </Press>
        {/* Text Composer */}
        <View
          style={[
            styles.inputWrapper,
            {
              backgroundColor: glass ? (isDark ? 'rgba(255,255,255,0.12)' : 'rgba(14,15,20,0.06)') : isDark ? colors.surface2 : colors.surface,
              minHeight: Math.max(40, composerHeight + 4),
            },
          ]}
        >
          <MessageField
            ref={field}
            onText={onText}
            onHeight={onHeight}
            onFocus={onFieldFocus}
            onDoubleTapEmpty={openQuickReplies}
            editable={props.textInputProps?.editable}
            placeholder={props.textInputProps?.placeholder ?? 'Message'}
            placeholderColor={colors.textTertiary}
            color={colors.textPrimary}
            style={fieldStyle}
          />
          {!hasText && !editingMessage ? (
            <Press
              scale={0.82}
              style={styles.fieldBtn}
              hitSlop={{ top: 6, bottom: 6 }}
              onPress={handleCameraPress}
              accessibilityRole="button"
              accessibilityLabel="Camera"
            >
              <Camera size={22} color={colors.textSecondary} strokeWidth={1.9} />
            </Press>
          ) : null}
          <Press scale={0.82}
            style={styles.fieldBtn}
            hitSlop={{ top: 6, bottom: 6 }}
            accessibilityRole="button"
            accessibilityLabel="Emoji and stickers"
            accessibilityState={{ expanded: showEmojiPicker }}
            onPress={() => {
              if (!showEmojiPicker) Keyboard.dismiss();
              setShowQuick(false);
              setShowEmojiPicker(v => !v);
            }}
          >
            <Smile
              size={22}
              strokeWidth={1.9}
              color={showEmojiPicker ? colors.primary : colors.textSecondary}
            />
          </Press>
        </View>

        {/* Send or Mic */}
        {/* While editing, never offer the 👍 quick-send — it would replace the text */}
        {hasText || editingMessage ? (
          <Pop style={styles.sendPop}>
          <Press
            scale={0.82}
            style={styles.sendCircle}
            onPress={handleSendPress}
            onLongPress={() => {
              const t = textRef.current.trim();
              if (!t || editingMessage || !threadId) return;
              scheduleTextRef.current = t;
              setShowSchedule(true);
            }}
            delayLongPress={450}
            accessibilityHint="Long press to schedule this message"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Send"
          >
            <Send size={19} color="#FFFFFF" />
          </Press>
          </Pop>
        ) : (
          <>
            <View
              {...voice.handlers}
              style={styles.iconBtn}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
              accessible
              accessibilityRole="button"
              accessibilityLabel="Record voice message"
              accessibilityHint="Double tap to start. Touch and hold to record, then let go to send."
              onAccessibilityTap={voice.startHandsFree}
            >
              <Mic size={24} color={colors.primary} strokeWidth={2} />
            </View>
            <Press scale={0.82}
              style={styles.iconBtn}
              onPress={handleQuickReactionPress}
              onLongPress={() => setShowQuickReaction(true)}
              delayLongPress={350}
              accessibilityHint="Long press to choose another reaction for this chat"
              accessibilityRole="button"
              accessibilityLabel={`Send ${quickReaction || '👍'}`}
            >
              {/* The chat's own quick reaction (set in its Quick reactions
                  screen); the stock icon only for the default 👍. */}
              {!quickReaction || quickReaction === '👍' ? (
                <ThumbsUp size={24} color={colors.primary} strokeWidth={2} />
              ) : (
                <EmojiGlyph emoji={quickReaction} size={26} />
              )}
            </Press>
          </>
        )}
      </View>
      {isRecording ? (
        <VoiceRecorder
          ref={voice.recorder}
          locked={voice.locked}
          dx={voice.dx}
          dy={voice.dy}
          onCancel={handleVoiceRecordingCancel}
          onRecordingComplete={handleVoiceRecordingComplete}
        />
      ) : null}
      </View>

      {showEmojiPicker ? (
        // Shorter while its own search field has the keyboard up, so the chat stays visible.
        <View style={[styles.tray, { marginBottom: -bottomPadding, paddingBottom: bottomPadding, backgroundColor: colors.cardBg }]}>
          <ExpressionTray
            height={isKeyboardVisible ? 190 : 330}
            onEmoji={e => field.current?.insert(e)}
            onSticker={st => {
              if (claimSend(st.glyph)) onSendRef.current?.({ text: st.glyph }, false);
            }}
            onGif={g => {
              if (g.text && claimSend()) onSendRef.current?.({ text: g.text }, false);
            }}
            onOpenStore={() => {
              setShowEmojiPicker(false);
              navigation.navigate('StickerStore');
            }}
          />
        </View>
      ) : null}

      <ReactionPicker
        visible={showQuickReaction}
        onClose={() => setShowQuickReaction(false)}
        onPick={pickQuickReaction}
        quick={reactionEmojiRow.slice(0, 6)}
        mine={[quickReaction || '👍']}
        title="Quick reaction"
        hint="Sends now and becomes the one-tap reaction for this chat."
      />
      <AttachSheet
        visible={showAttach}
        onClose={() => setShowAttach(false)}
        onPhotos={handleGalleryPress}
        onDocument={handleDocumentPress}
        onCamera={handleCameraPress}
        onVoice={voice.startHandsFree}
        onProduct={openSellerSheet}
        onProducts={isShop ? () => setShowProducts(true) : undefined}
        onCart={isShop ? () => navigation.navigate('ShopCart', { shopId: props.shopId }) : undefined}
        onPoll={mentionCandidates.length > 0 && threadId ? () => setShowPoll(true) : undefined}
        onLocation={() => setShowLocation(true)}
        onQuickReplies={hasText || editingMessage ? undefined : openQuickReplies}
      />
      {isShop ? (
        <ShopProducts
          visible={showProducts}
          onClose={() => setShowProducts(false)}
          onSend={text => onSendRef.current?.({ text }, true)}
        />
      ) : null}
      <LocationPicker
        visible={showLocation}
        onClose={() => {
          setShowLocation(false);
          if (answering) { setAnswering(false); clearReply(); }
        }}
        onSendOnce={text => onSendRef.current?.({ text }, true)}
        onRequest={answering ? undefined : () => onSendRef.current?.({ text: LOCATION_REQUEST_TEXT }, true)}
        onStartLive={
          threadId
            ? async (coords, plan) => {
                const quoted = String(replyTo?._id ?? '');
                const r = await startLive({
                  chatId: liveChatRef(String(threadId), isOldChat), coords, plan, seal: sealOutgoing,
                  replyToId: /^\d+$/.test(quoted) ? quoted : undefined,
                });
                // The server makes this message, so there is no bubble on screen yet, and our own socket echo is skipped.
                if (r === 'ok') { clearReply(); void refreshMessages(); }
                return r;
              }
            : undefined
        }
      />
      {threadId ? (
        <PollComposer
          visible={showPoll}
          chatId={String(threadId)}
          groupName={threadName}
          onClose={() => setShowPoll(false)}
          sealOutgoing={sealOutgoing}
        />
      ) : null}
      <SchedulePicker
        visible={showSchedule}
        onClose={() => setShowSchedule(false)}
        onPick={at => {
          setShowSchedule(false);
          if (!threadId) return;
          const saved = addScheduled({
            chatId: String(threadId),
            chatName: threadName ?? '',
            text: scheduleTextRef.current,
            sendAt: at,
          });
          if (!saved) {
            Toast.info('Could not schedule. You have too many scheduled messages.');
            return;
          }
          putText('');
          Toast.success('Scheduled. It sends from this phone at that time.');
        }}
      />
    </View>
  );
};

/** A wallpaper turns grey surfaces white to stand out on the picture. What opens from this bar is solid, so it needs the greys back. */
const ToolbarWithGreys: React.FC<CustomInputToolbarProps> = props => {
  const { colors, isDark, overPicture } = useAppTheme();
  const solid = useMemo(() => {
    if (!overPicture) return colors;
    const { surface, surface2 } = isDark ? darkColors : lightColors;
    return { ...colors, surface, surface2 };
  }, [colors, isDark, overPicture]);
  return (
    <ChatPaletteProvider colors={solid} isDark={isDark} overPicture={!!overPicture}>
      <CustomInputToolbar {...props} />
    </ChatPaletteProvider>
  );
};

export default React.memo(ToolbarWithGreys);

// ─── Styles

const styles = themedStyles(() => StyleSheet.create({
  container: {
    backgroundColor: colorss.white,
    paddingHorizontal: 8,
    paddingTop: 8,
  },
  replyBar: { marginBottom: 4, overflow: 'hidden' },
  replyInner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colorss.surface,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
  },
  replyAccentLine: {
    width: 3,
    alignSelf: 'stretch',
    backgroundColor: colorss.primary,
    borderRadius: 2,
    minHeight: 28,
  },
  replyContent: { flex: 1, gap: 2 },
  replyName: { fontWeight: '700', fontSize: 13 },
  replyText: { fontSize: 13 },
  replyThumb: { width: 38, height: 38, borderRadius: 6 },
  replyVoiceEmoji: { fontSize: 22 },
  replyClose: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  recordingLocked: { minHeight: 112, justifyContent: 'flex-end' },
  // The buttons stay beside the last line while the field grows.
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  sendPop: { width: 40, height: 40, marginLeft: 6 },
  sendCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colorss.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrapper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 20,
    paddingLeft: 14,
    paddingRight: 4,
    minHeight: 40,
  },
  composerInput: {
    minHeight: 40,
    maxHeight: 140,
    paddingTop: 10,
    paddingBottom: 10,
  },
  input: {
    flex: 1,
    color: colorss.textPrimary,
    fontSize: 16,
    lineHeight: 20,
    paddingVertical: 8,
    minHeight: 36,
    // ~5 lines before it scrolls — matches maxComposerHeight in InboxScreen
    // and keeps at least 3 lines comfortably visible for a long message,
    // WhatsApp-style, instead of clipping after ~1.5 lines.
    maxHeight: 132,
    textAlignVertical: 'top',
  },
  fieldBtn: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  mentionList: {
    borderRadius: 14,
    marginBottom: 6,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  mentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  mentionAvatar: { width: 30, height: 30, borderRadius: 15 },
  mentionAvatarFallback: {
    backgroundColor: colorss.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mentionInitial: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  mentionName: { flex: 1, fontSize: 15, fontWeight: '500' },
  actionBtn: { padding: 6, justifyContent: 'center' },
  tray: { marginHorizontal: -8, marginTop: 8 },
}));
