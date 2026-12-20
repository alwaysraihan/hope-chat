import React from 'react';
import type { LucideIcon } from 'lucide-react-native';

/** Row icon + tile colour pair for the UI kit's <Row icon iconBg>. */
export function tile(Icon: LucideIcon, bg: string) {
  return { icon: <Icon size={18} color="#fff" />, iconBg: bg };
}
