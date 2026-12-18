import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import { Avatar } from '../../ui';

type Props = {
  name: string;
  avatarUrl?: string | null;
  /** Status or timer line under the name. */
  status?: string;
  /** Extra content below the status (pill, explanation). */
  children?: React.ReactNode;
  /** Replaces the single avatar (group calls). */
  avatarSlot?: React.ReactNode;
};

/** Avatar with halo, big name, status line: the top block of every call state. */
const CallHeader: React.FC<Props> = ({ name, avatarUrl, status, children, avatarSlot }) => (
  <View style={styles.wrap}>
    {avatarSlot ?? (
      <View style={styles.ring} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {avatarUrl ? <FastImage source={{ uri: avatarUrl }} style={styles.avatar} /> : <Avatar name={name} size={120} />}
      </View>
    )}
    <Text style={styles.name} accessibilityRole="header" numberOfLines={2}>
      {name}
    </Text>
    {status ? (
      <Text style={styles.status} accessibilityLiveRegion="polite">
        {status}
      </Text>
    ) : null}
    {children}
  </View>
);

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', marginTop: 40 },
  ring: { borderRadius: 80, padding: 10, backgroundColor: 'rgba(255,255,255,0.1)' },
  avatar: { width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(255,255,255,0.25)' },
  name: { color: '#fff', fontSize: 32, fontWeight: '800', letterSpacing: -0.6, marginTop: 28, textAlign: 'center' },
  status: {
    color: 'rgba(255,255,255,0.85)',
    marginTop: 4,
    fontSize: 17,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    paddingHorizontal: 20,
  },
});
export default CallHeader;
