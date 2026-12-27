import React, { useCallback, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import { SvgAst, parse, type JsxAST } from 'react-native-svg';
import Animated from 'react-native-reanimated';
import EmojiGlyph from '../emoji/EmojiGlyph';
import { useMotion } from '../emoji/EmojiAlive';
import { ROUND, type Motion } from '../emoji/motions';
import { parseSticker, type HopePose, type StickerLook } from '../../services/v2/stickerWire';
import { haptic } from '../../ui/haptics';
import { hopeSvg } from './art';
import { STICKER_PICTURES } from './pictures';

const parsed = new Map<HopePose, JsxAST | null>();
const hopeAst = (pose: HopePose) => {
  if (!parsed.has(pose)) parsed.set(pose, parse(hopeSvg(pose)));
  return parsed.get(pose)!;
};

const Drawing = React.memo(({ text, look, size }: { text: string; look: StickerLook | null; size: number }) => {
  if (look?.picture && STICKER_PICTURES[look.picture]) return <Image source={STICKER_PICTURES[look.picture]} fadeDuration={0} resizeMode="contain" style={{ width: size, height: size }} />;
  if (look?.url) return <FastImage source={{ uri: look.url, cache: FastImage.cacheControl.immutable }} resizeMode={FastImage.resizeMode.contain} style={{ width: size, height: size } as never} />;
  // A plain emoji from a pack on the server.
  if (!look) return <EmojiGlyph emoji={text} size={size * 0.7} />;
  const picture = look.pose || look.emoji;
  // Words with no picture have the whole sticker to themselves.
  const type = size * (picture ? 0.135 : 0.24);
  return (
    <>
      {look.pose ? <SvgAst ast={hopeAst(look.pose)} override={{ width: size, height: size * 0.833 }} /> : null}
      {look.emoji ? <EmojiGlyph emoji={look.emoji} size={size * 0.58} style={{ marginTop: size * 0.06 }} /> : null}
      <View style={[styles.label, { backgroundColor: look.color, maxWidth: size, paddingHorizontal: size * 0.08, borderRadius: size * 0.14, borderWidth: Math.max(1.5, size * 0.02) }, picture ? { marginTop: -size * 0.1 } : null]}>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[styles.word, { fontSize: type, lineHeight: type * 1.6 }]}>{look.word}</Text>
      </View>
    </>
  );
});

type Props = { text: string; size: number; /** Moves when it appears. */ animate?: boolean; /** A tap plays it again (in a chat). */ touch?: boolean; delay?: number };

/** One sticker. Its movement says what the picture says, a few rounds and then rest; never with Reduce Motion on. */
function StickerView({ text, size, animate = false, touch = false, delay = 0 }: Props) {
  const look = parseSticker(text);
  const none = look?.motion === 'none';
  const kind = (none ? 'breathe' : look?.motion ?? 'swing') as Motion;
  const [run, setRun] = useState(animate && !none ? 1 : 0);
  const moving = useMotion(kind, size * 0.8, run, Math.max(1, Math.round(2800 / ROUND[kind])), run === 1 ? 200 + delay : 0);
  const down = useRef({ x: 0, y: 0, at: 0 });
  const start = useCallback((e: GestureResponderEvent) => { down.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now() }; }, []);
  const end = useCallback((e: GestureResponderEvent) => {
    const d = down.current;
    if (Date.now() - d.at > 280 || Math.hypot(e.nativeEvent.pageX - d.x, e.nativeEvent.pageY - d.y) > 10) return;
    haptic('light');
    setRun(n => n + 1);
  }, []);
  return (
    <View {...(touch ? { onTouchStart: start, onTouchEnd: end } : { pointerEvents: 'none' as const })}>
      <Animated.View style={[styles.box, { width: size, height: size }, moving]}>
        <Drawing text={text} look={look} size={size} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  label: { borderColor: '#FFFFFF', alignItems: 'center' },
  word: { color: '#FFFFFF', fontWeight: '800', textAlign: 'center', includeFontPadding: false },
});

export default React.memo(StickerView);
