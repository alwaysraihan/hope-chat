/** A photo or video still in a chat, whether its link is an ordinary one or an end-to-end encrypted file. */
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import Video from 'react-native-video';
import { RotateCw } from 'lucide-react-native';

import { useColors } from '../../context/ThemeContext';
import { useMediaSource, type MediaSource } from '../../services/e2ee/encryptedMedia';

export const MediaState: React.FC<{ source: MediaSource; style: any; compact?: boolean }> = ({ source, style, compact }) => {
  const c = useColors();
  if (compact) return <View style={[style, { backgroundColor: c.surface2 }]} />;
  if (source.status === 'loading') {
    return (
      <View style={[style, s.center, { backgroundColor: c.surface2 }]} accessibilityLabel="Loading">
        <ActivityIndicator color={c.primary} />
      </View>
    );
  }
  return (
    <Pressable
      onPress={source.retry}
      style={[style, s.center, { backgroundColor: c.surface2 }]}
      accessibilityRole="button"
      accessibilityLabel="Couldn't open. Try again"
    >
      <RotateCw size={22} color={c.textSecondary} />
      <Text style={[s.text, { color: c.textSecondary }]}>Couldn't open. Tap to try again.</Text>
    </Pressable>
  );
};

export const ChatPhoto: React.FC<{ link: string; style: any; /** A small thumbnail: a plain tile while it opens, no words. */ compact?: boolean }> = ({ link, style, compact }) => {
  const m = useMediaSource(link);
  return m.status === 'ready' ? (
    <FastImage source={{ uri: m.uri }} style={style} resizeMode={FastImage.resizeMode.cover} />
  ) : (
    <MediaState source={m} style={style} compact={compact} />
  );
};

export const ChatVideoStill: React.FC<{ link: string; style: StyleProp<ViewStyle> }> = ({ link, style }) => {
  const m = useMediaSource(link);
  return m.status === 'ready' ? <Video source={{ uri: m.uri }} style={style} paused resizeMode="cover" /> : <MediaState source={m} style={style} />;
};

const s = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  text: { fontSize: 12.5, textAlign: 'center', paddingHorizontal: 12 },
});
