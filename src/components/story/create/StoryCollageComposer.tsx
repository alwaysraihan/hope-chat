/** Ported from Hopenity CreateStory/StoryCollageComposer: the collage layouts and the single-photo framer. */
import FastImage from '@d11/react-native-fast-image';
import React, { type ComponentRef, forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { StoryIcon } from '../shared/StoryIcon';
import { captureRef } from 'react-native-view-shot';
import { cellAt, type Cell, layoutsFor } from './collageLayouts';
import { fiStyle } from '../shared/fastImageStyle';

export type CollagePhoto = { uri: string; width?: number; height?: number };

const PINK = '#FF4E8C';

type Box = { x: number; y: number; w: number; h: number };

/**
 * One cell of the layout: the photo fills it (cover); drag / pinch inside to choose the crop. Long-press and drag
 * the photo onto another cell to swap them.
 */
const CollageCell = ({ photo, box, index, cells, W, H, onSwap, onDragState, target: isTarget, onTarget }: { photo: CollagePhoto; box: Box; index: number; cells: Cell[]; W: number; H: number; onSwap: (from: number, to: number) => void; onDragState: (i: number | null) => void; target: boolean; onTarget: (i: number | null) => void }) => {
  const iw = photo.width || box.w;
  const ih = photo.height || box.h;
  const base = Math.max(box.w / iw, box.h / ih);
  const dw = iw * base;
  const dh = ih * base;

  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const sc = useSharedValue(1);
  const sx = useSharedValue(0);
  const sy = useSharedValue(0);
  const ss = useSharedValue(1);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const lifted = useSharedValue(0);
  const hover = useSharedValue(-1);

  const clamp = (v: number, s: number, img: number, cell: number) => {
    'worklet';
    const lim = Math.max(0, (img * s - cell) / 2);
    return Math.min(lim, Math.max(-lim, v));
  };

  const crop = Gesture.Pan()
    .onStart(() => {
      sx.value = tx.value;
      sy.value = ty.value;
    })
    .onUpdate((e) => {
      tx.value = clamp(sx.value + e.translationX, sc.value, dw, box.w);
      ty.value = clamp(sy.value + e.translationY, sc.value, dh, box.h);
    });
  const pinch = Gesture.Pinch()
    .onStart(() => {
      ss.value = sc.value;
    })
    .onUpdate((e) => {
      sc.value = Math.min(4, Math.max(1, ss.value * e.scale));
      tx.value = clamp(tx.value, sc.value, dw, box.w);
      ty.value = clamp(ty.value, sc.value, dh, box.h);
    });
  // Hold, then drag the photo onto another cell to swap.
  const move = Gesture.Pan()
    .activateAfterLongPress(280)
    .onStart(() => {
      lifted.value = withTiming(1, { duration: 120 });
      runOnJS(onDragState)(index);
    })
    .onUpdate((e) => {
      dragX.value = e.translationX;
      dragY.value = e.translationY;
      // The photo it would swap with is outlined; tell React only when that changes.
      const over = cellAt(cells, W, H, box.x + box.w / 2 + e.translationX, box.y + box.h / 2 + e.translationY);
      const next = over === index ? -1 : over;
      if (next !== hover.value) {
        hover.value = next;
        runOnJS(onTarget)(next < 0 ? null : next);
      }
    })
    .onEnd((e) => {
      const target = cellAt(cells, W, H, box.x + box.w / 2 + e.translationX, box.y + box.h / 2 + e.translationY);
      if (target >= 0 && target !== index) runOnJS(onSwap)(index, target);
    })
    .onFinalize(() => {
      dragX.value = withTiming(0, { duration: 150 });
      dragY.value = withTiming(0, { duration: 150 });
      lifted.value = withTiming(0, { duration: 150 });
      hover.value = -1;
      runOnJS(onTarget)(null);
      runOnJS(onDragState)(null);
    });
  const gesture = Gesture.Race(move, Gesture.Simultaneous(crop, pinch));

  const imgStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: sc.value }] }));
  const cellStyle = useAnimatedStyle(() => ({
    zIndex: lifted.value > 0 ? 10 : 1,
    opacity: 1 - lifted.value * 0.15,
    transform: [{ translateX: dragX.value }, { translateY: dragY.value }, { scale: 1 - lifted.value * 0.06 }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, overflow: 'hidden', borderRadius: 6, backgroundColor: '#EEF0F3' }, cellStyle]}>
        <Animated.View style={[{ position: 'absolute', left: (box.w - dw) / 2, top: (box.h - dh) / 2, width: dw, height: dh }, imgStyle]}>
          <FastImage source={{ uri: photo.uri }} style={fiStyle(StyleSheet.absoluteFill)} resizeMode={FastImage.resizeMode.cover} />
        </Animated.View>
        {isTarget ? <View pointerEvents="none" style={st.dropTarget} /> : null}
      </Animated.View>
    </GestureDetector>
  );
};

/**
 * One photo in Free mode: a card on the story you can drag, pinch to zoom, twist to rotate; touching it brings it to
 * the front. Starts where FREE_SPOTS puts it.
 */
const FreePhoto = ({ photo, spot, W, H, z, onFront }: { photo: CollagePhoto; spot: { x: number; y: number; w: number; rot: number }; W: number; H: number; z: number; onFront: () => void }) => {
  const [ratio, setRatio] = useState(photo.width && photo.height ? photo.height / photo.width : 0.75);
  const w = spot.w * W;
  const h = Math.min(w * ratio, H * 0.62);
  const cardW = h < w * ratio ? h / ratio : w; // a very tall photo is narrowed so it fits
  const tx = useSharedValue(spot.x * W);
  const ty = useSharedValue(spot.y * H);
  const sc = useSharedValue(1);
  const rot = useSharedValue(spot.rot);
  const sx = useSharedValue(0);
  const sy = useSharedValue(0);
  const ss = useSharedValue(1);
  const sr = useSharedValue(0);

  const pan = Gesture.Pan()
    .averageTouches(true)
    .onBegin(() => {
      runOnJS(onFront)();
    })
    .onStart(() => {
      sx.value = tx.value;
      sy.value = ty.value;
    })
    .onUpdate((e) => {
      tx.value = sx.value + e.translationX;
      ty.value = sy.value + e.translationY;
    });
  const pinch = Gesture.Pinch()
    .onStart(() => {
      ss.value = sc.value;
    })
    .onUpdate((e) => {
      sc.value = Math.min(4, Math.max(0.3, ss.value * e.scale));
    });
  const rotate = Gesture.Rotation()
    .onStart(() => {
      sr.value = rot.value;
    })
    .onUpdate((e) => {
      rot.value = sr.value + e.rotation;
    });
  const gesture = Gesture.Simultaneous(pan, pinch, rotate);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value - cardW / 2 }, { translateY: ty.value - h / 2 }, { rotate: `${rot.value}rad` }, { scale: sc.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: cardW, height: h, zIndex: z, elevation: 4 + z }, st.freeCard, style]}>
        <FastImage
          source={{ uri: photo.uri }}
          style={fiStyle({ flex: 1, borderRadius: 10 })}
          resizeMode={FastImage.resizeMode.cover}
          onLoad={(e) => {
            const { width, height } = e.nativeEvent;
            if (width > 0 && height > 0 && !(photo.width && photo.height)) setRatio(height / width);
          }}
        />
      </Animated.View>
    </GestureDetector>
  );
};

/** Where photos start in Free mode (centre x / y as shares of the story, width share, tilt in radians). */
const FREE_SPOTS: Record<number, Array<{ x: number; y: number; w: number; rot: number }>> = {
  2: [
    { x: 0.42, y: 0.32, w: 0.7, rot: -0.06 },
    { x: 0.58, y: 0.68, w: 0.7, rot: 0.05 },
  ],
  3: [
    { x: 0.36, y: 0.24, w: 0.58, rot: -0.07 },
    { x: 0.64, y: 0.5, w: 0.58, rot: 0.06 },
    { x: 0.38, y: 0.76, w: 0.58, rot: -0.04 },
  ],
  4: [
    { x: 0.3, y: 0.28, w: 0.5, rot: -0.07 },
    { x: 0.7, y: 0.3, w: 0.5, rot: 0.06 },
    { x: 0.32, y: 0.68, w: 0.5, rot: 0.05 },
    { x: 0.69, y: 0.72, w: 0.5, rot: -0.06 },
  ],
};
const freeSpots = (n: number) => {
  if (FREE_SPOTS[n]) return FREE_SPOTS[n];
  // 5 or more: two loose columns down the story.
  return Array.from({ length: n }, (_, i) => ({ x: i % 2 ? 0.68 : 0.32, y: 0.14 + (i * 0.74) / Math.max(1, n - 1), w: 0.46, rot: (i % 2 ? 1 : -1) * (0.04 + (i % 3) * 0.015) }));
};

/** Small drawing of a layout for the picker. */
const LayoutThumb = ({ cells, on, onPress }: { cells: Cell[]; on: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Layout" accessibilityState={{ selected: on }} style={[st.thumb, on && st.thumbOn]}>
    <View style={{ flex: 1 }}>
      {cells.map((c, i) => (
        <View key={i} style={{ position: 'absolute', left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%`, padding: 1.2 }}>
          <View style={{ flex: 1, borderRadius: 2.5, backgroundColor: on ? PINK : '#FFFFFF' }} />
        </View>
      ))}
    </View>
  </Pressable>
);

/** The Free choice in the layout picker. */
const FreeThumb = ({ on, onPress }: { on: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Free: move each photo" accessibilityState={{ selected: on }} style={[st.thumb, on && st.thumbOn, { alignItems: 'center', justifyContent: 'center' }]}>
    <StoryIcon name="move" size={16} color={on ? PINK : '#FFFFFF'} />
  </Pressable>
);

export type StoryCollageHandle = { capture: () => Promise<string> };

/**
 * Facebook-style story layout, drawn right in the story preview: a 9:16 white canvas, each photo fills its cell (drag
 * to crop, pinch to zoom, hold and drag onto another cell to swap), layouts to pick from along the bottom while showLayouts is on. capture()
 * flattens it into ONE 1080x1920 JPEG on the phone.
 */
export const StoryCollageEditor = forwardRef<StoryCollageHandle, { photos: CollagePhoto[]; areaWidth: number; areaHeight: number; showLayouts?: boolean; children?: React.ReactNode }>(({ photos, areaWidth, areaHeight, showLayouts = false, children }, ref) => {
  const canvasRef = useRef<ComponentRef<typeof View>>(null);
  const layouts = useMemo(() => layoutsFor(photos.length), [photos.length]);
  // -1 = Free (the default): every photo is its own card to move / zoom / rotate. 0+ = a grid layout.
  const [layoutIdx, setLayoutIdx] = useState(-1);
  const free = layoutIdx < 0;
  // Free mode: the photo touched last is drawn on top.
  const [stack, setStack] = useState<number[]>(() => photos.map((_, i) => i));
  const spots = useMemo(() => freeSpots(photos.length), [photos.length]);
  const [order, setOrder] = useState<number[]>(() => photos.map((_, i) => i));
  const [dragging, setDragging] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  // The how-to line is shown for a moment, then gets out of the way of the photos.
  const [hint, setHint] = useState(true);
  useEffect(() => {
    setHint(true);
    const timer = setTimeout(() => setHint(false), 3000);
    return () => clearTimeout(timer);
  }, [free]);

  // A story card a little inside the area (not edge to edge), so it reads as one picture, not loose tiles.
  // Room is left underneath for the row of layouts.
  const H = Math.min(areaHeight - 192, ((areaWidth - 24) * 16) / 9);
  const W = (H * 9) / 16;
  const gap = 4;
  const cells = layouts[layoutIdx]?.cells ?? [];
  const innerW = W - gap;
  const innerH = H - gap;
  const boxes: Box[] = cells.map((c) => ({ x: c.x * innerW + gap / 2, y: c.y * innerH + gap / 2, w: c.w * innerW - gap, h: c.h * innerH - gap }));

  useImperativeHandle(ref, () => ({
    capture: () =>
      free
        ? captureRef(canvasRef, { format: 'jpg', quality: 0.92, width: 1080, height: Math.round((1080 * areaHeight) / Math.max(1, areaWidth)), result: 'tmpfile' })
        : captureRef(canvasRef, { format: 'jpg', quality: 0.92, width: 1080, height: 1920, result: 'tmpfile' }),
  }));

  const swap = (a: number, b: number) =>
    setOrder((o) => {
      const n = [...o];
      [n[a], n[b]] = [n[b], n[a]];
      return n;
    });

  const picker =
    showLayouts && layouts.length > 0 ? (
      <View style={st.layoutRow} testID="collage-layouts">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.layoutScroll}>
          <FreeThumb on={free} onPress={() => setLayoutIdx(-1)} />
          {layouts.map((l, i) => (
            <LayoutThumb key={l.id} cells={l.cells} on={i === layoutIdx} onPress={() => setLayoutIdx(i)} />
          ))}
        </ScrollView>
      </View>
    ) : null;

  if (free) {
    const front = (i: number) => setStack((st0) => (st0[st0.length - 1] === i ? st0 : [...st0.filter((x) => x !== i), i]));
    return (
      <View style={{ width: areaWidth, height: areaHeight, backgroundColor: '#000000' }}>
        {/* Edge to edge, like one photo: a soft blurred backdrop and the photos as cards on it. */}
        <View ref={canvasRef} collapsable={false} style={{ width: areaWidth, height: areaHeight, overflow: 'hidden', backgroundColor: '#111111' }}>
          {photos[0] ? <Image source={{ uri: photos[0].uri }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={30} /> : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.3)' }]} />
          {photos.map((p, i) => (
            <FreePhoto key={`${p.uri}-${i}`} photo={p} spot={spots[i] ?? spots[0]} W={areaWidth} H={areaHeight} z={stack.indexOf(i) + 1} onFront={() => front(i)} />
          ))}
          {/* Stickers and text sit above every photo (cards use zIndex up to the number of photos). */}
          <View style={[StyleSheet.absoluteFill, { zIndex: photos.length + 2, elevation: photos.length + 8 }]} pointerEvents="box-none">
            {children}
          </View>
        </View>
        {picker}
        {hint ? (
          <View pointerEvents="none" style={[st.hintPill, !showLayouts && st.hintLow]}>
            <Text style={st.hintText}>Drag, pinch or twist each photo</Text>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={{ width: areaWidth, height: areaHeight, alignItems: 'center', paddingTop: 64, backgroundColor: '#0B0B0F' }}>
      <View style={st.card}>
      <View style={{ width: W, height: H, borderRadius: 18, overflow: 'hidden' }}>
      <View ref={canvasRef} collapsable={false} style={{ width: W, height: H, backgroundColor: '#FFFFFF' }}>
        <View style={{ position: 'absolute', left: gap / 2, top: gap / 2, width: innerW, height: innerH }}>
          {boxes.map((b, i) => (
            <CollageCell
              key={`${layouts[layoutIdx]?.id}-${i}-${order[i]}`}
              photo={photos[order[i]]}
              box={b}
              index={i}
              cells={cells}
              W={innerW}
              H={innerH}
              onSwap={swap}
              onDragState={setDragging}
              target={dropAt === i}
              onTarget={setDropAt}
            />
          ))}
        </View>
        {children}
      </View>
      </View>
      </View>
      {picker}
      {hint || dragging != null ? (
        <View pointerEvents="none" style={[st.hintPill, !showLayouts && st.hintLow]}>
          <Text style={st.hintText}>
            {dragging != null ? 'Drop on another photo to swap' : 'Hold and drag to swap, pinch to zoom'}
          </Text>
        </View>
      ) : null}
    </View>
  );
});
StoryCollageEditor.displayName = 'StoryCollageEditor';

const st = StyleSheet.create({
  dropTarget: { ...StyleSheet.absoluteFill, borderWidth: 3, borderColor: PINK, borderRadius: 6 },
  card: { borderRadius: 18, backgroundColor: '#FFFFFF' },
  thumb: { width: 40, height: 66, borderRadius: 10, padding: 4, backgroundColor: 'rgba(255,255,255,0.18)' },
  thumbOn: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: PINK },
  layoutRow: { position: 'absolute', left: 0, right: 0, bottom: 12 },
  layoutScroll: { paddingHorizontal: 14, paddingVertical: 3, gap: 8 },
  hintPill: { position: 'absolute', bottom: 92, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7 },
  hintLow: { bottom: 14 },
  hintText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  freeCard: { borderRadius: 12, borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
});

/**
 * One photo in a story, edge to edge: starts fully visible (fit) on a blurred copy of itself; drag to move it, pinch to
 * zoom (0.5x to 5x), double-tap to put it back. capture() saves exactly what is framed, 1080 pixels wide.
 */
export const StorySinglePhotoEditor = forwardRef<StoryCollageHandle, { uri: string; areaWidth: number; areaHeight: number; children?: React.ReactNode }>(({ uri, areaWidth, areaHeight, children }, ref) => {
  const canvasRef = useRef<ComponentRef<typeof View>>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  // Edge to edge: the frame is the whole preview area (no black side bars).
  const W = areaWidth;
  const H = areaHeight;

  // Fit the whole photo inside the 9:16 frame.
  const fit = natural ? Math.min(W / natural.w, H / natural.h) : 1;
  const dw = natural ? natural.w * fit : W;
  const dh = natural ? natural.h * fit : H;

  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const sc = useSharedValue(1);
  const sx = useSharedValue(0);
  const sy = useSharedValue(0);
  const ss = useSharedValue(1);

  // A new photo (or an edited one) starts centred again.
  React.useEffect(() => {
    tx.value = 0;
    ty.value = 0;
    sc.value = 1;
  }, [uri, tx, ty, sc]);

  const pan = Gesture.Pan()
    .averageTouches(true)
    .onStart(() => {
      sx.value = tx.value;
      sy.value = ty.value;
    })
    .onUpdate((e) => {
      tx.value = sx.value + e.translationX;
      ty.value = sy.value + e.translationY;
    });
  const pinch = Gesture.Pinch()
    .onStart(() => {
      ss.value = sc.value;
    })
    .onUpdate((e) => {
      sc.value = Math.min(5, Math.max(0.5, ss.value * e.scale));
    });
  const reset = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      tx.value = withTiming(0);
      ty.value = withTiming(0);
      sc.value = withTiming(1);
    });
  const gesture = Gesture.Simultaneous(pan, pinch, reset);
  const imgStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: sc.value }] }));

  useImperativeHandle(ref, () => ({
    // 1080 wide, the preview's own shape (a phone-shaped story, about 9:19.5 on modern phones).
    capture: () => captureRef(canvasRef, { format: 'jpg', quality: 0.92, width: 1080, height: Math.round((1080 * H) / Math.max(1, W)), result: 'tmpfile' }),
  }));

  return (
    <View style={{ width: areaWidth, height: areaHeight, backgroundColor: '#000000' }}>
      <View ref={canvasRef} collapsable={false} style={{ width: W, height: H, overflow: 'hidden', backgroundColor: '#111111' }}>
      <GestureDetector gesture={gesture}>
        <View style={StyleSheet.absoluteFill} collapsable={false}>
          {/* Soft background: the same photo, blurred and darkened, behind the moved / zoomed one. */}
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={28} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.25)' }]} />
          <Animated.View style={[{ position: 'absolute', left: (W - dw) / 2, top: (H - dh) / 2, width: dw, height: dh }, imgStyle]}>
            <FastImage
              source={{ uri }}
              style={fiStyle(StyleSheet.absoluteFill)}
              resizeMode={FastImage.resizeMode.contain}
              onLoad={(e) => {
                const { width, height } = e.nativeEvent;
                if (width > 0 && height > 0) setNatural({ w: width, h: height });
              }}
            />
          </Animated.View>
        </View>
      </GestureDetector>
        {children}
      </View>
    </View>
  );
});
StorySinglePhotoEditor.displayName = 'StorySinglePhotoEditor';
