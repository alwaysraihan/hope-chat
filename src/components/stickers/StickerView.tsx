import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SvgAst, parse, type JsxAST } from 'react-native-svg';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import EmojiGlyph from '../emoji/EmojiGlyph';
import { parseSticker, type HopePose } from '../../services/v2/stickerWire';
import { hopeSvg } from './art';

const parsed = new Map<HopePose, JsxAST | null>();
const hopeAst = (pose: HopePose) => {
  if (!parsed.has(pose)) parsed.set(pose, parse(hopeSvg(pose)));
  return parsed.get(pose)!;
};

const Drawing = React.memo(({ text, size, icon }: { text: string; size: number; icon: boolean }) => {
  const look = parseSticker(text);
  // A plain emoji from a pack on the server.
  if (!look) return <EmojiGlyph emoji={text} size={size * 0.7} />;
  const picture = look.pose || look.emoji;
  // Words with no picture have the whole sticker to themselves.
  const type = size * (picture ? 0.135 : 0.24);
  return (
    <>
      {look.pose ? <SvgAst ast={hopeAst(look.pose)} override={{ width: size, height: size * 0.833 }} /> : null}
      {look.emoji ? <EmojiGlyph emoji={look.emoji} size={size * (icon ? 0.72 : 0.58)} style={{ marginTop: size * 0.06 }} /> : null}
      {icon && picture ? null : <View style={[styles.label, { backgroundColor: look.color, maxWidth: size, paddingHorizontal: size * 0.08, borderRadius: size * 0.14, borderWidth: Math.max(1.5, size * 0.02), transform: [{ rotate: look.pose ? '0deg' : '-4deg' }] }, picture ? { marginTop: -size * 0.1 } : null]}>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.word, { fontSize: type, lineHeight: type * 1.6 }]}>{look.word}</Text>
      </View>}
    </>
  );
});

/** One sticker. `icon` is the picture alone, for a pack's tab. With `animate` it bobs gently, unless Reduce Motion is on. */
function StickerView({ text, size, animate = false, icon = false }: { text: string; size: number; animate?: boolean; icon?: boolean }) {
  const on = !useReducedMotion() && animate;
  const y = useSharedValue(0);
  useEffect(() => {
    if (on) y.value = withRepeat(withSequence(withTiming(-size * 0.04, { duration: 800, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 800, easing: Easing.inOut(Easing.quad) })), -1);
    else y.value = 0;
    return () => cancelAnimation(y);
  }, [on, size, y]);
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.box, { width: size, height: size }, bob]}>
      <Drawing text={text} size={size} icon={icon} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  label: { borderColor: '#FFFFFF', alignItems: 'center' },
  word: { color: '#FFFFFF', fontWeight: '800', textAlign: 'center', includeFontPadding: false },
});

export default React.memo(StickerView);
