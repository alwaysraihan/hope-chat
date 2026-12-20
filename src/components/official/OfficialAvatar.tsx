import React from 'react';
import { Image } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';

const OFFICIAL_LOGO = require('../../assets/hopechat-official.png');

/** HopeChat logo tile (rounded square) used for the official account. */
export function OfficialAvatar({ size = 54 }: { size?: number }) {
  const c = useColors();
  return (
    <Image
      source={OFFICIAL_LOGO}
      accessibilityLabel="HopeChat"
      style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: c.primary }}
    />
  );
}

/** Pink verified shield after the name. */
export function OfficialBadge({ size = 15 }: { size?: number }) {
  const c = useColors();
  return <ShieldCheck size={size} color={c.primary} fill={c.primaryTint} style={{ marginLeft: 3 }} />;
}
