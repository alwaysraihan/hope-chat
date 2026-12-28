import React from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { emojiPicture } from './EmojiText';

type Props = { emoji: string; size: number; style?: StyleProp<ViewStyle> };

/** One emoji as HopeChat's picture, or the phone's own when there is none. The button or bubble around it carries the label. */
function EmojiGlyph({ emoji, size, style }: Props) {
  // The phone's emoji are wider than their font size, so both kinds fill the same box.
  const box = Math.round(size * 1.16);
  const src = emojiPicture(emoji, box > 36);
  return (
    <View style={[styles.box, { width: box, height: box }, style]} pointerEvents="none">
      {src ? <Image source={src} fadeDuration={0} style={{ width: box, height: box }} /> : (
        <Text allowFontScaling={false} style={{ fontSize: size, lineHeight: Math.round(size * 1.3), width: size * 1.6, textAlign: 'center' }}>{emoji}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center' } });

export default React.memo(EmojiGlyph);
