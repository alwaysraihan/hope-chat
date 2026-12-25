import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgAst, parse, type JsxAST } from 'react-native-svg';
import { emojiSvg } from './art';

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
  const ast = picture(emoji);
  // The phone's emoji are wider than their font size, so both kinds fill the same box.
  const box = Math.round(size * 1.16);
  return (
    <View style={[styles.box, { width: box, height: box }, style]} pointerEvents="none">
      {ast ? (
        <SvgAst ast={ast} override={{ width: box, height: box }} />
      ) : (
        <Text allowFontScaling={false} style={{ fontSize: size, lineHeight: Math.round(size * 1.3), width: size * 1.6, textAlign: 'center' }}>{emoji}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center' } });

export default React.memo(EmojiGlyph);
