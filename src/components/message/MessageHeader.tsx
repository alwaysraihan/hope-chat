import { Avatar } from '../../ui';
import React, { useMemo } from 'react';
import VerifiedBadge from '../VerifiedBadge';
import { StyleSheet, TouchableOpacity, View, Text } from 'react-native';
import {
  LucideVideo,
  Phone,
  ChevronLeft,
  MoreVertical,
  Lock,
} from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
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
  const colors = useColors();
  const styles = useMemo(() => stylesFor(colors), [colors]);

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
    <View style={[styles.container, { paddingTop: topInset + 6, backgroundColor: glass ? colors.glass : colors.cardBg }]}>
      <TouchableOpacity
        onPress={onBackPress}
        accessibilityRole="button"
        accessibilityLabel="Back"
        style={styles.actionBtn}
      >
        <ChevronLeft color={colors.primary} size={26} />
      </TouchableOpacity>

      <TouchableOpacity onPress={onProfilePress} style={styles.profile}>
        {avatarUri ? (
          <FastImage source={{ uri: avatarUri }} style={styles.avatar} />
        ) : (
          <Avatar name={name} size={38} />
        )}
        <View style={styles.nameBlock}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, styles.nameText]} numberOfLines={1}>
              {name || 'Chat'}
            </Text>
            {isVerified ? <VerifiedBadge size={14} /> : null}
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
      </TouchableOpacity>

      <View style={styles.actions}>
        {onJoinCall ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={joinCallKind === 'video' ? 'Join the video call' : 'Join the voice call'}
            onPress={onJoinCall}
            style={styles.joinBtn}
            activeOpacity={0.85}
          >
            {joinCallKind === 'video' ? <LucideVideo size={16} color="#FFFFFF" /> : <Phone size={16} color="#FFFFFF" />}
            <Text style={styles.joinText}>Join</Text>
          </TouchableOpacity>
        ) : null}
        {(onJoinCall ? [] : callActions).map(({ Icon, label, onPress }, index) => (
          <TouchableOpacity
            key={index}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={onPress}
            style={styles.actionBtn}
          >
            <Icon size={22} color={colors.textPrimary} />
          </TouchableOpacity>
        ))}
        {onMorePress && (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="More options" onPress={onMorePress} style={styles.actionBtn}>
            <MoreVertical size={21} color={colors.textPrimary} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

export default React.memo(MessageHeader);

const stylesFor = (colors: ReturnType<typeof useColors>) =>
  StyleSheet.create({
    container: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
      paddingBottom: 6,
      paddingHorizontal: 6,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    profile: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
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
    actionBtn: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
