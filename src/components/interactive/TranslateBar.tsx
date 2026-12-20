import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';
import { TRANSLATION_NOT_AVAILABLE, translateText, translationAvailable } from '../../services/v2/interactive';

/**
 * Sits under a message bubble. Translation never replaces the original and is labelled as machine translation.
 * With no on-device engine it shows an honest "not available yet" line (and never sends text anywhere).
 */
export default function TranslateBar({ text, to = 'bn', onDismiss }: { text: string; to?: 'bn' | 'en'; onDismiss?: () => void }) {
  const c = useColors();
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'na'>('idle');
  const [out, setOut] = useState('');
  const run = async () => {
    if (!translationAvailable()) return setState('na');
    setState('loading');
    const r = await translateText(text, to);
    if (r == null) return setState('na');
    setOut(r);
    setState('done');
  };
  return (
    <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 0.5, borderColor: c.hairline, gap: 2 }}>
      {state === 'idle' ? (
        <Pressable onPress={run} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: c.primaryStrong, fontWeight: '700' }}>{to === 'bn' ? 'Translate to বাংলা' : 'Translate to English'}</Text>
        </Pressable>
      ) : null}
      {state === 'loading' ? <ActivityIndicator accessibilityLabel="Translating" /> : null}
      {state === 'done' ? (
        <>
          <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '700' }}>{to === 'bn' ? 'বাংলা · translated' : 'English · translated'}</Text>
          <Text style={{ color: c.textPrimary, fontSize: 14.5 }}>{out}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 12 }}>Machine translation made on this phone. Tone may be off. The original is above.</Text>
        </>
      ) : null}
      {state === 'na' ? <Text style={{ color: c.textSecondary, fontSize: 13.5 }}>{TRANSLATION_NOT_AVAILABLE}</Text> : null}
      {state !== 'idle' && onDismiss ? (
        <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Hide translation" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: c.primaryStrong, fontWeight: '700', fontSize: 12.5 }}>Hide translation</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
