import React, { useRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const WIDTH = 108;
const HEIGHT = 160;
const MARGIN = 12;
/** Room kept for the controls bar, so the preview can't cover the buttons. */
const BOTTOM_RESERVE = 110;

type Props = { top: number; onPress: () => void; label?: string; children: React.ReactNode };

/** Picture-in-picture preview: tap to swap, drag to move, snaps to a side. */
const DraggablePip: React.FC<Props> = ({ top, onPress, label = 'Swap main and picture-in-picture video', children }) => {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const position = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const offset = useRef({ x: 0, y: 0 });
  // Offsets are measured from the top-right starting corner.
  const bounds = useRef({ minX: 0, maxY: 0 });
  bounds.current = {
    minX: -(window.width - WIDTH - MARGIN * 2),
    maxY: Math.max(0, window.height - insets.top - insets.bottom - top - HEIGHT - BOTTOM_RESERVE),
  };

  const release = (dx: number, dy: number) => {
    const { minX, maxY } = bounds.current;
    const x = offset.current.x + dx < minX / 2 ? minX : 0;
    const y = Math.min(maxY, Math.max(0, offset.current.y + dy));
    offset.current = { x, y };
    Animated.spring(position, { toValue: { x, y }, useNativeDriver: false, bounciness: 0 }).start();
  };

  const pan = useRef(
    PanResponder.create({
      // Capture only a real drag, so a tap still reaches the Pressable.
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
      onPanResponderMove: (_e, g) =>
        position.setValue({ x: offset.current.x + g.dx, y: offset.current.y + g.dy }),
      onPanResponderRelease: (_e, g) => release(g.dx, g.dy),
      onPanResponderTerminate: (_e, g) => release(g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  return (
    <Animated.View
      {...pan.panHandlers}
      style={[styles.wrap, { top, transform: position.getTranslateTransform() }]}
      collapsable={false}
    >
      <Pressable
        style={styles.fill}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <View style={styles.fill} pointerEvents="none">
          {children}
        </View>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: MARGIN,
    width: WIDTH,
    height: HEIGHT,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#000',
    zIndex: 20,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  fill: { flex: 1 },
});

export default DraggablePip;
