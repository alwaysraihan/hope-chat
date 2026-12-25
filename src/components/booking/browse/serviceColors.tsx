import React from 'react';
import { Gift, Phone } from 'lucide-react-native';

/** The two things you can book, each with one colour everywhere on the Book tab. */
export type Service = 'call' | 'wish';

/** `tint` is solid (not see-through), so it can also ring the small photos on a tile. */
export function serviceColors(service: Service, isDark: boolean): { solid: string; tint: string } {
  return service === 'call'
    ? { solid: '#FF4E8C', tint: isDark ? '#2E1620' : '#FFEAF1' }
    : { solid: '#7C5CFF', tint: isDark ? '#1E1A35' : '#EFEBFF' };
}

/** A phone, not a camera: the expert may call by audio or video. */
export function ServiceIcon({ service, size }: { service: Service; size: number }) {
  return service === 'call'
    ? <Phone size={size} color="#fff" fill="#fff" strokeWidth={1.5} />
    : <Gift size={size} color="#fff" strokeWidth={2.3} />;
}
