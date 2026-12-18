import type { FastImageProps } from '@d11/react-native-fast-image';
import type { ImageStyle, StyleProp, ViewStyle } from 'react-native';

/**
 * FastImage types its own ImageStyle on top of RN's FlexStyle, which no longer resolves under RN 0.89's generated
 * types, so layout keys (width, flex, position…) are rejected although they work at runtime. This passes an ordinary
 * RN style through unchanged.
 */
export const fiStyle = (style: StyleProp<ViewStyle | ImageStyle>): FastImageProps['style'] =>
  style as unknown as FastImageProps['style'];
