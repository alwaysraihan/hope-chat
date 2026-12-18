import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';
import { TRANSCRIPT_NOT_AVAILABLE, transcribeVoice, transcriptAvailable } from '../../services/v2/interactive';

export const VOICE_SPEEDS = [1, 1.5, 2] as const;

/** Playback speed chip (the label shows the speed in text) cycling 1x, 1.5x, 2x. The lead feeds `speed` to the player. */
export function SpeedChip({ speed, onChange }: { speed: number; onChange: (s: number) => void }) {
  const c = useColors();
  const next = VOICE_SPEEDS[(VOICE_SPEEDS.indexOf(speed as 1) + 1) % VOICE_SPEEDS.length];
  return (
    <Pressable onPress={() => onChange(next)} accessibilityRole="button" accessibilityLabel={`Playback speed ${speed} times. Tap for ${next} times`} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ minWidth: 44, height: 30, borderRadius: 15, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: c.textPrimary, fontWeight: '700', fontSize: 13 }}>{`${speed}×`}</Text>
      </View>
    </Pressable>
  );
}

/** Transcript under a voice note, marked as automatic. Honest "not available yet" when no engine exists. */
export default function VoiceTranscript({ uri, transcript }: { uri: string; transcript?: string }) {
  const c = useColors();
  const [text, setText] = useState<string | null>(transcript ?? null);
  const [na, setNa] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!transcriptAvailable()) return setNa(true);
    setBusy(true);
    const r = await transcribeVoice(uri);
    setBusy(false);
    if (r == null) setNa(true);
    else setText(r);
  };
  return (
    <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 0.5, borderColor: c.hairline, gap: 2 }}>
      {text ? (
        <>
          <Text style={{ color: c.textPrimary, fontSize: 14.5 }}>{text}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 12 }}>Automatic · Can be wrong</Text>
        </>
      ) : na ? (
        <Text style={{ color: c.textSecondary, fontSize: 13 }}>{TRANSCRIPT_NOT_AVAILABLE}</Text>
      ) : (
        <Pressable onPress={run} disabled={busy} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: c.primaryStrong, fontWeight: '700', fontSize: 14 }}>{busy ? 'Reading the voice note...' : 'Show transcript'}</Text>
        </Pressable>
      )}
    </View>
  );
}
