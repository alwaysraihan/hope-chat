import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Bell, Check, EyeOff, HelpCircle, KeyRound, ScanFace, Vibrate } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { fill, hiddenCopy } from '../i18n/hiddenCopy';
import { Button, Group, NavHeader, Row, SectionLabel } from '../ui';
import { Footnote } from '../components/settings/parts';
import { Segments } from '../components/privacy/parts';
import ShakeDemo from '../components/privacy/ShakeDemo';
import { Toast } from '../components/Toast';
import { useBiometrics } from '../components/privacy/useBiometrics';
import {
  AUTO_HIDE_OPTIONS, HIDDEN_BIOMETRIC_UNAVAILABLE_TEXT, HIDDEN_BIO_KEY, authenticateBiometric, disableBiometric, enableBiometric, getHiddenSettings,
  hasSecretCode, shakeForceAvailable, updateHiddenSettings, usePrivacyVersion,
} from '../services/v2/chatLock';

type Props = { navigation: any };

/** Route 'HiddenChatsSettings'. Opening the list from here asks for the secret code. */
export default function HiddenChatsSettingsScreen({ navigation }: Props) {
  const c = useColors();
  const { lang } = useLanguage();
  const t = hiddenCopy(lang);
  usePrivacyVersion();
  const s = getHiddenSettings();
  const hasCode = hasSecretCode();
  const bio = useBiometrics('strict');
  const toggleBio = async (on: boolean) => {
    if (on) {
      if (await enableBiometric(HIDDEN_BIO_KEY)) updateHiddenSettings({ faceId: true });
      else Toast.info(fill(t.bioFailed, bio.label));
      return;
    }
    // Asked here too, or anyone holding the phone could turn it off and shake.
    if (!(await authenticateBiometric(HIDDEN_BIO_KEY, t.title)).ok) return;
    await disableBiometric(HIDDEN_BIO_KEY);
    updateHiddenSettings({ faceId: false });
  };
  const again: Record<number, string> = { 15: t.a15, 30: t.a30, 60: t.a60, 0: t.a0 };
  const bioTitle = fill(t.sBio, bio.label);
  return (
    <View style={[st.fill, { backgroundColor: c.background }]}>
      <NavHeader title={t.title} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={st.scroll}>
        <View style={[st.card, { backgroundColor: c.cardBg }]}>
          <ShakeDemo label={t.demo} scale={0.62} />
          <View style={st.cardText}>
            <Text style={[st.cardTitle, { color: c.textPrimary }]}>{t.shakeTitle}</Text>
            <Button size="md" variant="secondary" title={t.tryIt} onPress={() => navigation.navigate('HiddenChatsIntro', { mode: 'practice' })} />
          </View>
        </View>
        <Group>
          <Row first icon={<EyeOff size={18} color="#fff" />} iconBg="#7C5CFF" title={t.sOpen} subtitle={hasCode ? t.sOpenSub : t.sNoCode} onPress={hasCode ? () => navigation.navigate('HiddenChatsIntro', { mode: 'open' }) : undefined} />
          <Row icon={<Vibrate size={18} color="#fff" />} iconBg="#FF9F0A" title={t.sShake} subtitle={t.sShakeSub} toggle={{ value: s.shake, onChange: v => updateHiddenSettings({ shake: v }) }} />
        </Group>
        {s.shake && shakeForceAvailable ? (
          <>
            <SectionLabel>{t.howHard}</SectionLabel>
            <Segments value={s.sensitivity} onChange={v => updateHiddenSettings({ sensitivity: v as typeof s.sensitivity })} options={[{ value: 'gentle', label: t.gentle }, { value: 'medium', label: t.medium }, { value: 'firm', label: t.firm }]} />
            <Footnote>{t.howHardBody}</Footnote>
          </>
        ) : null}
        <SectionLabel>{t.sCode}</SectionLabel>
        <Group>
          <Row first icon={<KeyRound size={18} color="#fff" />} iconBg="#1FB37A" title={hasCode ? t.sChange : t.sSet} onPress={() => navigation.navigate('HiddenChatsIntro', { mode: 'code' })} />
          {hasCode ? <Row icon={<HelpCircle size={18} color="#fff" />} iconBg="#8E8E99" title={t.sForgot} onPress={() => navigation.navigate('ChatLockReset', { kind: 'hidden' })} /> : null}
        </Group>
        <SectionLabel>{t.sAgain}</SectionLabel>
        <Group>
          {AUTO_HIDE_OPTIONS.map((o, i) => (
            <Row key={o.value} first={i === 0} title={again[o.value] ?? o.label} subtitle={o.hint ? t.best : undefined} chevron={false} onPress={() => updateHiddenSettings({ autoHideSec: o.value })} right={s.autoHideSec === o.value ? <Check size={20} color={c.primaryStrong} /> : undefined} />
          ))}
        </Group>
        <SectionLabel>{t.sProtect}</SectionLabel>
        <Group>
          <Row first icon={<ScanFace size={18} color="#fff" />} iconBg="#0A84FF" title={bioTitle[0].toUpperCase() + bioTitle.slice(1)} subtitle={bio.available ? t.sBioSub : bio.ready ? HIDDEN_BIOMETRIC_UNAVAILABLE_TEXT : undefined} toggle={{ value: s.faceId && bio.available, onChange: v => void toggleBio(v), disabled: !bio.available }} />
          <Row icon={<Bell size={18} color="#fff" />} iconBg="#FF3B4E" title={t.sNotif} subtitle={t.sNotifSub} chevron={false} />
        </Group>
        <Footnote>{t.p4}</Footnote>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { paddingBottom: 40 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 16, marginTop: 6, marginBottom: 14, padding: 14, borderRadius: 24 },
  cardText: { flex: 1, gap: 12 },
  cardTitle: { fontSize: 18, lineHeight: 25, fontWeight: '700' },
});
