import React from 'react';
import { Image } from 'react-native';
import { useColors } from '../../context/ThemeContext';
import VerifiedBadge from '../VerifiedBadge';

const OFFICIAL_LOGO = require('../../assets/hopechat-official.png');

/** The HopeChat logo as a round profile picture, like every other row. */
export function OfficialAvatar({ size = 54 }: { size?: number }) {
  const c = useColors();
  return (
    <Image
      source={OFFICIAL_LOGO}
      accessibilityLabel="HopeChat"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.primary }}
    />
  );
}

/** The same verification badge every verified account carries. */
export function OfficialBadge({ size = 15 }: { size?: number }) {
  return <VerifiedBadge size={size} />;
}
