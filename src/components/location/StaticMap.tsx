import React, { memo, useEffect } from 'react';
import { Image, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { SPRING, Waves } from '../../ui/motion';
import { useAppTheme } from '../../context/ThemeContext';
import { MAP_ATTRIBUTION, TILE_HEADERS, tileLayout, type LatLng } from '../../services/location/geo';

/** Maps already shown since the app started: their pin has landed, and stays put when the chat scrolls past again. */
const landed = new Set<string>();

function DroppingPin({ id, style }: { id: string; style: object }) {
  const [first] = React.useState(() => !landed.has(id));
  const y = useSharedValue(first ? -46 : 0);
  const o = useSharedValue(first ? 0 : 1);
  useEffect(() => {
    if (!first) return;
    landed.add(id);
    y.value = withDelay(180, withSpring(0, SPRING.pop));
    o.value = withDelay(180, withTiming(1, { duration: 120 }));
  }, [first, id, y, o]);
  const drop = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateY: y.value }] }));
  return <Animated.View style={[style, drop]}><Pin /></Animated.View>;
}

/** Chat preview: a few cached tile images and a pin. No WebView per bubble. */
function StaticMap({ coords, width, height, live, ended }: { coords: LatLng; width: number; height: number; live?: boolean; ended?: boolean }) {
  const { isDark, colors } = useAppTheme();
  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: colors.surface2 }}>
      {tileLayout(coords, 16, width, height).map(tile => (
        <Image key={tile.key} source={{ uri: tile.uri, headers: TILE_HEADERS }} fadeDuration={0} style={{ position: 'absolute', left: tile.left, top: tile.top, width: 192.5, height: 192.5 }} />
      ))}
      {isDark ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.3)' }} /> : null}
      {ended ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: isDark ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.5)' }} /> : null}
      {live ? <View style={{ position: 'absolute', left: width / 2 - 22, top: height / 2 - 22, width: 44, height: 44 }}><Waves size={44} color="#FF4E8C" times={6} /></View> : null}
      <DroppingPin id={live ? 'live' : `${coords.lat},${coords.lng}`} style={{ position: 'absolute', left: width / 2 - 14, top: height / 2 - 34 }} />
      <Text maxFontSizeMultiplier={1} style={{ position: 'absolute', left: 8, bottom: 4, fontSize: 8.5, fontWeight: '500', color: isDark ? '#E4E4E8' : '#4B4F58', textShadowColor: isDark ? '#000' : '#fff', textShadowRadius: 3 }}>{MAP_ATTRIBUTION}</Text>
    </View>
  );
}

/** Pink teardrop; its tip is 34 px below the top edge. */
export function Pin({ style }: { style?: object }) {
  return (
    <View pointerEvents="none" style={[{ width: 28, height: 34, alignItems: 'center' }, style]}>
      <View style={{ width: 28, height: 28, borderRadius: 14, borderBottomLeftRadius: 0, backgroundColor: '#FF4E8C', borderWidth: 3, borderColor: '#fff', transform: [{ rotate: '-45deg' }], alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' }} />
      </View>
    </View>
  );
}

export default memo(StaticMap);
