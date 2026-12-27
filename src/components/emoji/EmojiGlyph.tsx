import React from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgAst, parse, type JsxAST } from 'react-native-svg';
import { emojiSvg } from './art';
import { emojiPicture } from './EmojiText';

const parsed = new Map<string, JsxAST | null>();
function picture(emoji: string): JsxAST | null {
  let ast = parsed.get(emoji);
  if (ast === undefined) {
    const xml = emojiSvg(emoji);
    ast = xml ? parse(xml) : null;
    parsed.set(emoji, ast);
  }
  return ast;
}

type Props = { emoji: string; size: number; style?: StyleProp<ViewStyle> };

/** One emoji in HopeChat's own drawing, or the phone's when there is none. The button or bubble around it carries the label. */
function EmojiGlyph({ emoji, size, style }: Props) {
  // The phone's emoji are wider than their font size, so both kinds fill the same box.
  const box = Math.round(size * 1.16);
  // Small ones are ready-made pictures: a page of them opens at once. Large ones are drawn, so they stay sharp.
  const small = box <= 40 ? emojiPicture(emoji) : undefined;
  const ast = small ? null : picture(emoji);
  return (
    <View style={[styles.box, { width: box, height: box }, style]} pointerEvents="none">
      {small ? <Image source={small} fadeDuration={0} style={{ width: box, height: box }} /> : ast ? (
        <SvgAst ast={ast} override={{ width: box, height: box }} />
      ) : (
        <Text allowFontScaling={false} style={{ fontSize: size, lineHeight: Math.round(size * 1.3), width: size * 1.6, textAlign: 'center' }}>{emoji}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center' } });

export default React.memo(EmojiGlyph);
