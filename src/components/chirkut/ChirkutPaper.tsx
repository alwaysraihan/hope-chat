/**
 * A চিরকুট drawn as a little hand-written note: a sheet of paper (6 looks), faint ruled lines, a strip of tape on top,
 * slightly tilted, written in a hand-writing font (Galada for Bangla, Caveat for English). The same look is used on the
 * compose screen and (in HopeChat) when reading or saving one.
 */
import React from 'react';
import { StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

export type ChirkutThemeKey = 'paper' | 'rose' | 'sky' | 'mint' | 'night' | 'kraft';

export const CHIRKUT_THEMES: Record<ChirkutThemeKey, { label: string; paper: string; ink: string; line: string; margin: string | null; tape: string }> = {
  paper: { label: 'স্কুলের খাতা', paper: '#FFF9EC', ink: '#22306E', line: 'rgba(70,110,200,0.22)', margin: 'rgba(225,80,90,0.45)', tape: 'rgba(255,214,120,0.75)' },
  rose: { label: 'চিঠির প্যাড', paper: '#FFE6EE', ink: '#8A1F4C', line: 'rgba(200,70,120,0.18)', margin: null, tape: 'rgba(255,255,255,0.7)' },
  sky: { label: 'নীল খাম', paper: '#E5F2FF', ink: '#1C3F72', line: 'rgba(60,110,190,0.2)', margin: null, tape: 'rgba(255,240,170,0.8)' },
  mint: { label: 'ডায়েরির পাতা', paper: '#E5F7EE', ink: '#1E5A40', line: 'rgba(40,140,100,0.2)', margin: null, tape: 'rgba(255,200,220,0.8)' },
  night: { label: 'ব্ল্যাকবোর্ড', paper: '#22203A', ink: '#F6E7C8', line: 'rgba(246,231,200,0.12)', margin: null, tape: 'rgba(255,78,140,0.55)' },
  kraft: { label: 'পোস্টকার্ড', paper: '#DCC093', ink: '#3E2A16', line: 'rgba(80,50,20,0.16)', margin: null, tape: 'rgba(255,255,255,0.55)' },
};
export const CHIRKUT_THEME_KEYS = Object.keys(CHIRKUT_THEMES) as ChirkutThemeKey[];

const BANGLA = /[ঀ-৿]/;
/** Galada writes Bangla (and Latin); Caveat looks more hand-written for English-only notes. */
export const chirkutFont = (text: string) => (BANGLA.test(text) || !text.trim() ? 'Galada-Regular' : 'Caveat-Regular');

export const ChirkutPaper = ({
  theme,
  text,
  onChangeText,
  maxChars,
  to,
  from,
  width,
  minHeight = 260,
  tilt = -1.2,
  style,
  placeholder = 'মনের কথাটা লিখে ফেলো…',
  autoFocus,
}: {
  theme: ChirkutThemeKey;
  text: string;
  /** Given: the note can be written in (compose). Not given: read only. */
  onChangeText?: (t: string) => void;
  maxChars?: number;
  /** "প্রিয় <name>," at the top. */
  to?: string | null;
  /** Signature at the bottom ("— কেউ একজন" when anonymous). */
  from?: string | null;
  width: number;
  minHeight?: number;
  tilt?: number;
  style?: StyleProp<ViewStyle>;
  placeholder?: string;
  autoFocus?: boolean;
}) => {
  const t = CHIRKUT_THEMES[theme] ?? CHIRKUT_THEMES.paper;
  const font = chirkutFont(text || to || '');
  const fontSize = font === 'Galada-Regular' ? 21 : 26;
  const lineH = Math.round(fontSize * 1.75);
  const lines = Math.ceil(Math.max(minHeight, 120) / lineH) + 12;
  const padX = 26;

  return (
    <View style={[{ width, transform: [{ rotate: `${tilt}deg` }] }, style]}>
      <View style={[st.sheet, { backgroundColor: t.paper, minHeight }]}>
        {/* Ruled lines and the margin line, behind the writing. */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {Array.from({ length: lines }, (_, i) => (
            <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: 58 + i * lineH, height: 1, backgroundColor: t.line }} />
          ))}
          {t.margin ? <View style={{ position: 'absolute', top: 0, bottom: 0, left: padX - 8, width: 1.5, backgroundColor: t.margin }} /> : null}
        </View>

        {to ? <Text style={[st.to, { color: t.ink, fontFamily: chirkutFont(to) }]} numberOfLines={1}>{`প্রিয় ${to},`}</Text> : <View style={{ height: 18 }} />}

        {onChangeText ? (
          <TextInput
            value={text}
            onChangeText={(v) => onChangeText(maxChars ? v.slice(0, maxChars) : v)}
            multiline
            autoFocus={autoFocus}
            placeholder={placeholder}
            placeholderTextColor={t.ink + '66'}
            textAlignVertical="top"
            scrollEnabled={false}
            style={[st.body, { color: t.ink, fontFamily: font, fontSize, lineHeight: lineH, paddingHorizontal: padX, minHeight: minHeight - 110 }]}
            testID="chirkut-input"
          />
        ) : (
          <Text style={[st.body, { color: t.ink, fontFamily: font, fontSize, lineHeight: lineH, paddingHorizontal: padX }]}>{text}</Text>
        )}

        {from ? <Text style={[st.from, { color: t.ink, fontFamily: chirkutFont(from) }]} numberOfLines={1}>{`— ${from}`}</Text> : null}
      </View>
      {/* A strip of tape holding the note. */}
      <View pointerEvents="none" style={[st.tape, { backgroundColor: t.tape }]} />
    </View>
  );
};

const st = StyleSheet.create({
  sheet: {
    borderRadius: 4,
    paddingTop: 22,
    paddingBottom: 22,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 5,
    overflow: 'hidden',
  },
  tape: { position: 'absolute', top: -10, alignSelf: 'center', width: 96, height: 24, borderRadius: 3, transform: [{ rotate: '-3deg' }] },
  to: { fontSize: 22, paddingHorizontal: 26, marginBottom: 6 },
  body: { paddingTop: 4 },
  from: { fontSize: 20, textAlign: 'right', paddingHorizontal: 26, marginTop: 10 },
});
