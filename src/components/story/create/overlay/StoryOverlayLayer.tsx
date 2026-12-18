/**
 * Ported from Hopenity CreateStory/overlay/StoryOverlayLayer: stickers, text and drawing on a story. Hopenity's
 * Feels-only animation props (OverlayAnimation / overlayAnim) are left out: stories never pass them.
 */
import FastImage from '@d11/react-native-fast-image';
import React, { memo, useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { StoryIcon } from '../../shared/StoryIcon';
import type { Overlay, OverlayTransform, StoryOverlays } from './useStoryOverlays';
import { fiStyle } from '../../shared/fastImageStyle';

/** How a piece looks, shared with the sticker sheet so what is picked is what lands on the story. */
export const OverlayArt = memo(({ item, size = 130 }: { item: Overlay; size?: number }) => {
  if (item.kind === 'image') {
    return (
      <FastImage
        source={{ uri: item.uri }}
        style={fiStyle({ width: size, height: size })}
        resizeMode={FastImage.resizeMode.contain}
      />
    );
  }
  if (item.kind === 'word') {
    const fontSize = size * 0.21;
    return (
      <View style={[styles.word, { borderRadius: size * 0.13, paddingHorizontal: size * 0.11 }]}>
        <Text style={{ color: item.color, fontSize, lineHeight: fontSize * 1.45, fontWeight: '800' }}>
          {item.text}
        </Text>
      </View>
    );
  }
  const onBox = item.color === '#FFFFFF' ? '#0E0F14' : '#FFFFFF';
  return (
    <View style={[styles.textWrap, item.boxed && [styles.textBox, { backgroundColor: item.color }]]}>
      <Text
        style={[styles.text, { color: item.boxed ? onBox : item.color }, !item.boxed && styles.textShadow]}
      >
        {item.text}
      </Text>
    </View>
  );
});
OverlayArt.displayName = 'OverlayArt';

type PieceProps = {
  item: Overlay;
  initial?: OverlayTransform;
  binLine: number;
  dragging: SharedValue<number>;
  overBin: SharedValue<number>;
  onKeep: (id: string, t: OverlayTransform) => void;
  onRemove: (id: string) => void;
  onFront: (id: string) => void;
  onTap: (item: Overlay) => void;
  /** Out of its time on the video: invisible and untouchable, but still mounted so its place is kept. */
  hidden?: boolean;
};

/** One sticker or line of text: drag, pinch and twist it; drop it on the bin to remove it. */
const Piece = memo(
  ({ item, initial, binLine, dragging, overBin, onKeep, onRemove, onFront, onTap, hidden }: PieceProps) => {
    const x = useSharedValue(initial?.x ?? 0);
    const y = useSharedValue(initial?.y ?? 0);
    const scale = useSharedValue(initial?.scale ?? 1);
    const rotation = useSharedValue(initial?.rotation ?? 0);
    const startX = useSharedValue(0);
    const startY = useSharedValue(0);
    const startScale = useSharedValue(1);
    const startRotation = useSharedValue(0);

    const gesture = useMemo(() => {
      const keep = () => {
        'worklet';
        runOnJS(onKeep)(item.id, { x: x.value, y: y.value, scale: scale.value, rotation: rotation.value });
      };
      const pan = Gesture.Pan()
        .averageTouches(true)
        .onStart(() => {
          startX.value = x.value;
          startY.value = y.value;
          dragging.value = 1;
          runOnJS(onFront)(item.id);
        })
        .onUpdate((e) => {
          x.value = startX.value + e.translationX;
          y.value = startY.value + e.translationY;
          overBin.value = e.absoluteY > binLine ? 1 : 0;
        })
        .onEnd(() => {
          if (overBin.value) runOnJS(onRemove)(item.id);
          else keep();
        })
        .onFinalize(() => {
          dragging.value = 0;
          overBin.value = 0;
        });
      const pinch = Gesture.Pinch()
        .onStart(() => {
          startScale.value = scale.value;
        })
        .onUpdate((e) => {
          scale.value = Math.min(6, Math.max(0.35, startScale.value * e.scale));
        })
        .onEnd(keep);
      const twist = Gesture.Rotation()
        .onStart(() => {
          startRotation.value = rotation.value;
        })
        .onUpdate((e) => {
          rotation.value = startRotation.value + e.rotation;
        })
        .onEnd(keep);
      const tap = Gesture.Tap().onEnd(() => {
        runOnJS(onTap)(item);
      });
      return Gesture.Race(tap, Gesture.Simultaneous(pan, pinch, twist));
    }, [item, binLine, onKeep, onRemove, onFront, onTap]);

    const style = useAnimatedStyle(() => ({
      opacity: dragging.value && overBin.value ? 0.45 : 1,
      transform: [
        { translateX: x.value },
        { translateY: y.value },
        { scale: scale.value },
        { rotate: `${rotation.value}rad` },
      ],
    }));

    const moveStyle = useAnimatedStyle(() => ({ opacity: hidden ? 0 : 1 }));

    return (
      <Animated.View style={[styles.centre, moveStyle]} pointerEvents={hidden ? 'none' : 'box-none'}>
        <GestureDetector gesture={gesture}>
          <Animated.View style={[styles.hit, style]}>
            <OverlayArt item={item} />
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    );
  }
);
Piece.displayName = 'Piece';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Finger drawing. The line being drawn is updated on the UI thread; it joins the list when the finger lifts. */
const DrawPad = ({
  color,
  width,
  count,
  onStroke,
}: {
  color: string;
  width: number;
  /** Lines drawn so far. */
  count: number;
  onStroke: (d: string) => void;
}) => {
  const d = useSharedValue('');
  // The live line stays until its saved copy is on screen (and goes when it is undone).
  useEffect(() => {
    d.value = '';
  }, [count, d]);
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin((e) => {
          d.value = `M${e.x.toFixed(1)} ${e.y.toFixed(1)}`;
        })
        .onUpdate((e) => {
          d.value = `${d.value} L${e.x.toFixed(1)} ${e.y.toFixed(1)}`;
        })
        .onFinalize(() => {
          if (d.value.includes('L')) runOnJS(onStroke)(d.value);
          else d.value = '';
        }),
    [onStroke, d]
  );
  const animatedProps = useAnimatedProps(() => ({ d: d.value || 'M0 0' }));
  return (
    <GestureDetector gesture={gesture}>
      <View style={StyleSheet.absoluteFill} collapsable={false}>
        <Svg style={StyleSheet.absoluteFill}>
          <AnimatedPath
            animatedProps={animatedProps}
            stroke={color}
            strokeWidth={width}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      </View>
    </GestureDetector>
  );
};

/** Drawn inside the story canvas, so it is part of the picture that gets posted. */
export const StoryOverlayLayer = ({
  overlays,
  binLine,
  drawing,
  onTap,
  hiddenIds,
}: {
  overlays: StoryOverlays;
  /** Screen height below which a dragged piece is over the bin. */
  binLine: number;
  /** Set while the draw tool is on. */
  drawing: { color: string; width: number } | null;
  onTap: (item: Overlay) => void;
  /** Pieces not on screen at the moment (Feels shows each only during its bar on the timeline). */
  hiddenIds?: Set<string>;
}) => {
  const { items, strokes, transforms, dragging, overBin, keepTransform, remove, toFront, addStroke } = overlays;
  const onStroke = useMemo(
    () => (d: string) => {
      if (drawing) addStroke({ d, color: drawing.color, width: drawing.width });
    },
    [drawing, addStroke]
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {strokes.length ? (
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          {strokes.map((s) => (
            <Path
              key={s.id}
              d={s.d}
              stroke={s.color}
              strokeWidth={s.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        </Svg>
      ) : null}
      {items.map((item) => (
        <Piece
          key={item.id}
          item={item}
          initial={transforms.current.get(item.id)}
          binLine={binLine}
          dragging={dragging}
          overBin={overBin}
          onKeep={keepTransform}
          onRemove={remove}
          onFront={toFront}
          onTap={onTap}
          hidden={hiddenIds?.has(item.id)}
        />
      ))}
      {drawing ? (
        <DrawPad color={drawing.color} width={drawing.width} count={strokes.length} onStroke={onStroke} />
      ) : null}
    </View>
  );
};

/** The bin, shown only while something is being dragged. Sits outside the canvas so it is never posted. */
export const OverlayBin = ({ overlays }: { overlays: StoryOverlays }) => {
  const { dragging, overBin } = overlays;
  const style = useAnimatedStyle(() => ({
    opacity: withTiming(dragging.value, { duration: 120 }),
    transform: [{ scale: withTiming(overBin.value ? 1.25 : 1, { duration: 120 }) }],
  }));
  return (
    <Animated.View style={[styles.bin, style]} pointerEvents="none">
      <StoryIcon name="trash" size={24} color="#FFFFFF" />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  // Padding makes a small piece easy to grab with two fingers.
  hit: { padding: 12 },
  word: {
    paddingVertical: 4,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    transform: [{ rotate: '-4deg' }],
  },
  textWrap: { maxWidth: 300 },
  textBox: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 },
  text: { fontSize: 28, lineHeight: 38, fontWeight: '800', textAlign: 'center' },
  textShadow: { textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  bin: {
    position: 'absolute',
    bottom: 20,
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
