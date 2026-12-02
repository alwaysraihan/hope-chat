/**
 * A চিরকুট drawn as a little hand-written note: a sheet of paper (6 looks), faint ruled lines, a strip of tape on top,
 * slightly tilted, written in a hand-writing font (Galada for Bangla, Caveat for English). The same look is used on the
 * compose screen and (in HopeChat) when reading or saving one.
 */
import React, { useState } from 'react';
import { SvgXml } from 'react-native-svg';
import { chithiAsset, decorSvg, templateMeta } from './chithiTemplates';
import { Image, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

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

/**
 * A theme made in admin (or by a member and published): a real paper image, ink, line style, optional envelope.
 * Comes from GET /chirkut/themes, and with each note as `themeStyle`.
 */
export type ChithiThemeStyle = {
  key: string;
  name: string;
  nameBn: string | null;
  paperUrl: string;
  paperColor: string;
  /** Torn / burnt edges with see-through corners: no box or shadow behind it. */
  cutout?: boolean;
  kind?: 'paper' | 'cover';
  priceBdt?: number;
  ink: string;
  lineStyle: 'plain' | 'ruled' | 'margin';
  lineColor: string | null;
  marginColor: string | null;
  tapeColor: string | null;
  envelopeUrl: string | null;
  font: string | null;
  by: { name: string; username: string | null } | null;
};

/** Colours to draw with, from a built-in key or a data theme. */
export function paperLook(theme: string, themeStyle?: ChithiThemeStyle | null) {
  if (themeStyle) {
    const lined = themeStyle.lineStyle !== 'plain';
    return {
      paper: themeStyle.paperColor,
      paperUrl: themeStyle.paperUrl,
      cutout: themeStyle.cutout === true,
      ink: themeStyle.ink,
      line: lined ? themeStyle.lineColor ?? 'rgba(70,110,200,0.18)' : null,
      margin: themeStyle.lineStyle === 'margin' ? themeStyle.marginColor ?? 'rgba(225,80,90,0.45)' : null,
      tape: themeStyle.tapeColor,
    };
  }
  // A template whose row hasn't arrived (older list, offline): its own paper and ink, no lines or tape.
  const tpl = templateMeta(theme);
  if (tpl) {
    return { paper: tpl.paperColor, paperUrl: chithiAsset(tpl.paper) as string | null, cutout: Boolean(tpl.cutout), ink: tpl.ink, line: null as string | null, margin: null as string | null, tape: null as string | null };
  }
  const t = CHIRKUT_THEMES[theme as ChirkutThemeKey] ?? CHIRKUT_THEMES.paper;
  return { paper: t.paper, paperUrl: null as string | null, cutout: false, ink: t.ink, line: t.line as string | null, margin: t.margin, tape: t.tape as string | null };
}

/** The ink at lower strength: #rrggbb + alpha hex. Other colour forms are used as they are. */
const fade = (color: string, alphaHex: string) => (/^#[0-9a-fA-F]{6}$/.test(color) ? color + alphaHex : color);

const BANGLA = /[ঀ-৿]/;
/** Writing styles the sender picks. hand: Galada for Bangla (Caveat for English-only), round: Atma, print: Tiro Bangla. */
export type ChirkutFontKey = 'hand' | 'round' | 'print';
export const CHIRKUT_FONTS: Record<ChirkutFontKey, { label: string; sample: string }> = {
  hand: { label: 'হাতে লেখা', sample: 'ভালো থেকো' },
  round: { label: 'গোলাকার হাতের লেখা', sample: 'ভালো থেকো' },
  print: { label: 'মুদ্রিত চিঠি', sample: 'ভালো থেকো' },
};
export const CHIRKUT_FONT_KEYS = Object.keys(CHIRKUT_FONTS) as ChirkutFontKey[];
export const chirkutFont = (text: string, style: ChirkutFontKey | string = 'hand') =>
  style === 'round' ? 'Atma-SemiBold' : style === 'print' ? 'TiroBangla-Regular' : BANGLA.test(text) || !text.trim() ? 'Galada-Regular' : 'Caveat-Regular';
/** Each font looks a different size at the same number: these sizes make them read alike. */
export const chirkutFontSize = (family: string) => (family === 'Caveat-Regular' ? 26 : family === 'Galada-Regular' ? 21 : family === 'Atma-SemiBold' ? 20 : 19);

export const ChirkutPaper = ({
  theme,
  font: fontStyle = 'hand',
  text,
  onChangeText,
  maxChars,
  to,
  greeting,
  onChangeGreeting,
  from,
  fromImage,
  date,
  width,
  minHeight = 260,
  tilt = -1.2,
  style,
  placeholder,
  lang = 'bn',
  autoFocus,
  themeStyle,
}: {
  theme: ChirkutThemeKey | string;
  /** A data theme (paper image etc.); when given it wins over `theme`. */
  themeStyle?: ChithiThemeStyle | null;
  /** Writing style (hand / round / print). */
  font?: ChirkutFontKey | string;
  text: string;
  /** Given: the note can be written in (compose). Not given: read only. */
  onChangeText?: (t: string) => void;
  maxChars?: number;
  /** Recipient name, for the default greeting "প্রিয় <name>,". */
  to?: string | null;
  /**
   * The greeting line as written. undefined/null = default from `to` (older notes),
   * "" = removed, otherwise shown as is.
   */
  greeting?: string | null;
  /** Given (compose): the greeting is editable, with × to remove it and + to bring it back. */
  onChangeGreeting?: (g: string) => void;
  /** Signature at the bottom ("— একজন অচেনা মানুষ" when anonymous). */
  from?: string | null;
  /** The sender's photo, stamped next to a named signature (never on anonymous notes). */
  fromImage?: string | null;
  /** The letter's date, for designs with a date line (shown at the top right). */
  date?: string | null;
  /** The letter's language: Bangla (default) or English, for the greeting, sign-off and hints. */
  lang?: 'bn' | 'en';
  width: number;
  minHeight?: number;
  tilt?: number;
  style?: StyleProp<ViewStyle>;
  placeholder?: string;
  autoFocus?: boolean;
}) => {
  const t = paperLook(theme, themeStyle);
  const en = lang === 'en';
  const defaultGreeting = to ? (en ? `Dear ${to},` : `প্রিয় ${to},`) : '';
  const hint = placeholder ?? (en ? "Write what's on your mind…" : 'মনের কথাগুলো লিখে ফেলো…');
  // What the top line says: the sender's own words, nothing if they removed it, or the default for older notes.
  const greetingLine = greeting == null ? defaultGreeting : greeting;
  // Pick the hand from the name, not from "প্রিয়": a Latin name keeps the Latin hand (as before), a Bangla line the Bangla one.
  // A Latin name ("প্রিয় Sathi,") keeps the Latin hand; an all-Bangla line ("প্রিয় রায়হান,") the Bangla hand.
  // (Only letters count: the leftover comma used to pick the Latin font for an all-Bangla greeting.)
  const latinPart = greetingLine.replace(/[^A-Za-z]/g, '');
  const greetingFont = chirkutFont(latinPart || greetingLine, fontStyle);
  const font = chirkutFont(text || to || '', fontStyle);
  const fontSize = chirkutFontSize(font);
  // Library papers are laid out as a letter: A5 sheet, wide margins, "ইতি," and the name at the end.
  const letter = Boolean(themeStyle) || Boolean(templateMeta(theme));
  const lineH = Math.round(fontSize * (letter ? 1.62 : 1.75));
  const sheetMin = letter ? Math.max(minHeight, Math.round(width * 1.32)) : minHeight;
  // Enough ruled lines for a full 1000-character চিঠি.
  const lines = Math.ceil(Math.max(minHeight, 120) / lineH) + 32;
  const padX = letter ? 30 : 26;
  // A template (tpl-*): its decoration drawn to the sheet's size, and room kept for it.
  const tpl = templateMeta(theme);
  const centered = tpl?.layout === 'centered';
  const [box, setBox] = useState({ w: 0, h: 0 });
  // Drawn at once at the expected size (width × the sheet's minimum height), then redrawn to the measured size:
  // waiting for the measurement left one frame of bare paper (seen as a flash after the unfold).
  const dw = box.w || width;
  const dh = box.h || sheetMin;
  const decor = tpl ? decorSvg(tpl.key, dw, dh) : null;
  const inset = tpl
    ? { paddingTop: tpl.inset.top * width, paddingRight: tpl.inset.right * width, paddingBottom: tpl.inset.bottom * width, paddingLeft: tpl.inset.left * width }
    : null;

  return (
    <View style={[{ width, transform: [{ rotate: `${tilt}deg` }] }, style]}>
      <View
        style={[st.sheet, letter && st.letterSheet, t.cutout ? st.cutout : { backgroundColor: t.paper }, { minHeight: sheetMin }]}
        onLayout={tpl ? (e) => setBox({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) }) : undefined}
      >
        {/* Ruled lines and the margin line, behind the writing. */}
        {/* A real paper texture (data themes): grain, fibres, folds. */}
        {t.paperUrl ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {/* Torn papers stretch so the torn edge shows all the way round. */}
            <Image source={{ uri: t.paperUrl }} style={StyleSheet.absoluteFill} resizeMode={t.cutout ? 'stretch' : 'cover'} />
          </View>
        ) : null}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {t.line
            ? Array.from({ length: lines }, (_, i) => (
                <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: 58 + i * lineH, height: 1, backgroundColor: t.line! }} />
              ))
            : null}
          {t.margin ? <View style={{ position: 'absolute', top: 0, bottom: 0, left: padX - 8, width: 1.5, backgroundColor: t.margin }} /> : null}
        </View>

        {/* Keyed so a new design is drawn fresh: the SVG view reuses elements and kept the old one's transforms. */}
        {decor ? <SvgXml key={`${tpl?.key}-${dw}x${dh}`} xml={decor} width={dw} height={dh} style={StyleSheet.absoluteFill} pointerEvents="none" /> : null}
        <View style={[st.content, inset]}>
        {tpl?.dateline && date ? <Text style={[st.dateLine, { color: t.ink, paddingHorizontal: padX }]}>{date}</Text> : null}
        {onChangeGreeting ? (
          greetingLine ? (
            <View style={st.greetRow}>
              <TextInput
                value={greetingLine}
                onChangeText={(v) => onChangeGreeting(v.replace(/\n/g, ' ').slice(0, 60))}
                maxLength={60}
                style={[st.to, st.greetInput, letter && st.letterTo, centered && st.centeredTo, { color: t.ink, fontFamily: greetingFont }]}
                accessibilityLabel="Greeting"
                testID="chirkut-greeting"
              />
              <Pressable
                onPress={() => onChangeGreeting('')}
                hitSlop={10}
                style={[st.greetX, { borderColor: fade(t.ink, '33') }]}
                accessibilityRole="button"
                accessibilityLabel="Remove greeting"
              >
                <Text style={{ color: fade(t.ink, '99'), fontSize: 13, lineHeight: 15 }}>✕</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => onChangeGreeting(defaultGreeting || (en ? 'Dear,' : 'প্রিয়,'))}
              hitSlop={8}
              style={st.greetAdd}
              accessibilityRole="button"
              accessibilityLabel="Add a greeting"
            >
              <Text style={{ color: fade(t.ink, '80'), fontSize: 13 }}>{en ? '+ Add a greeting' : '+ সম্বোধন যোগ করো'}</Text>
            </Pressable>
          )
        ) : greetingLine ? (
          <Text style={[st.to, letter && st.letterTo, centered && st.centeredTo, { color: t.ink, fontFamily: greetingFont }]} numberOfLines={2}>
            {centered ? greetingLine.replace(/[,،]\s*$/, '') : greetingLine}
          </Text>
        ) : (
          <View style={{ height: 18 }} />
        )}

        {onChangeText ? (
          <TextInput
            value={text}
            onChangeText={(v) => onChangeText(maxChars ? v.slice(0, maxChars) : v)}
            multiline
            autoFocus={autoFocus}
            placeholder={hint}
            placeholderTextColor={fade(t.ink, '66')}
            textAlignVertical="top"
            scrollEnabled={false}
            style={[st.body, { color: t.ink, fontFamily: font, fontSize, lineHeight: lineH, paddingHorizontal: padX, minHeight: sheetMin - (letter ? 170 : 110) }, centered && st.center]}
            testID="chirkut-input"
          />
        ) : (
          <Text style={[st.body, { color: t.ink, fontFamily: font, fontSize, lineHeight: lineH, paddingHorizontal: padX }, centered && st.center]}>{text}</Text>
        )}

        {from && letter ? (
          // Signed like a letter: "ইতি," then the name, on the left.
          <View style={[st.signOff, { paddingHorizontal: padX }]}>
            <Text style={[st.itiText, centered && st.centeredClose, { color: t.ink, fontFamily: chirkutFont('ইতি', fontStyle) }]}>{centered ? (en ? 'With love,' : 'ভালোবাসা নিও,') : en ? 'Yours,' : 'ইতি,'}</Text>
            <View style={[st.signRow, centered && { justifyContent: 'center' }]}>
              <Text style={[st.signName, { color: t.ink, fontFamily: chirkutFont(from, fontStyle) }]} numberOfLines={1}>{from}</Text>
              {fromImage ? (
                <View style={[st.stamp, { borderColor: t.paper }]}>
                  <Image source={{ uri: fromImage }} style={st.stampImg} accessibilityIgnoresInvertColors />
                </View>
              ) : null}
            </View>
          </View>
        ) : from ? (
          <View style={st.fromRow}>
            <Text style={[st.from, st.fromText, { color: t.ink, fontFamily: chirkutFont(from, fontStyle) }]} numberOfLines={1}>{`— ${from}`}</Text>
            {fromImage ? (
              <View style={[st.stamp, { borderColor: t.paper }]}>
                <Image source={{ uri: fromImage }} style={st.stampImg} accessibilityIgnoresInvertColors />
              </View>
            ) : null}
          </View>
        ) : null}
        </View>
      </View>
      {/* A strip of tape holding the note. */}
      {t.tape ? <View pointerEvents="none" style={[st.tape, { backgroundColor: t.tape }]} /> : null}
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
  content: { flexGrow: 1 },
  centeredTo: { textAlign: 'center', fontSize: 30, lineHeight: 46, marginBottom: 14 },
  centeredClose: { textAlign: 'center', fontSize: 24 },
  center: { textAlign: 'center' },
  dateLine: { textAlign: 'right', fontSize: 14, opacity: 0.75, marginBottom: 6, fontFamily: 'Galada-Regular' },
  // A sheet of letter paper lying in soft daylight.
  letterSheet: { borderRadius: 2, paddingTop: 34, paddingBottom: 36, shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  letterTo: { paddingHorizontal: 30, marginBottom: 12, fontSize: 21 },
  signOff: { marginTop: 'auto', paddingTop: 26 },
  itiText: { fontSize: 19 },
  signRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  signName: { fontSize: 20, flexShrink: 1, marginRight: 8 },
  // No box, no shadow: the paper image's own torn edge is the outline. Extra room inside the edge.
  cutout: { backgroundColor: 'transparent', shadowOpacity: 0, elevation: 0, overflow: 'visible', paddingTop: 34, paddingBottom: 34, paddingHorizontal: 10 },
  tape: { position: 'absolute', top: -10, alignSelf: 'center', width: 96, height: 24, borderRadius: 3, transform: [{ rotate: '-3deg' }] },
  to: { fontSize: 22, paddingHorizontal: 26, marginBottom: 6 },
  greetRow: { flexDirection: 'row', alignItems: 'center', paddingRight: 14 },
  greetInput: { flex: 1, paddingVertical: 0, marginBottom: 6 },
  greetX: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginLeft: 6, marginBottom: 6 },
  greetAdd: { alignSelf: 'flex-start', paddingHorizontal: 26, paddingVertical: 4, marginBottom: 8 },
  body: { paddingTop: 4 },
  from: { fontSize: 20, textAlign: 'right', paddingHorizontal: 26, marginTop: 10 },
  fromRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 22, marginTop: 10 },
  fromText: { paddingHorizontal: 0, marginTop: 0, flexShrink: 1, marginRight: 8 },
  // A small round photo, like a stamp pressed next to the name.
  stamp: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    transform: [{ rotate: '6deg' }],
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  stampImg: { width: '100%', height: '100%', borderRadius: 15 },
});
