import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

import VerifiedBadge from '../VerifiedBadge';
import { Avatar } from '../../ui';
import { themedStyles, colorss } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';

type Props = {
  peerName: string;
  subtitle?: string;
  prompt: string;
  avatarUrl?: string | null;
  verified?: boolean;
  messagesExist?: Boolean;
};

/**
 * Inline “conversation start” ribbon (Instagram / Hopenity style) above timestamps.
 */
export default function ChatThreadIntroCard({
  peerName,
  subtitle = "You're friends on Hopenity",
  prompt,
  avatarUrl,
  verified,
  messagesExist,
}: Props) {
  const { colors, isDark } = useAppTheme();
  return (
    <View style={styles.wrap}>
      <View style={styles.avatarRing}>
        <Avatar uri={avatarUrl} name={peerName} size={88} />
      </View>

      <View style={styles.nameRow}>
        <Text style={[styles.peerName, { color: colors.textPrimary }]}>{peerName}</Text>
        {verified ? <VerifiedBadge size={16} /> : null}
      </View>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        {subtitle}
      </Text>

      {messagesExist ? null : (
        <>
          <View style={styles.mutualRow}>
            <View style={styles.mutualDot} />
            <View style={[styles.mutualDot, styles.mutualDotSecond]} />
          </View>
          <Text style={styles.prompt}>{prompt}</Text>{' '}
        </>
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  wrap: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 20,
    maxWidth: '100%',
  },
  avatarRing: {
    borderWidth: 2,
    borderColor: `${colorss.primary}55`,
    borderRadius: 60,
    padding: 4,
    marginBottom: 8,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  peerName: {
    fontSize: 17,
    fontWeight: '700',
    flexShrink: 1,
  },
  subtitle: {
    fontSize: 13,
    marginBottom: 10,
  },
  mutualRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  mutualDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#dfe2ea',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  mutualDotSecond: { marginLeft: -12 },
  prompt: {
    fontSize: 13,
    color: colorss.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: 8,
  },
}));
