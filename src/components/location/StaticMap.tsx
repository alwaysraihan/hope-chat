import React, { memo } from 'react';
import { Image, Text, View } from 'react-native';
import { useAppTheme } from '../../context/ThemeContext';
import { MAP_ATTRIBUTION, TILE_HEADERS, tileLayout, type LatLng } from '../../services/location/geo';

/** Chat preview: a few cached tile images and a pin. No WebView per bubble. */
function StaticMap({ coords, width, height }: { coords: LatLng; width: number; height: number }) {
  const { isDark, colors } = useAppTheme();
  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: colors.surface2 }}>
      {tileLayout(coords, 16, width, height).map(tile => (
        <Image key={tile.key} source={{ uri: tile.uri, headers: TILE_HEADERS }} fadeDuration={0} style={{ position: 'absolute', left: tile.left, top: tile.top, width: 192.5, height: 192.5 }} />
      ))}
      {isDark ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.3)' }} /> : null}
      <Pin style={{ position: 'absolute', left: width / 2 - 14, top: height / 2 - 34 }} />
      <Text style={{ position: 'absolute', right: 0, bottom: 0, fontSize: 9, paddingHorizontal: 4, color: '#333', backgroundColor: 'rgba(255,255,255,0.75)' }}>{MAP_ATTRIBUTION}</Text>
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
