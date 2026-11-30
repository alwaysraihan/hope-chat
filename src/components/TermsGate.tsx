import React, { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createMMKV } from 'react-native-mmkv';
import { ShieldCheck } from 'lucide-react-native';
import { useAppTheme } from '../context/ThemeContext';

/**
 * Terms agreement (EULA) before anyone can chat. App Review guideline 1.2:
 * users must agree to terms that make clear there is NO tolerance for
 * objectionable content or abusive users. Bump TERMS_VERSION when the terms
 * change so everyone agrees again.
 */
const TERMS_VERSION = '2026-11-30';
const KEY = `terms_accepted_${TERMS_VERSION}`;
const kv = createMMKV({ id: 'hopechat-terms-v1' });

const TERMS_URL = 'https://hopenity.com/termsandconditions';
const GUIDELINES_URL = 'https://hopenity.com/community-guidelines';

function accepted(): boolean {
  try {
    return kv.getBoolean(KEY) === true;
  } catch {
    return false;
  }
}

const RULES = [
  'Zero tolerance: no harassment, bullying, hate speech, threats, sexual content involving minors, nudity, violence, scams or spam.',
  'Anyone who posts objectionable content or abuses other people is removed from Hope Chat and Hopenity.',
  'You can report any message or person (long-press a message, or open the chat options) and block anyone at any time.',
  'Our team reviews every report within 24 hours, removes the content and removes the account responsible.',
];

export default function TermsGate() {
  const [ok, setOk] = useState(accepted);
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  if (ok) return null;

  const agree = () => {
    try {
      kv.set(KEY, true);
    } catch {
      /* still let them in for this session */
    }
    setOk(true);
  };

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={() => undefined}>
      <View style={[s.root, { backgroundColor: colors.background, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
        <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
          <View style={[s.badge, { backgroundColor: isDark ? 'rgba(255,78,140,0.16)' : '#FFEFF5' }]}>
            <ShieldCheck size={30} color={colors.primary} />
          </View>
          <Text style={[s.title, { color: colors.textPrimary }]}>Before you start</Text>
          <Text style={[s.lead, { color: colors.textSecondary }]}>
            Hope Chat is for kind, respectful conversations. To use it you must agree to the Hopenity Terms of Use (EULA) and
            Community Guidelines:
          </Text>
          {RULES.map(r => (
            <View key={r} style={s.rule}>
              <View style={[s.dot, { backgroundColor: colors.primary }]} />
              <Text style={[s.ruleText, { color: colors.textPrimary }]}>{r}</Text>
            </View>
          ))}
          <View style={s.links}>
            <Text style={[s.link, { color: colors.primary }]} onPress={() => Linking.openURL(TERMS_URL)} accessibilityRole="link">
              Terms of Use (EULA)
            </Text>
            <Text style={[s.sep, { color: colors.textSecondary }]}>·</Text>
            <Text style={[s.link, { color: colors.primary }]} onPress={() => Linking.openURL(GUIDELINES_URL)} accessibilityRole="link">
              Community Guidelines
            </Text>
          </View>
        </ScrollView>
        <Pressable onPress={agree} style={[s.btn, { backgroundColor: colors.primary }]} accessibilityRole="button">
          <Text style={s.btnText}>I agree</Text>
        </Pressable>
        <Text style={[s.fine, { color: colors.textSecondary }]}>
          By tapping I agree you accept the Terms of Use and Community Guidelines.
        </Text>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24 },
  body: { paddingBottom: 24, maxWidth: 560, width: '100%', alignSelf: 'center' },
  badge: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.3 },
  lead: { fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 16 },
  rule: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  dot: { width: 7, height: 7, borderRadius: 4, marginTop: 8 },
  ruleText: { flex: 1, fontSize: 15, lineHeight: 22 },
  links: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  link: { fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' },
  sep: { fontSize: 15 },
  btn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', maxWidth: 560, width: '100%', alignSelf: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  fine: { fontSize: 12, textAlign: 'center', marginTop: 10 },
});
