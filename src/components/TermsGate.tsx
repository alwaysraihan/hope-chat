import React, { useState } from 'react';
import { Image, Linking, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createMMKV } from 'react-native-mmkv';
import { FileText, Flag, HeartHandshake, Lock, ShieldCheck, Users, UserX } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { Button, Group, Row } from '../ui';
import LangSwitch from './LangSwitch';
import { PointRow } from './privacy/parts';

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

const PRIVACY_URL = 'https://hopechat.chat/privacy-policy/';

/** Keep zero tolerance, removal, report, block and the 24 hours in both languages: App Review 1.2 asks for them. */
const COPY = {
  en: {
    title: 'Welcome to HopeChat',
    lead: 'A kind place to talk. These are our rules.',
    zero: 'Zero tolerance for abuse',
    zeroBody: 'No harassment, bullying, hate speech, threats, nudity, sexual content involving minors, violence, scams or spam.',
    removed: 'Rule breakers are removed',
    removedBody: 'Anyone who posts objectionable content or abuses people loses HopeChat and Hopenity.',
    report: 'Report or block anyone',
    reportBody: 'Long-press a message, or open the chat options, at any time.',
    review: 'Checked within 24 hours',
    reviewBody: 'Our team reviews every report and removes the content and the account responsible.',
    terms: 'Terms of Use (EULA)',
    guidelines: 'Community Guidelines',
    privacy: 'Privacy Policy',
    agree: 'I agree',
    fine: 'By tapping I agree, you accept the Terms of Use and Community Guidelines.',
  },
  bn: {
    title: 'HopeChat-এ স্বাগতম',
    lead: 'সুন্দরভাবে কথা বলার জায়গা। এই আমাদের নিয়ম।',
    zero: 'খারাপ আচরণ একদম নয়',
    zeroBody: 'হয়রানি, বুলিং, ঘৃণা, হুমকি, নগ্নতা, শিশুদের নিয়ে যৌন কনটেন্ট, সহিংসতা, প্রতারণা বা স্প্যাম চলবে না।',
    removed: 'নিয়ম ভাঙলে অ্যাকাউন্ট বাদ',
    removedBody: 'আপত্তিকর কিছু দিলে বা কাউকে হেনস্তা করলে HopeChat ও Hopenity থেকে বাদ দেওয়া হয়।',
    report: 'রিপোর্ট বা ব্লক করুন',
    reportBody: 'যেকোনো সময়, মেসেজে চেপে ধরে বা চ্যাটের অপশন থেকে।',
    review: '২৪ ঘণ্টার মধ্যে ব্যবস্থা',
    reviewBody: 'আমাদের টিম প্রতিটি রিপোর্ট দেখে, আর দায়ী কনটেন্ট ও অ্যাকাউন্ট সরিয়ে দেয়।',
    terms: 'ব্যবহারের শর্ত (EULA)',
    guidelines: 'কমিউনিটি গাইডলাইন',
    privacy: 'গোপনীয়তা নীতি',
    agree: 'আমি রাজি',
    fine: '“আমি রাজি” চাপলে আপনি ব্যবহারের শর্ত ও কমিউনিটি গাইডলাইন মেনে নিচ্ছেন।',
  },
};

export default function TermsGate() {
  const [ok, setOk] = useState(accepted);
  const c = useColors();
  const t = COPY[useLanguage().lang];
  const insets = useSafeAreaInsets();
  // On the narrowest phones a smaller logo keeps clear of the language switch.
  const narrow = useWindowDimensions().width < 350;
  if (ok) return null;

  const agree = () => {
    try {
      kv.set(KEY, true);
    } catch {
      /* still let them in for this session */
    }
    setOk(true);
  };

  const white = { size: 20, color: '#FFFFFF' };
  const page = (title: string, url: string, icon: React.ReactNode, first = false) => (
    <Row first={first} title={title} icon={icon} onPress={() => void Linking.openURL(url).catch(() => undefined)} />
  );
  const doc = { size: 20, color: c.textSecondary };

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={() => undefined}>
      <View style={[s.root, { backgroundColor: c.cardBg, paddingTop: insets.top }]}>
        <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
          {/* The logo stays centred; the switch sits in the same row to leave room for the rules. */}
          <View style={s.top}>
            <LangSwitch />
          </View>
          <Image source={require('../assets/hopechat-official.png')} style={[s.logo, narrow && s.logoSmall]} accessibilityIgnoresInvertColors accessible={false} />
          <Text style={[s.title, { color: c.textPrimary }]} accessibilityRole="header">{t.title}</Text>
          <Text style={[s.lead, { color: c.textSecondary }]}>{t.lead}</Text>
          <PointRow bg="#FF4E8C" icon={<HeartHandshake {...white} />} title={t.zero} body={t.zeroBody} />
          <PointRow bg="#FF9F0A" icon={<UserX {...white} />} title={t.removed} body={t.removedBody} />
          <PointRow bg="#0A84FF" icon={<Flag {...white} />} title={t.report} body={t.reportBody} />
          <PointRow bg="#1FB37A" icon={<ShieldCheck {...white} />} title={t.review} body={t.reviewBody} />
          <Group style={[s.docs, { backgroundColor: c.surface }]}>
            {page(t.terms, TERMS_URL, <FileText {...doc} />, true)}
            {page(t.guidelines, GUIDELINES_URL, <Users {...doc} />)}
            {page(t.privacy, PRIVACY_URL, <Lock {...doc} />)}
          </Group>
        </ScrollView>
        <View style={[s.bar, { borderTopColor: c.hairline, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Button title={t.agree} onPress={agree} />
          <Text style={[s.fine, { color: c.textSecondary }]} maxFontSizeMultiplier={1.4}>{t.fine}</Text>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  top: { position: 'absolute', top: 8, right: 20, zIndex: 1 },
  body: { paddingBottom: 20, maxWidth: 560, width: '100%', alignSelf: 'center' },
  logo: { width: 68, height: 68, borderRadius: 21, alignSelf: 'center', marginTop: 8 },
  logoSmall: { width: 48, height: 48, borderRadius: 15 },
  title: { fontSize: 26, lineHeight: 36, fontWeight: '800', letterSpacing: -0.4, textAlign: 'center', marginTop: 8, paddingHorizontal: 20 },
  lead: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 6, paddingHorizontal: 24 },
  docs: { marginHorizontal: 20, marginTop: 8 },
  bar: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, maxWidth: 600, width: '100%', alignSelf: 'center' },
  fine: { fontSize: 12.5, lineHeight: 17, textAlign: 'center', marginTop: 8 },
});
