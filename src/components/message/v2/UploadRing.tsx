import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { X } from 'lucide-react-native';
import { cancelUpload, useUploadPercent } from '../../../services/v2/uploadProgress';

const SIZE = 56;
const STROKE = 4;
const R = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * R;

/** Circular progress over an uploading photo or video; tap to cancel. */
export default function UploadRing({ messageId }: { messageId: string }) {
  const percent = useUploadPercent(messageId);
  // No entry: the upload started before this screen was opened, so there is nothing to report.
  if (percent === null) return <Text style={s.label}>Sending…</Text>;
  return (
    <Pressable
      onPress={() => cancelUpload(messageId)}
      accessibilityRole="button"
      accessibilityLabel={`Uploading, ${percent} percent. Tap to cancel`}
      hitSlop={10}
      style={s.wrap}
    >
      <View style={s.ring}>
        <View style={s.disc} />
        <Svg width={SIZE} height={SIZE}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke="rgba(255,255,255,0.3)" strokeWidth={STROKE} fill="none" />
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke="#FF4E8C"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${LENGTH} ${LENGTH}`}
            strokeDashoffset={LENGTH * (1 - percent / 100)}
            fill="none"
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
        <View style={s.center}>
          <X size={22} color="#fff" />
        </View>
      </View>
      <Text style={s.label}>{`${percent}%`}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 6 },
  ring: { width: SIZE, height: SIZE },
  // Keeps the ring and X readable over bright photos and video frames.
  disc: { ...StyleSheet.absoluteFill, borderRadius: SIZE / 2, backgroundColor: 'rgba(0,0,0,0.45)' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  label: {
    color: '#fff',
    fontSize: 12.5,
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 3,
  },
});
