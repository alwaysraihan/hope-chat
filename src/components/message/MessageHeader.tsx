import { Avatar } from '../../ui';
import React, { useMemo } from 'react';
import VerifiedBadge from '../VerifiedBadge';
import { Press } from '../../ui/motion';
import { StyleSheet, View, Text } from 'react-native';
import {
  LucideVideo,
  Phone,
  ChevronLeft,
  MoreVertical,
  Lock,
  BadgeCheck,
} from 'lucide-react-native';
import { useAppTheme, type AppColors } from '../../context/ThemeContext';
import ChatAwning from './ChatAwning';
import FastImage from '@d11/react-native-fast-image';

interface MessageHeaderProps {
  onProfilePress: () => void;
  onBackPress: () => void;
  /** Pass undefined to hide the audio call button (e.g. REQUESTED chats). */
  onAudioCall?: () => void;
  onVideoCall?: () => void;
  /** Fires when the ⋮ button is pressed — show ConversationAction sheet */
  onMorePress?: () => void;
  name: string;
  /** e.g. "Online" or "last seen …" — omit or empty to hide subtitle */
  status?: string;
  avatarUri?: string | null;
  /** Show a lock badge when E2EE is active for this conversation. */
  isEncrypted?: boolean;
  /** Verified Hopenity account — renders the badge right after the name. */
  isVerified?: boolean;
  /** A group call is going on: a pink "Join" replaces the audio/video buttons. */
  onJoinCall?: () => void;
  joinCallKind?: 'audio' | 'video';
  /** Safe area above the bar: the header paints behind the status bar. */
  topInset?: number;
  /** See-through, for a chat with a wallpaper. */
  glass?: boolean;
}

/** The arrow is 36 wide so the name gets more room; this keeps the touch area at 44. */
const BACK_SLOP = { left: 4, right: 4 };

const MessageHeader: React.FC<MessageHeaderProps> = ({
  onProfilePress,
  onBackPress,
  onAudioCall,
  onVideoCall,
  onMorePress,
  name,
  isVerified,
  status,
  avatarUri,
  isEncrypted = false,
  onJoinCall,
  joinCallKind = 'audio',
  topInset = 0,
  glass = false,
}) => {
  const { colors: base, skin } = useAppTheme();
  // A theme colours the whole bar, so everything on it takes one readable colour.
  const colors = useMemo<AppColors>(
    () => (skin ? { ...base, primary: skin.onBar, textPrimary: skin.onBar, textSecondary: skin.onBarSoft, success: skin.onBar, hairline: skin.line } : base),
    [base, skin],
  );
  const styles = useMemo(() => stylesFor(colors), [colors]);
  const shortName = name.length <= 15;

  // Both call actions are hidden when undefined (REQUESTED / unaccepted chats)
  const callActions = [
    ...(onAudioCall
      ? [{ Icon: Phone, label: 'Audio Call', onPress: onAudioCall }]
      : []),
    ...(onVideoCall
      ? [{ Icon: LucideVideo, label: 'Video Call', onPress: onVideoCall }]
      : []),
  ];

  return (
    <View style={[styles.container, { paddingTop: topInset + 6, backgroundColor: skin?.bar ?? (glass ? colors.glass : colors.cardBg) }, skin?.ink ? styles.inked : null]}>
      {skin?.awning && skin.ink ? <ChatAwning colors={skin.awning} ink={skin.ink} /> : null}
      <Press
        scale={0.84}
        onPress={onBackPress}
        accessibilityRole="button"
        accessibilityLabel="Back"
        style={styles.backBtn}
        hitSlop={BACK_SLOP}
      >
        <ChevronLeft color={colors.primary} size={26} />
      </Press>

      <Press scale={0.97} onPress={onProfilePress} style={styles.profile}>
        {avatarUri ? (
          <FastImage source={{ uri: avatarUri }} style={styles.avatar} />
        ) : (
          <Avatar name={name} size={38} />
        )}
        <View style={styles.nameBlock}>
          <View style={styles.nameRow}>
            <Text
              style={[styles.name, styles.nameText, shortName && name.length > 10 ? styles.nameSmaller : null]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              // A name of up to 15 characters is always shown whole: it gets a little smaller where space is tight.
              adjustsFontSizeToFit={shortName}
              minimumFontScale={0.75}
            >
              {name || 'Chat'}
            </Text>
            {isVerified ? skin ? <BadgeCheck size={16} color={skin.bar} fill={skin.onBar} strokeWidth={2.2} style={styles.lockIcon} accessibilityLabel="Verified account" /> : <VerifiedBadge size={14} /> : null}
            {isEncrypted && !isVerified ? (
              <Lock size={11} color={colors.textSecondary} style={styles.lockIcon} />
            ) : null}
          </View>
          {status ? (
            <Text
              style={[
                styles.status,
                /^(active|online)/i.test(status) && styles.statusActive,
              ]}
              numberOfLines={1}
            >
              {status}
            </Text>
          ) : null}
        </View>
      </Press>

      <View style={styles.actions}>
        {onJoinCall ? (
          <Press
            accessibilityRole="button"
            accessibilityLabel={joinCallKind === 'video' ? 'Join the video call' : 'Join the voice call'}
            onPress={onJoinCall}
            style={[styles.joinBtn, skin && { backgroundColor: skin.onBar }]}
          >
            {joinCallKind === 'video' ? <LucideVideo size={16} color={skin?.bar ?? '#FFFFFF'} /> : <Phone size={16} color={skin?.bar ?? '#FFFFFF'} />}
            <Text style={[styles.joinText, skin && { color: skin.bar }]}>Join</Text>
          </Press>
        ) : null}
        {(onJoinCall ? [] : callActions).map(({ Icon, label, onPress }, index) => (
          <Press
            scale={0.84}
            feel="light"
            key={index}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={onPress}
            style={styles.actionBtn}
          >
            <Icon size={22} color={colors.textPrimary} />
          </Press>
        ))}
        {onMorePress && (
          <Press scale={0.84} accessibilityRole="button" accessibilityLabel="More options" onPress={onMorePress} style={styles.actionBtn}>
            <MoreVertical size={21} color={colors.textPrimary} />
          </Press>
        )}
      </View>
    </View>
  );
};

export default React.memo(MessageHeader);

const stylesFor = (colors: AppColors) =>
  StyleSheet.create({
    container: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
      paddingBottom: 6,
      paddingHorizontal: 4,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    inked: { borderBottomWidth: 2, zIndex: 2 },
    profile: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    avatar: {
      height: 38,
      width: 38,
      borderRadius: 19,
    },
    nameBlock: {
      gap: 1,
      flex: 1,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    lockIcon: {
      marginTop: 1,
    },
    name: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    // Long names shrink around the badge rather than pushing it out of the row.
    nameText: {
      flexShrink: 1,
    },
    status: {
      color: colors.textSecondary,
      fontSize: 12.5,
    },
    statusActive: {
      color: colors.success,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    joinBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 36,
      paddingHorizontal: 14,
      borderRadius: 18,
      backgroundColor: colors.primary,
    },
    joinText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '700',
    },
    nameSmaller: { fontSize: 15 },
    backBtn: {
      width: 36,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionBtn: {
      width: 40,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
